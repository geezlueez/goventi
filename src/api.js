// goventi API. Runs as one Cloudflare Pages Function at /api/*.
// Data lives in a D1 database bound as DB. Sign-in is by passkey only.
import {
  generateRegistrationOptions,
  verifyRegistrationResponse,
  generateAuthenticationOptions,
  verifyAuthenticationResponse
} from '@simplewebauthn/server';
import { SCHEMA } from './schema.js';
import { CATALOG, objectFor, OBJECTS } from './catalog.js';
import { listAis, createAi, revokeAi, listPages, getPage, deletePage, listActivity, handleMcp } from './ais.js';

const SESSION_DAYS = 30;
const COOKIE = 'gv_session';
let ready = null; // one schema check per running copy of the function

// ---------- small helpers ----------
const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers }
  });
const fail = (status, message) => json({ error: message }, status);
const id = () => crypto.randomUUID();
const now = () => Math.floor(Date.now() / 1000);

function b64url(bytes) {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function fromB64url(str) {
  const s = atob(str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}
async function sha256(text) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return b64url(new Uint8Array(d));
}
function randomToken() {
  return b64url(crypto.getRandomValues(new Uint8Array(32)));
}
function clean(v, max = 500) {
  return String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
}
function cleanBlock(v, max = 20000) {
  return String(v ?? '').replace(/\r\n/g, '\n').trim().slice(0, max);
}
function getCookie(request, name) {
  const raw = request.headers.get('cookie') || '';
  for (const part of raw.split(/;\s*/)) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i) === name) return decodeURIComponent(part.slice(i + 1));
  }
  return null;
}
function sessionCookie(token, url, maxAge) {
  const secure = url.protocol === 'https:' ? '; Secure' : '';
  return `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}
// Constant-time compare for the invite code.
function sameText(a, b) {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] || 0) ^ (y[i] || 0);
  return diff === 0;
}

// ---------- database setup ----------
async function ensureSchema(db) {
  if (!ready) {
    ready = (async () => {
      await db.batch(SCHEMA.map((sql) => db.prepare(sql)));
      const stmt = db.prepare(
        `INSERT INTO catalog (id, title, tag, object, meta, reach, price_text, note, steps, sort)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)
         ON CONFLICT(id) DO UPDATE SET title=?2, tag=?3, object=?4, meta=?5, reach=?6,
           price_text=?7, note=?8, steps=?9, sort=?10`
      );
      await db.batch(CATALOG.map((c, i) => stmt.bind(c.id, c.title, c.tag, c.object, JSON.stringify(c.meta || {}),
        c.reach, c.price || '', c.note || '', JSON.stringify(c.steps || []), i)));
    })().catch((e) => { ready = null; throw e; });
  }
  return ready;
}

// ---------- sessions ----------
async function currentUser(env, request) {
  const token = getCookie(request, COOKIE);
  if (!token) return null;
  const row = await env.DB.prepare(
    `SELECT u.id, u.name, u.is_owner FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ? AND s.expires_at > ?`
  ).bind(await sha256(token), now()).first();
  return row || null;
}
async function startSession(env, userId, url) {
  const token = randomToken();
  await env.DB.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)')
    .bind(await sha256(token), userId, now() + SESSION_DAYS * 86400).run();
  await env.DB.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(now()).run();
  return sessionCookie(token, url, SESSION_DAYS * 86400);
}

// The passkey is tied to the site name the member signs up on.
function relyingParty(url) {
  return { rpID: url.hostname, origin: url.origin };
}
async function saveChallenge(env, kind, challenge, data) {
  const cid = id();
  await env.DB.prepare('INSERT INTO challenges (id, challenge, kind, data, expires_at) VALUES (?, ?, ?, ?, ?)')
    .bind(cid, challenge, kind, data ? JSON.stringify(data) : null, now() + 300).run();
  await env.DB.prepare('DELETE FROM challenges WHERE expires_at < ?').bind(now()).run();
  return cid;
}
async function takeChallenge(env, cid, kind) {
  const row = await env.DB.prepare('SELECT * FROM challenges WHERE id = ? AND kind = ? AND expires_at > ?')
    .bind(String(cid || ''), kind, now()).first();
  if (row) await env.DB.prepare('DELETE FROM challenges WHERE id = ?').bind(row.id).run();
  return row;
}

// ---------- auth routes ----------
async function registerOptions(env, request, url) {
  const body = await request.json().catch(() => ({}));
  const name = clean(body.name, 60);
  const code = String(body.invite || '').trim();
  if (!name) return fail(400, 'Please add your name.');
  if (!env.INVITE_CODE) return fail(403, 'Joining is closed for now.');
  if (!code || !sameText(code, String(env.INVITE_CODE).trim())) return fail(403, 'That invite code does not match.');
  const { rpID } = relyingParty(url);
  const userHandle = crypto.getRandomValues(new Uint8Array(32));
  const options = await generateRegistrationOptions({
    rpName: 'Goventi',
    rpID,
    userName: name,
    userDisplayName: name,
    userID: userHandle,
    attestationType: 'none',
    authenticatorSelection: { residentKey: 'required', userVerification: 'preferred' }
  });
  const cid = await saveChallenge(env, 'register', options.challenge, { name, webauthnId: b64url(userHandle) });
  return json({ challengeId: cid, options });
}

async function registerVerify(env, request, url) {
  const body = await request.json().catch(() => ({}));
  const ch = await takeChallenge(env, body.challengeId, 'register');
  if (!ch) return fail(400, 'That took too long. Please try again.');
  const { rpID, origin } = relyingParty(url);
  let result;
  try {
    result = await verifyRegistrationResponse({
      response: body.response, expectedChallenge: ch.challenge, expectedOrigin: origin, expectedRPID: rpID,
      requireUserVerification: false
    });
  } catch (e) {
    return fail(400, 'The passkey could not be checked. ' + e.message);
  }
  if (!result.verified) return fail(400, 'The passkey could not be checked.');
  const { name, webauthnId } = JSON.parse(ch.data);
  const cred = result.registrationInfo.credential;
  const owners = await env.DB.prepare('SELECT COUNT(*) AS n FROM users').first();
  const userId = id();
  await env.DB.batch([
    env.DB.prepare('INSERT INTO users (id, name, webauthn_id, is_owner) VALUES (?, ?, ?, ?)')
      .bind(userId, name, webauthnId, owners.n === 0 ? 1 : 0),
    env.DB.prepare('INSERT INTO credentials (id, user_id, public_key, counter, transports) VALUES (?, ?, ?, ?, ?)')
      .bind(cred.id, userId, b64url(cred.publicKey), cred.counter || 0, JSON.stringify(cred.transports || []))
  ]);
  const cookie = await startSession(env, userId, url);
  return json({ ok: true, user: { name } }, 200, { 'set-cookie': cookie });
}

async function loginOptions(env, url) {
  const { rpID } = relyingParty(url);
  const options = await generateAuthenticationOptions({ rpID, userVerification: 'preferred', allowCredentials: [] });
  const cid = await saveChallenge(env, 'login', options.challenge);
  return json({ challengeId: cid, options });
}

async function loginVerify(env, request, url) {
  const body = await request.json().catch(() => ({}));
  const ch = await takeChallenge(env, body.challengeId, 'login');
  if (!ch) return fail(400, 'That took too long. Please try again.');
  const credId = String(body.response?.id || '');
  const cred = await env.DB.prepare('SELECT * FROM credentials WHERE id = ?').bind(credId).first();
  if (!cred) return fail(400, 'This passkey is not known here.');
  const { rpID, origin } = relyingParty(url);
  let result;
  try {
    result = await verifyAuthenticationResponse({
      response: body.response, expectedChallenge: ch.challenge, expectedOrigin: origin, expectedRPID: rpID,
      requireUserVerification: false,
      credential: { id: cred.id, publicKey: fromB64url(cred.public_key), counter: cred.counter, transports: JSON.parse(cred.transports || '[]') }
    });
  } catch (e) {
    return fail(400, 'The passkey could not be checked. ' + e.message);
  }
  if (!result.verified) return fail(400, 'The passkey could not be checked.');
  await env.DB.prepare('UPDATE credentials SET counter = ? WHERE id = ?').bind(result.authenticationInfo.newCounter, cred.id).run();
  const user = await env.DB.prepare('SELECT name FROM users WHERE id = ?').bind(cred.user_id).first();
  const cookie = await startSession(env, cred.user_id, url);
  return json({ ok: true, user: { name: user.name } }, 200, { 'set-cookie': cookie });
}

async function logout(env, request, url) {
  const token = getCookie(request, COOKIE);
  if (token) await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256(token)).run();
  return json({ ok: true }, 200, { 'set-cookie': sessionCookie('', url, 0) });
}

// ---------- adding a device ----------
// Signed in on one device, the member asks for a short code. On the new device
// they type it, and that device makes its own passkey for the same account.
const CODE_LETTERS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'; // no 0/O, 1/I/L
const CODE_MINUTES = 10;
const normCode = (v) => String(v || '').toUpperCase().replace(/[^0-9A-Z]/g, '');

async function makeDeviceCode(env, user) {
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  let code = '';
  for (const b of bytes) code += CODE_LETTERS[b % CODE_LETTERS.length];
  await env.DB.batch([
    env.DB.prepare('DELETE FROM device_codes WHERE user_id = ? OR expires_at < ?').bind(user.id, now()),
    env.DB.prepare('INSERT INTO device_codes (code_hash, user_id, expires_at) VALUES (?, ?, ?)')
      .bind(await sha256(code), user.id, now() + CODE_MINUTES * 60)
  ]);
  return json({ code: code.slice(0, 5) + '-' + code.slice(5), minutes: CODE_MINUTES });
}

async function deviceOptions(env, request, url) {
  const body = await request.json().catch(() => ({}));
  const code = normCode(body.code);
  if (code.length !== 10) return fail(400, 'The code has 10 letters and numbers.');
  const hash = await sha256(code);
  const row = await env.DB.prepare('SELECT * FROM device_codes WHERE code_hash = ? AND used_at IS NULL AND expires_at > ?').bind(hash, now()).first();
  if (!row) return fail(400, 'That code is wrong, used or too old. Make a new one on a signed-in device.');
  const user = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(row.user_id).first();
  const creds = await env.DB.prepare('SELECT id, transports FROM credentials WHERE user_id = ?').bind(user.id).all();
  const { rpID } = relyingParty(url);
  const options = await generateRegistrationOptions({
    rpName: 'Goventi', rpID, userName: user.name, userDisplayName: user.name,
    userID: fromB64url(user.webauthn_id), attestationType: 'none',
    excludeCredentials: creds.results.map((c) => ({ id: c.id, transports: JSON.parse(c.transports || '[]') })),
    authenticatorSelection: { residentKey: 'required', userVerification: 'preferred' }
  });
  const cid = await saveChallenge(env, 'device', options.challenge, { userId: user.id, codeHash: hash });
  return json({ challengeId: cid, options });
}

async function deviceVerify(env, request, url) {
  const body = await request.json().catch(() => ({}));
  const ch = await takeChallenge(env, body.challengeId, 'device');
  if (!ch) return fail(400, 'That took too long. Please try again.');
  const { userId, codeHash } = JSON.parse(ch.data);
  const { rpID, origin } = relyingParty(url);
  let result;
  try {
    result = await verifyRegistrationResponse({
      response: body.response, expectedChallenge: ch.challenge, expectedOrigin: origin, expectedRPID: rpID,
      requireUserVerification: false
    });
  } catch (e) {
    return fail(400, 'The passkey could not be checked. ' + e.message);
  }
  if (!result.verified) return fail(400, 'The passkey could not be checked.');
  // Use the code up now, once. A second device racing with the same code loses here.
  const used = await env.DB.prepare('UPDATE device_codes SET used_at = ? WHERE code_hash = ? AND user_id = ? AND used_at IS NULL AND expires_at > ?')
    .bind(now(), codeHash, userId, now()).run();
  if (!used.meta || used.meta.changes !== 1) return fail(400, 'That code is used or too old. Make a new one on a signed-in device.');
  const cred = result.registrationInfo.credential;
  await env.DB.prepare('INSERT INTO credentials (id, user_id, public_key, counter, transports) VALUES (?, ?, ?, ?, ?)')
    .bind(cred.id, userId, b64url(cred.publicKey), cred.counter || 0, JSON.stringify(cred.transports || [])).run();
  const user = await env.DB.prepare('SELECT name FROM users WHERE id = ?').bind(userId).first();
  const cookie = await startSession(env, userId, url);
  return json({ ok: true, user: { name: user.name } }, 200, { 'set-cookie': cookie });
}

async function listDevices(env, user) {
  const rows = await env.DB.prepare('SELECT id, created_at, transports FROM credentials WHERE user_id = ? ORDER BY created_at').bind(user.id).all();
  return json({ devices: rows.results.map((r) => ({ id: r.id, createdAt: r.created_at, transports: JSON.parse(r.transports || '[]') })) });
}
async function removeDevice(env, user, credId) {
  const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM credentials WHERE user_id = ?').bind(user.id).first();
  const row = await env.DB.prepare('SELECT id FROM credentials WHERE id = ? AND user_id = ?').bind(credId, user.id).first();
  if (!row) return fail(404, 'Not found.');
  if (n.n <= 1) return fail(400, 'This is your only passkey. Add another device before removing it.');
  await env.DB.prepare('DELETE FROM credentials WHERE id = ?').bind(credId).run();
  return json({ ok: true });
}

// ---------- items ----------
function shapeItem(row, steps) {
  const list = steps.map((s) => ({ id: s.id, text: s.text, note: s.note, done: !!s.done }));
  return {
    id: row.id, title: row.title, tag: row.tag, object: row.object, meta: JSON.parse(row.meta || '{}'),
    reach: row.reach, when: row.when_text, price: row.price_text, why: row.why, note: row.note,
    lived: !!row.lived_at, livedAt: row.lived_at, createdAt: row.created_at,
    steps: list, done: list.filter((s) => s.done).length, total: list.length
  };
}
async function loadItems(env, userId) {
  const rows = await env.DB.prepare('SELECT * FROM items WHERE user_id = ? ORDER BY created_at, rowid').bind(userId).all();
  const steps = await env.DB.prepare('SELECT * FROM steps WHERE user_id = ? ORDER BY position').bind(userId).all();
  const byItem = {};
  for (const s of steps.results) (byItem[s.item_id] ||= []).push(s);
  return rows.results.map((r) => shapeItem(r, byItem[r.id] || []));
}
async function loadItem(env, userId, itemId) {
  const row = await env.DB.prepare('SELECT * FROM items WHERE id = ? AND user_id = ?').bind(itemId, userId).first();
  if (!row) return null;
  const steps = await env.DB.prepare('SELECT * FROM steps WHERE item_id = ? ORDER BY position').bind(itemId).all();
  return shapeItem(row, steps.results);
}

async function addItem(env, user, request) {
  const body = await request.json().catch(() => ({}));
  const itemId = id();
  let fields;
  let stepList;
  if (body.catalogId) {
    const c = await env.DB.prepare('SELECT * FROM catalog WHERE id = ?').bind(String(body.catalogId)).first();
    if (!c) return fail(404, 'Not found.');
    fields = { catalog_id: c.id, title: c.title, tag: c.tag, object: c.object, meta: c.meta, reach: c.reach, price_text: c.price_text, note: c.note };
    stepList = JSON.parse(c.steps || '[]');
  } else {
    let title = clean(body.title, 120);
    if (!title) return fail(400, 'Write what you want to add.');
    title = title.charAt(0).toUpperCase() + title.slice(1);
    fields = { catalog_id: null, title, tag: 'Mine', object: objectFor(title), meta: JSON.stringify({ big: title }), reach: 'toward', price_text: '', note: '' };
    stepList = [];
  }
  const stmts = [
    env.DB.prepare(`INSERT INTO items (id, user_id, catalog_id, title, tag, object, meta, reach, price_text, note)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(itemId, user.id, fields.catalog_id, fields.title, fields.tag, fields.object, fields.meta, fields.reach, fields.price_text, fields.note)
  ];
  const all = [['Put it on paper', 'Done the day you wrote it down', 1], ...stepList.map((s) => [s[0], s[1] || '', 0])];
  all.forEach((s, i) => stmts.push(env.DB.prepare('INSERT INTO steps (id, item_id, user_id, position, text, note, done) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(id(), itemId, user.id, i, s[0], s[1], s[2])));
  await env.DB.batch(stmts);
  return json({ item: await loadItem(env, user.id, itemId) }, 201);
}

async function updateItem(env, user, itemId, request) {
  const item = await loadItem(env, user.id, itemId);
  if (!item) return fail(404, 'Not found.');
  const body = await request.json().catch(() => ({}));
  const sets = [], vals = [];
  const put = (col, v) => { sets.push(`${col} = ?`); vals.push(v); };
  if ('title' in body && clean(body.title, 120)) put('title', clean(body.title, 120));
  if ('why' in body) put('why', cleanBlock(body.why, 4000));
  if ('when' in body) put('when_text', clean(body.when, 60));
  if ('price' in body) put('price_text', clean(body.price, 60));
  if ('reach' in body && ['within', 'toward'].includes(body.reach)) put('reach', body.reach);
  if ('object' in body && OBJECTS.includes(body.object)) put('object', body.object);
  if ('lived' in body) put('lived_at', body.lived ? new Date().toISOString() : null);
  if (sets.length) await env.DB.prepare(`UPDATE items SET ${sets.join(', ')} WHERE id = ? AND user_id = ?`).bind(...vals, itemId, user.id).run();
  return json({ item: await loadItem(env, user.id, itemId) });
}

async function deleteItem(env, user, itemId) {
  await env.DB.batch([
    env.DB.prepare('DELETE FROM steps WHERE item_id = ? AND user_id = ?').bind(itemId, user.id),
    env.DB.prepare('DELETE FROM items WHERE id = ? AND user_id = ?').bind(itemId, user.id)
  ]);
  return json({ ok: true });
}

async function addStep(env, user, itemId, request) {
  const item = await loadItem(env, user.id, itemId);
  if (!item) return fail(404, 'Not found.');
  const body = await request.json().catch(() => ({}));
  const text = clean(body.text, 140);
  if (!text) return fail(400, 'Write the step.');
  await env.DB.prepare('INSERT INTO steps (id, item_id, user_id, position, text, note, done) VALUES (?, ?, ?, ?, ?, ?, 0)')
    .bind(id(), itemId, user.id, item.steps.length, text, clean(body.note, 140)).run();
  // A new open step means the item is no longer lived.
  await env.DB.prepare('UPDATE items SET lived_at = NULL WHERE id = ?').bind(itemId).run();
  return json({ item: await loadItem(env, user.id, itemId) }, 201);
}

async function updateStep(env, user, itemId, stepId, request) {
  const body = await request.json().catch(() => ({}));
  const before = await loadItem(env, user.id, itemId);
  if (!before) return fail(404, 'Not found.');
  if (!before.steps.some((s) => s.id === stepId)) return fail(404, 'Not found.');
  if ('done' in body) await env.DB.prepare('UPDATE steps SET done = ? WHERE id = ? AND user_id = ?').bind(body.done ? 1 : 0, stepId, user.id).run();
  if ('text' in body && clean(body.text, 140)) await env.DB.prepare('UPDATE steps SET text = ? WHERE id = ? AND user_id = ?').bind(clean(body.text, 140), stepId, user.id).run();
  let item = await loadItem(env, user.id, itemId);
  // Finishing the last step marks the item lived. Opening a step reopens it.
  let justLived = false;
  if (item.total > 0 && item.done === item.total && !item.lived) {
    await env.DB.prepare('UPDATE items SET lived_at = ? WHERE id = ?').bind(new Date().toISOString(), itemId).run();
    justLived = true;
  } else if (item.done < item.total && item.lived) {
    await env.DB.prepare('UPDATE items SET lived_at = NULL WHERE id = ?').bind(itemId).run();
  }
  item = await loadItem(env, user.id, itemId);
  return json({ item, justLived });
}

async function deleteStep(env, user, itemId, stepId) {
  await env.DB.prepare('DELETE FROM steps WHERE id = ? AND item_id = ? AND user_id = ?').bind(stepId, itemId, user.id).run();
  return json({ item: await loadItem(env, user.id, itemId) });
}

// ---------- journal ----------
const DAY = /^\d{4}-\d{2}-\d{2}$/;
async function listJournal(env, user, url) {
  const month = url.searchParams.get('month'); // YYYY-MM, optional
  let rows;
  if (month && /^\d{4}-\d{2}$/.test(month)) {
    rows = await env.DB.prepare('SELECT day, title, body, written_at FROM journal WHERE user_id = ? AND day LIKE ? ORDER BY day DESC')
      .bind(user.id, month + '-%').all();
  } else {
    const limit = Math.min(Number(url.searchParams.get('limit')) || 60, 365);
    rows = await env.DB.prepare('SELECT day, title, body, written_at FROM journal WHERE user_id = ? ORDER BY day DESC LIMIT ?')
      .bind(user.id, limit).all();
  }
  const days = await env.DB.prepare('SELECT day FROM journal WHERE user_id = ? ORDER BY day DESC').bind(user.id).all();
  return json({ pages: rows.results.map(pageOut), days: days.results.map((r) => r.day) });
}
const pageOut = (r) => ({ day: r.day, title: r.title, body: r.body, writtenAt: r.written_at });

async function putJournal(env, user, day, request) {
  if (!DAY.test(day) || isNaN(Date.parse(day + 'T00:00:00Z')) || new Date(day + 'T00:00:00Z').toISOString().slice(0, 10) !== day) return fail(400, 'Bad date.');
  const body = await request.json().catch(() => ({}));
  const text = cleanBlock(body.body);
  if (!text) {
    await env.DB.prepare('DELETE FROM journal WHERE user_id = ? AND day = ?').bind(user.id, day).run();
    return json({ page: null });
  }
  const title = clean(body.title, 120);
  const at = clean(body.writtenAt, 40) || new Date().toISOString();
  await env.DB.prepare(`INSERT INTO journal (user_id, day, title, body, written_at) VALUES (?, ?, ?, ?, ?)
                        ON CONFLICT(user_id, day) DO UPDATE SET title = excluded.title, body = excluded.body, written_at = excluded.written_at`)
    .bind(user.id, day, title, text, at).run();
  const row = await env.DB.prepare('SELECT day, title, body, written_at FROM journal WHERE user_id = ? AND day = ?').bind(user.id, day).first();
  return json({ page: pageOut(row) });
}

// ---------- router ----------
export async function handle(context) {
  const { request, env } = context;
  if (!env.DB) return fail(500, 'The database is not connected yet. Add a D1 binding named DB.');
  await ensureSchema(env.DB);
  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/api/, '').replace(/\/+$/, '') || '/';
  const m = request.method;
  const parts = path.split('/').filter(Boolean);

  // Writes must come from this site.
  if (m !== 'GET' && m !== 'HEAD') {
    const origin = request.headers.get('origin');
    if (origin && origin !== url.origin) return fail(403, 'Wrong origin.');
  }

  try {
    if (parts[0] === 'auth') {
      if (m === 'POST' && parts[1] === 'register' && parts[2] === 'options') return await registerOptions(env, request, url);
      if (m === 'POST' && parts[1] === 'register' && parts[2] === 'verify') return await registerVerify(env, request, url);
      if (m === 'POST' && parts[1] === 'login' && parts[2] === 'options') return await loginOptions(env, url);
      if (m === 'POST' && parts[1] === 'login' && parts[2] === 'verify') return await loginVerify(env, request, url);
      if (m === 'POST' && parts[1] === 'logout') return await logout(env, request, url);
      if (m === 'POST' && parts[1] === 'device' && parts[2] === 'options') return await deviceOptions(env, request, url);
      if (m === 'POST' && parts[1] === 'device' && parts[2] === 'verify') return await deviceVerify(env, request, url);
      return fail(404, 'Not found.');
    }

    const user = await currentUser(env, request);
    if (path === '/me' && m === 'GET') return json({ user: user ? { name: user.name, owner: !!user.is_owner } : null });
    if (!user) return fail(401, 'Please sign in.');

    if (path === '/catalog' && m === 'GET') {
      const rows = await env.DB.prepare('SELECT id, title, tag, object, reach, price_text, note FROM catalog ORDER BY sort').all();
      return json({ catalog: rows.results.map((r) => ({ id: r.id, title: r.title, tag: r.tag, object: r.object, reach: r.reach, price: r.price_text, note: r.note })) });
    }
    if (parts[0] === 'items') {
      if (parts.length === 1 && m === 'GET') return json({ items: await loadItems(env, user.id) });
      if (parts.length === 1 && m === 'POST') return await addItem(env, user, request);
      const itemId = parts[1];
      if (parts.length === 2 && m === 'GET') {
        const item = await loadItem(env, user.id, itemId);
        return item ? json({ item }) : fail(404, 'Not found.');
      }
      if (parts.length === 2 && m === 'PATCH') return await updateItem(env, user, itemId, request);
      if (parts.length === 2 && m === 'DELETE') return await deleteItem(env, user, itemId);
      if (parts[2] === 'steps' && parts.length === 3 && m === 'POST') return await addStep(env, user, itemId, request);
      if (parts[2] === 'steps' && parts.length === 4 && m === 'PATCH') return await updateStep(env, user, itemId, parts[3], request);
      if (parts[2] === 'steps' && parts.length === 4 && m === 'DELETE') return await deleteStep(env, user, itemId, parts[3]);
    }
    if (parts[0] === 'journal') {
      if (parts.length === 1 && m === 'GET') return await listJournal(env, user, url);
      if (parts.length === 2 && m === 'PUT') return await putJournal(env, user, parts[1], request);
    }
    if (parts[0] === 'ais') {
      if (parts.length === 1 && m === 'GET') return await listAis(env, user);
      if (parts.length === 1 && m === 'POST') return await createAi(env, user, request, url);
      if (parts.length === 2 && m === 'DELETE') return await revokeAi(env, user, parts[1]);
    }
    if (parts[0] === 'pages') {
      if (parts.length === 1 && m === 'GET') return await listPages(env, user);
      if (parts.length === 2 && m === 'GET') return await getPage(env, user, parts[1]);
      if (parts.length === 2 && m === 'DELETE') return await deletePage(env, user, parts[1]);
    }
    if (path === '/activity' && m === 'GET') return await listActivity(env, user);
    if (parts[0] === 'devices') {
      if (parts.length === 1 && m === 'GET') return await listDevices(env, user);
      if (path === '/devices/code' && m === 'POST') return await makeDeviceCode(env, user);
      if (parts.length === 2 && m === 'DELETE') return await removeDevice(env, user, decodeURIComponent(parts[1]));
    }
    return fail(404, 'Not found.');
  } catch (e) {
    console.error(e);
    return fail(500, 'Something went wrong on our side.');
  }
}

// The AI connector at /mcp (see ais.js).
export async function handleMcpRoute({ request, env }) {
  if (!env.DB) return fail(500, 'The database is not connected yet.');
  await ensureSchema(env.DB);
  try {
    return await handleMcp(env, request, new URL(request.url));
  } catch (e) {
    console.error(e);
    return json({ jsonrpc: '2.0', id: null, error: { code: -32603, message: 'Something went wrong on our side.' } }, 500);
  }
}
