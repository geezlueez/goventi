// AI helpers for goventi.
//
// Each AI the member connects gets its own key. The key is shown once and only
// its hash is stored, so a lost key is replaced, never recovered. An AI can make,
// change, read and remove only the pages it made itself. There is no tool for the
// journal or the list, so an AI cannot reach them at all.
//
// The AI side speaks MCP (Model Context Protocol) over plain HTTP POST at /mcp.
// The key goes either in an "Authorization: Bearer gk_..." header or in the
// address itself (/mcp/gk_...), because some AI apps only take an address.

const MAX_AIS = 10;
const MAX_PAGES_PER_AI = 50;
const MAX_BODY = 200000;
const KEEP_ACTIVITY = 300;
const PROTOCOLS = ['2025-06-18', '2025-03-26', '2024-11-05'];

// ---------- small helpers ----------
const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers }
  });
const fail = (status, message) => json({ error: message }, status);
const nowIso = () => new Date().toISOString();
function b64url(bytes) {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
async function sha256(text) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return b64url(new Uint8Array(d));
}
const clean = (v, max = 200) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
export function slugify(v) {
  return String(v ?? '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
}
const pageUrl = (origin, slug) => `${origin}/p/${slug}`;

async function log(env, userId, ai, action, ok = true) {
  await env.DB.prepare('INSERT INTO ai_activity (id, user_id, ai_id, ai_name, at, action, ok) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(crypto.randomUUID(), userId, ai?.id || null, ai?.name || 'Unknown', nowIso(), action, ok ? 1 : 0).run();
  await env.DB.prepare(
    `DELETE FROM ai_activity WHERE user_id = ?1 AND id NOT IN
       (SELECT id FROM ai_activity WHERE user_id = ?1 ORDER BY at DESC LIMIT ${KEEP_ACTIVITY})`
  ).bind(userId).run();
}

// ---------- the member's side (called from /api with a signed-in user) ----------
function aiOut(r) {
  return { id: r.id, name: r.name, hint: r.key_hint, createdAt: r.created_at, lastUsedAt: r.last_used_at,
    revoked: !!r.revoked_at, revokedAt: r.revoked_at, pages: r.pages ?? 0 };
}
function pageOut(r, withBody) {
  const p = { slug: r.slug, title: r.title, summary: r.summary, aiName: r.ai_name, aiId: r.ai_id,
    createdAt: r.created_at, updatedAt: r.updated_at };
  if (withBody) p.body = r.body;
  return p;
}

export async function listAis(env, user) {
  const rows = await env.DB.prepare(
    `SELECT a.*, (SELECT COUNT(*) FROM pages p WHERE p.ai_id = a.id) AS pages
     FROM ais a WHERE a.user_id = ? ORDER BY a.revoked_at IS NOT NULL, a.created_at`
  ).bind(user.id).all();
  return json({ ais: rows.results.map(aiOut) });
}

export async function createAi(env, user, request, url) {
  const body = await request.json().catch(() => ({}));
  const name = clean(body.name, 40);
  if (!name) return fail(400, 'Give the AI a name.');
  const live = await env.DB.prepare('SELECT COUNT(*) AS n FROM ais WHERE user_id = ? AND revoked_at IS NULL').bind(user.id).first();
  if (live.n >= MAX_AIS) return fail(400, `You can connect up to ${MAX_AIS} AIs. Take a key back first.`);
  const key = 'gk_' + b64url(crypto.getRandomValues(new Uint8Array(32)));
  const aiId = crypto.randomUUID();
  await env.DB.prepare('INSERT INTO ais (id, user_id, name, key_hash, key_hint) VALUES (?, ?, ?, ?, ?)')
    .bind(aiId, user.id, name, await sha256(key), key.slice(-4)).run();
  await log(env, user.id, { id: aiId, name }, 'was given a key');
  const row = await env.DB.prepare('SELECT * FROM ais WHERE id = ?').bind(aiId).first();
  return json({ ai: aiOut(row), key, address: `${url.origin}/mcp/${key}`, endpoint: `${url.origin}/mcp` });
}

export async function revokeAi(env, user, aiId) {
  const row = await env.DB.prepare('SELECT * FROM ais WHERE id = ? AND user_id = ?').bind(aiId, user.id).first();
  if (!row) return fail(404, 'Not found.');
  if (!row.revoked_at) {
    await env.DB.prepare('UPDATE ais SET revoked_at = ? WHERE id = ?').bind(nowIso(), aiId).run();
    await log(env, user.id, row, 'had its key taken back');
  }
  return json({ ai: aiOut({ ...row, revoked_at: row.revoked_at || nowIso() }) });
}

export async function listPages(env, user) {
  const rows = await env.DB.prepare('SELECT * FROM pages WHERE user_id = ? ORDER BY updated_at DESC').bind(user.id).all();
  return json({ pages: rows.results.map((r) => pageOut(r, false)) });
}
export async function getPage(env, user, slug) {
  const row = await env.DB.prepare('SELECT * FROM pages WHERE user_id = ? AND slug = ?').bind(user.id, slug).first();
  return row ? json({ page: pageOut(row, true) }) : fail(404, 'Not found.');
}
export async function deletePage(env, user, slug) {
  const row = await env.DB.prepare('SELECT * FROM pages WHERE user_id = ? AND slug = ?').bind(user.id, slug).first();
  if (!row) return fail(404, 'Not found.');
  await env.DB.prepare('DELETE FROM pages WHERE id = ?').bind(row.id).run();
  return json({ ok: true });
}
export async function listActivity(env, user) {
  const rows = await env.DB.prepare('SELECT * FROM ai_activity WHERE user_id = ? ORDER BY at DESC LIMIT 50').bind(user.id).all();
  return json({ activity: rows.results.map((r) => ({ at: r.at, aiName: r.ai_name, action: r.action, ok: !!r.ok })) });
}

// ---------- the AI's side: MCP over HTTP ----------
const TOOLS = [
  {
    name: 'list_my_pages',
    title: 'List my pages',
    description: 'List the goventi pages this AI has made, newest change first. Only pages this AI made are shown.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true }
  },
  {
    name: 'read_my_page',
    title: 'Read one of my pages',
    description: 'Read the full text of a page this AI made, by its slug.',
    inputSchema: { type: 'object', properties: { slug: { type: 'string', description: 'The page slug, like daily-readout.' } }, required: ['slug'], additionalProperties: false },
    annotations: { readOnlyHint: true }
  },
  {
    name: 'publish_page',
    title: 'Publish a page',
    description: 'Make a new page, or replace one this AI already made, in the owner\'s goventi space. ' +
      'The page shows in their My world under Pages. Using the same slug again replaces that page (good for a daily page). ' +
      'The body is Markdown: # ## ### headings, paragraphs, **bold**, *italic*, `code`, - and 1. lists, > quotes, --- lines, ' +
      'pipe tables, and links to https addresses. Raw HTML is shown as plain text. Numbers like +2.4% and -1.1% are colored green and red. ' +
      'A page that another AI made cannot be changed.',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Page title, up to 120 characters.' },
        slug: { type: 'string', description: 'Short name for the address, like daily-readout. Made from the title if left out.' },
        summary: { type: 'string', description: 'One line shown on the page tile, up to 200 characters.' },
        body: { type: 'string', description: 'The page in Markdown, up to 200,000 characters.' }
      },
      required: ['title', 'body'],
      additionalProperties: false
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true }
  },
  {
    name: 'delete_my_page',
    title: 'Remove one of my pages',
    description: 'Remove a page this AI made. Pages made by others cannot be removed.',
    inputSchema: { type: 'object', properties: { slug: { type: 'string' } }, required: ['slug'], additionalProperties: false },
    annotations: { readOnlyHint: false, destructiveHint: true }
  }
];

