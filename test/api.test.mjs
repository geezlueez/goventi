// End-to-end test of the goventi API with a software passkey.
import crypto from 'node:crypto';
import { encodeCBOR } from '@levischuck/tiny-cbor';
const BASE = process.argv[2] || 'http://localhost:8788';
const ORIGIN = new URL(BASE).origin, RPID = new URL(BASE).hostname;
const b64u = (b) => Buffer.from(b).toString('base64url');
const sha = (b) => crypto.createHash('sha256').update(b).digest();
let fails = 0;
const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) fails++; };

class Client {
  constructor() { this.cookie = ''; }
  async call(path, method = 'GET', body, extra = {}) {
    const r = await fetch(BASE + '/api' + path, { method, headers: { 'content-type': 'application/json', origin: ORIGIN, cookie: this.cookie, ...extra }, body: body ? JSON.stringify(body) : undefined });
    const sc = r.headers.get('set-cookie'); if (sc) this.cookie = sc.split(';')[0];
    let data = {}; try { data = await r.json(); } catch {}
    return { status: r.status, data };
  }
}
class Authenticator {
  constructor() { const { privateKey, publicKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' }); this.priv = privateKey; this.jwk = publicKey.export({ format: 'jwk' }); this.credId = crypto.randomBytes(16); this.count = 0; }
  authData(withCred) {
    const parts = [sha(RPID), Buffer.from([withCred ? 0x45 : 0x05]), Buffer.from([0, 0, 0, this.count++])];
    if (withCred) {
      const cose = new Map([[1, 2], [3, -7], [-1, 1], [-2, new Uint8Array(Buffer.from(this.jwk.x, 'base64url'))], [-3, new Uint8Array(Buffer.from(this.jwk.y, 'base64url'))]]);
      const len = Buffer.alloc(2); len.writeUInt16BE(this.credId.length);
      parts.push(Buffer.alloc(16), len, this.credId, Buffer.from(encodeCBOR(cose)));
    }
    return Buffer.concat(parts);
  }
  create(options) {
    this.userHandle = options.user.id;
    const cdj = Buffer.from(JSON.stringify({ type: 'webauthn.create', challenge: options.challenge, origin: ORIGIN, crossOrigin: false }));
    const att = encodeCBOR(new Map([['fmt', 'none'], ['attStmt', new Map()], ['authData', new Uint8Array(this.authData(true))]]));
    return { id: b64u(this.credId), rawId: b64u(this.credId), type: 'public-key', clientExtensionResults: {}, response: { clientDataJSON: b64u(cdj), attestationObject: b64u(att), transports: ['internal'] } };
  }
  get(options, originOverride) {
    const cdj = Buffer.from(JSON.stringify({ type: 'webauthn.get', challenge: options.challenge, origin: originOverride || ORIGIN, crossOrigin: false }));
    const ad = this.authData(false);
    const sig = crypto.sign('sha256', Buffer.concat([ad, sha(cdj)]), this.priv);
    return { id: b64u(this.credId), rawId: b64u(this.credId), type: 'public-key', clientExtensionResults: {}, response: { clientDataJSON: b64u(cdj), authenticatorData: b64u(ad), signature: b64u(sig), userHandle: this.userHandle } };
  }
}

async function register(c, a, name, invite = 'letmein') {
  const o = await c.call('/auth/register/options', 'POST', { name, invite });
  if (o.status !== 200) return o;
  return c.call('/auth/register/verify', 'POST', { challengeId: o.data.challengeId, response: a.create(o.data.options) });
}
async function login(c, a, originOverride) {
  const o = await c.call('/auth/login/options', 'POST', {});
  return c.call('/auth/login/verify', 'POST', { challengeId: o.data.challengeId, response: a.get(o.data.options, originOverride) });
}

const shelley = new Client(), keyS = new Authenticator();
ok((await register(new Client(), new Authenticator(), 'Nope', 'wrong')).status === 403, 'wrong invite code is refused');
ok((await shelley.call('/items')).status === 401, 'items need sign-in');
const r1 = await register(shelley, keyS, 'Shelley');
ok(r1.status === 200 && shelley.cookie.startsWith('gv_session='), 'join with passkey + invite works and signs in');
ok((await shelley.call('/me')).data.user?.name === 'Shelley', '/me shows the member');
// Only true on a fresh database: the first member to join becomes the owner.
if (process.env.FRESH_DB) ok((await shelley.call('/me')).data.user?.owner === true, 'first member is the owner');

// sign out, then sign back in with the passkey
await shelley.call('/auth/logout', 'POST');
ok((await shelley.call('/me')).data.user === null, 'sign out works');
const l1 = await login(shelley, keyS);
ok(l1.status === 200 && l1.data.user.name === 'Shelley', 'sign in with passkey works');
ok((await login(new Client(), keyS, 'https://evil.example')).status === 400, 'passkey from another site is refused');
ok((await shelley.call('/items', 'POST', { title: 'x' }, { origin: 'https://evil.example' })).status === 403, 'write from another origin is refused');

// items
const cat = (await shelley.call('/catalog')).data.catalog;
ok(cat.length >= 10, `shared collection has ${cat.length} items`);
const tokyo = (await shelley.call('/items', 'POST', { catalogId: 'seat-1a-tokyo' })).data.item;
ok(tokyo && tokyo.steps[0].text === 'Put it on paper' && tokyo.steps[0].done && tokyo.total === 5, 'pick from collection copies steps, first one ticked');
const mine = (await shelley.call('/items', 'POST', { title: 'see the pyramids from a private plane' })).data.item;
ok(mine.title === 'See the pyramids from a private plane' && mine.object === 'pass', 'free-text item gets a title case and a fitting object');
let it = tokyo;
for (const s of it.steps.slice(1, -1)) it = (await shelley.call(`/items/${it.id}/steps/${s.id}`, 'PATCH', { done: true })).data.item;
ok(!it.lived && it.done === 4, 'progress counts steps');
const last = await shelley.call(`/items/${it.id}/steps/${it.steps.at(-1).id}`, 'PATCH', { done: true });
ok(last.data.justLived && last.data.item.lived, 'finishing the last step marks it lived');
const re = await shelley.call(`/items/${it.id}/steps/${it.steps.at(-1).id}`, 'PATCH', { done: false });
ok(!re.data.item.lived, 'unticking a step reopens it');
const added = await shelley.call(`/items/${mine.id}/steps`, 'POST', { text: 'Find the pilot' });
ok(added.data.item.total === 2, 'add a step');
const upd = await shelley.call(`/items/${mine.id}`, 'PATCH', { why: 'Because.', when: 'By 55', price: '$40,000', reach: 'within' });
ok(upd.data.item.why === 'Because.' && upd.data.item.reach === 'within' && upd.data.item.price === '$40,000', 'edit why, when, price, reach');
const lv = await shelley.call(`/items/${mine.id}`, 'PATCH', { lived: true });
ok(lv.data.item.lived, 'mark as lived from the list');
const all = (await shelley.call('/items')).data.items;
ok(all.length === 2 && all.filter((x) => !x.lived).length === 1, 'home shows only open items');

// journal
const today = new Date().toISOString().slice(0, 10);
const j = await shelley.call('/journal/' + today, 'PUT', { title: 'First page', body: 'Turned left.' });
ok(j.data.page?.title === 'First page', 'save a journal page');
await shelley.call('/journal/2026-12-01', 'PUT', { body: 'Earlier page.' });
const jl = (await shelley.call('/journal?month=2026-12')).data;
ok(jl.pages.length === 2 && jl.days.includes(today), 'journal lists the month');
ok((await shelley.call('/journal/2026-13-99', 'PUT', { body: 'x' })).status === 400, 'bad date refused');

// a second member sees nothing of Shelley's
const other = new Client();
ok((await register(other, new Authenticator(), 'Pat')).status === 200, 'second member can join with the code');
ok((await other.call('/me')).data.user.owner === false, 'second member is not the owner');
ok((await other.call('/items')).data.items.length === 0, 'second member starts with an empty list');
ok((await other.call('/items/' + tokyo.id)).status === 404, 'second member cannot open the first member\'s plan');
ok((await other.call(`/items/${tokyo.id}/steps/${tokyo.steps[1].id}`, 'PATCH', { done: false })).status === 404, 'second member cannot change the first member\'s steps');
ok((await other.call('/journal')).data.pages.length === 0, 'journals are private');
await shelley.call('/items/' + mine.id, 'DELETE');
ok((await shelley.call('/items')).data.items.length === 1, 'take an item off the list');
console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
process.exit(fails ? 1 : 0);
