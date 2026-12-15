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
ok(mine.title === 'See the pyramids from a private plane' && mine.object === 'window', 'free-text item gets a title case and a fitting object');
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
// AI keys and the /mcp connector
const mcp = async (keyOrAddr, body, useHeader) => {
  const url = useHeader ? BASE + '/mcp' : keyOrAddr;
  const headers = { 'content-type': 'application/json', accept: 'application/json, text/event-stream' };
  if (useHeader) headers.authorization = 'Bearer ' + keyOrAddr;
  const r = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body) });
  let data = null; try { data = await r.json(); } catch {}
  return { status: r.status, data };
};
const call = (addr, name, args, id = 1) => mcp(addr, { jsonrpc: '2.0', id, method: 'tools/call', params: { name, arguments: args } });
ok((await other.call('/ais')).data.ais.length === 0, 'a member starts with no AIs');
const made = (await shelley.call('/ais', 'POST', { name: 'Claude' })).data;
ok(made.key?.startsWith('gk_') && made.address === BASE + '/mcp/' + made.key && made.ai.hint === made.key.slice(-4), 'make a key: shown once with its address');
ok(!JSON.stringify((await shelley.call('/ais')).data).includes(made.key), 'the key is never shown again');
const muse = (await shelley.call('/ais', 'POST', { name: 'Muse' })).data;
ok((await mcp(BASE + '/mcp/gk_notarealkeynotarealkey123', { jsonrpc: '2.0', id: 1, method: 'tools/list' })).status === 401, 'a wrong key is refused');
ok((await fetch(BASE + '/mcp/' + made.key)).status === 405, 'GET on the connector says use POST');
const init = await mcp(made.address, { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } } });
ok(init.data?.result?.protocolVersion === '2025-06-18' && init.data.result.capabilities.tools, 'connector says hello');
ok((await mcp(made.address, { jsonrpc: '2.0', method: 'notifications/initialized' })).status === 202, 'notifications get a 202');
const tl = await mcp(made.key, { jsonrpc: '2.0', id: 2, method: 'tools/list' }, true);
const names = tl.data?.result?.tools.map((x) => x.name).sort().join(',');
ok(names === 'delete_my_page,list_my_pages,publish_page,read_my_page', 'key in a Bearer header works too, and there is no journal tool');
const pub = await call(made.address, 'publish_page', { title: 'Daily Readout', summary: 'Top three today', body: '## Markets\n| Ticker | Move |\n| --- | --- |\n| NVDA | +2.4% |\n\n<script>alert(1)</script>' });
ok(!pub.data.result.isError && pub.data.result.structuredContent.slug === 'daily-readout', 'AI publishes a page');
const pub2 = await call(made.address, 'publish_page', { title: 'Daily Readout', slug: 'daily-readout', body: 'Second edition.' });
ok(!pub2.data.result.isError, 'same slug replaces its own page');
const steal = await call(muse.address, 'publish_page', { title: 'Hijack', slug: 'daily-readout', body: 'mine now' });
ok(steal.data.result.isError, 'another AI cannot change that page');
ok((await call(muse.address, 'delete_my_page', { slug: 'daily-readout' })).data.result.isError, 'another AI cannot remove that page');
ok((await call(muse.address, 'read_my_page', { slug: 'daily-readout' })).data.result.isError, 'another AI cannot read that page');
ok((await call(muse.address, 'list_my_pages', {})).data.result.structuredContent.pages.length === 0, 'an AI lists only its own pages');
ok((await call(made.address, 'write_journal', { body: 'x' })).data.error?.code === -32602, 'an unknown tool, like a journal tool, is refused');
const pages = (await shelley.call('/pages')).data.pages;
ok(pages.length === 1 && pages[0].aiName === 'Claude' && pages[0].title === 'Daily Readout', 'the page shows in My world');
ok((await shelley.call('/pages/daily-readout')).data.page.body === 'Second edition.', 'the member reads the page');
ok((await other.call('/pages')).data.pages.length === 0 && (await other.call('/pages/daily-readout')).status === 404, 'another member cannot see the page');
ok((await other.call('/ais/' + made.ai.id, 'DELETE')).status === 404, 'another member cannot take back the key');
const act = (await shelley.call('/activity')).data.activity;
ok(act.some((x) => !x.ok && x.aiName === 'Muse') && act.some((x) => x.ok && x.action.includes('Daily Readout')), 'activity shows the publish and the refusal');
ok((await shelley.call('/ais/' + made.ai.id, 'DELETE')).data.ai.revoked, 'take back a key');
ok((await mcp(made.address, { jsonrpc: '2.0', id: 3, method: 'tools/list' })).status === 401, 'a taken-back key stops at once');
ok((await shelley.call('/pages')).data.pages.length === 1, 'its pages stay');
ok((await shelley.call('/pages/daily-readout', 'DELETE')).data.ok && (await shelley.call('/pages')).data.pages.length === 0, 'the member can remove a page');
ok((await shelley.call('/ais', 'POST', { name: 'x' }, { origin: 'https://evil.example' })).status === 403, 'making a key from another site is refused');
// adding a second device to the same account
const dc = (await shelley.call('/devices/code', 'POST')).data;
ok(/^[2-9A-HJ-NP-Z]{5}-[2-9A-HJ-NP-Z]{5}$/.test(dc.code || ''), 'signed in, get a one-time device code');
ok((await new Client().call('/devices/code', 'POST')).status === 401, 'a code needs sign-in');
ok((await new Client().call('/auth/device/options', 'POST', { code: 'AAAAA-BBBBB' })).status === 400, 'a wrong code is refused');
const phone = new Client(), keyP = new Authenticator();
const po = await phone.call('/auth/device/options', 'POST', { code: dc.code.toLowerCase().replace('-', ' ') });
ok(po.status === 200 && po.data.options.user.name === 'Shelley', 'the code works typed in lower case with a space');
const pv = await phone.call('/auth/device/verify', 'POST', { challengeId: po.data.challengeId, response: keyP.create(po.data.options) });
ok(pv.status === 200 && pv.data.user.name === 'Shelley', 'the new device makes its own passkey and is signed in');
ok((await phone.call('/items')).data.items.length === (await shelley.call('/items')).data.items.length, 'the new device sees the same account');
ok((await new Client().call('/auth/device/options', 'POST', { code: dc.code })).status === 400, 'a code works only once');
const phone2 = new Client();
const l2 = await login(phone2, keyP);
ok(l2.status === 200 && l2.data.user.name === 'Shelley', 'the new device signs in with its own passkey later');
const devs = (await shelley.call('/devices')).data.devices;
ok(devs.length === 2, 'Devices lists both passkeys');
ok((await other.call('/devices/' + encodeURIComponent(devs[1].id), 'DELETE')).status === 404, 'another member cannot remove the passkey');
ok((await shelley.call('/devices/' + encodeURIComponent(devs[1].id), 'DELETE')).data.ok, 'remove a passkey');
ok((await shelley.call('/devices/' + encodeURIComponent(devs[0].id), 'DELETE')).status === 400, 'the last passkey cannot be removed');
console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
process.exit(fails ? 1 : 0);