const rpcResult = (id, result) => ({ jsonrpc: '2.0', id, result });
const rpcError = (id, code, message) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message } });
const toolText = (text, isError = false, structured) => ({
  content: [{ type: 'text', text }], ...(structured ? { structuredContent: structured } : {}), ...(isError ? { isError: true } : {})
});

async function findAi(env, key) {
  if (!/^gk_[A-Za-z0-9_-]{20,}$/.test(key || '')) return { ai: null };
  const row = await env.DB.prepare('SELECT * FROM ais WHERE key_hash = ?').bind(await sha256(key)).first();
  if (!row) return { ai: null };
  if (row.revoked_at) return { ai: null, revoked: row };
  return { ai: row };
}

async function callTool(env, ai, origin, name, args) {
  args = args && typeof args === 'object' ? args : {};
  if (name === 'list_my_pages') {
    const rows = await env.DB.prepare('SELECT * FROM pages WHERE ai_id = ? ORDER BY updated_at DESC').bind(ai.id).all();
    const pages = rows.results.map((r) => ({ slug: r.slug, title: r.title, summary: r.summary, updatedAt: r.updated_at, url: pageUrl(origin, r.slug) }));
    return toolText(pages.length ? pages.map((p) => `${p.slug}: ${p.title} (updated ${p.updatedAt})`).join('\n') : 'No pages yet.', false, { pages });
  }
  if (name === 'read_my_page') {
    const slug = slugify(args.slug);
    const row = await env.DB.prepare('SELECT * FROM pages WHERE user_id = ? AND slug = ?').bind(ai.user_id, slug).first();
    if (!row || row.ai_id !== ai.id) return toolText('No page with that slug belongs to this AI.', true);
    return toolText(`# ${row.title}\n\n${row.body}`, false, { slug: row.slug, title: row.title, summary: row.summary, body: row.body, updatedAt: row.updated_at });
  }
  if (name === 'publish_page') {
    const title = clean(args.title, 120);
    const slug = slugify(args.slug || args.title);
    const summary = clean(args.summary, 200);
    const body = String(args.body ?? '').replace(/\r\n/g, '\n');
    if (!title) return toolText('A title is needed.', true);
    if (!slug) return toolText('The slug needs at least one letter or number.', true);
    if (!body.trim()) return toolText('The body is empty.', true);
    if (body.length > MAX_BODY) return toolText(`The body is too long. The limit is ${MAX_BODY} characters.`, true);
    const existing = await env.DB.prepare('SELECT * FROM pages WHERE user_id = ? AND slug = ?').bind(ai.user_id, slug).first();
    const at = nowIso();
    if (existing && existing.ai_id !== ai.id) {
      await log(env, ai.user_id, ai, `tried to change "${existing.title}", which ${existing.ai_name} keeps, and was refused`, false);
      return toolText(`The page "${slug}" belongs to another AI, so it can't be changed. Pick another slug.`, true);
    }
    if (existing) {
      await env.DB.prepare('UPDATE pages SET title = ?, summary = ?, body = ?, ai_name = ?, updated_at = ? WHERE id = ?')
        .bind(title, summary, body, ai.name, at, existing.id).run();
      await log(env, ai.user_id, ai, `updated "${title}"`);
    } else {
      const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM pages WHERE ai_id = ?').bind(ai.id).first();
      if (n.n >= MAX_PAGES_PER_AI) return toolText(`This AI already has ${MAX_PAGES_PER_AI} pages. Remove one first.`, true);
      await env.DB.prepare('INSERT INTO pages (id, user_id, ai_id, ai_name, slug, title, summary, body, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(crypto.randomUUID(), ai.user_id, ai.id, ai.name, slug, title, summary, body, at).run();
      await log(env, ai.user_id, ai, `made a new page, "${title}"`);
    }
    const url = pageUrl(origin, slug);
    return toolText(`Published "${title}" at ${url}`, false, { slug, url, updatedAt: at });
  }
  if (name === 'delete_my_page') {
    const slug = slugify(args.slug);
    const row = await env.DB.prepare('SELECT * FROM pages WHERE user_id = ? AND slug = ?').bind(ai.user_id, slug).first();
    if (!row) return toolText('No page with that slug.', true);
    if (row.ai_id !== ai.id) {
      await log(env, ai.user_id, ai, `tried to remove "${row.title}", which ${row.ai_name} keeps, and was refused`, false);
      return toolText('That page belongs to another AI, so it can\'t be removed.', true);
    }
    await env.DB.prepare('DELETE FROM pages WHERE id = ?').bind(row.id).run();
    await log(env, ai.user_id, ai, `removed "${row.title}"`);
    return toolText(`Removed "${row.title}".`);
  }
  return null;
}

async function answer(env, ai, origin, msg) {
  if (!msg || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') {
    return msg && 'id' in msg ? rpcError(msg.id, -32600, 'Invalid request.') : null;
  }
  const isNote = !('id' in msg) || msg.id === null;
  const { id, method, params } = msg;
  if (isNote) return null; // notifications/initialized and the like need no answer
  switch (method) {
    case 'initialize': {
      const asked = params?.protocolVersion;
      if (!ai.last_used_at) await log(env, ai.user_id, ai, 'connected for the first time');
      return rpcResult(id, {
        protocolVersion: PROTOCOLS.includes(asked) ? asked : PROTOCOLS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'goventi', title: 'goventi', version: '1.0.0' },
        instructions: `You are connected to ${ai.name}'s slot in a person's goventi space. You can publish and keep your own pages. ` +
          'You cannot see or write their journal or their list, and you cannot change pages another AI made.'
      });
    }
    case 'ping':
      return rpcResult(id, {});
    case 'tools/list':
      return rpcResult(id, { tools: TOOLS });
    case 'tools/call': {
      const result = await callTool(env, ai, origin, params?.name, params?.arguments);
      return result ? rpcResult(id, result) : rpcError(id, -32602, `Unknown tool: ${params?.name}`);
    }
    case 'resources/list': return rpcResult(id, { resources: [] });
    case 'prompts/list': return rpcResult(id, { prompts: [] });
    default:
      return rpcError(id, -32601, `Method not found: ${method}`);
  }
}

export async function handleMcp(env, request, url) {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { allow: 'POST, OPTIONS' } });
  if (request.method !== 'POST') {
    return json(rpcError(null, -32000, 'Use POST. This server does not open event streams.'), 405, { allow: 'POST, OPTIONS' });
  }
  const fromPath = url.pathname.replace(/^\/mcp\/?/, '').replace(/\/+$/, '');
  const header = request.headers.get('authorization') || '';
  const key = fromPath || (header.match(/^Bearer\s+(\S+)$/i) || [])[1];
  const { ai, revoked } = await findAi(env, key);
  if (!ai) {
    if (revoked) await log(env, revoked.user_id, revoked, 'used a key you took back and was refused', false);
    return json(rpcError(null, -32001, 'This key is not valid. Ask the owner for a new one in goventi under My AIs.'), 401);
  }
  let body;
  try { body = await request.json(); } catch { return json(rpcError(null, -32700, 'Parse error.'), 400); }
  await env.DB.prepare('UPDATE ais SET last_used_at = ? WHERE id = ?').bind(nowIso(), ai.id).run().catch(() => {});
  const ref = { ...ai }; // last_used_at as it was before this call, for the first-connect note
  if (Array.isArray(body)) {
    const out = (await Promise.all(body.map((m) => answer(env, ref, url.origin, m)))).filter(Boolean);
    return out.length ? json(out) : new Response(null, { status: 202 });
  }
  const out = await answer(env, ref, url.origin, body);
  return out ? json(out) : new Response(null, { status: 202 });
}
