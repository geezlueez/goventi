// goventi in the browser: one page that swaps views by address.
import { esc, api, dayKey, parseDay, MONTHS, DOWS, fmtTime } from './util.js';
import { tableHTML, SLOTS, kindOf } from './objects.js';
import { join, signIn, addDevice, passkeysSupported } from './passkey.js';
import { renderMarkdown } from './md.js';

const app = document.getElementById('app');
const state = { me: undefined, items: null, catalog: null };

// ---------- routing ----------
function go(path, replace = false) {
  if (replace) history.replaceState({}, '', path); else history.pushState({}, '', path);
  render();
}
window.addEventListener('popstate', render);
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[data-link]');
  if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
  e.preventDefault();
  go(a.getAttribute('href'));
});

async function render() {
  if (state.me === undefined) {
    try { state.me = (await api('/me')).user; } catch { state.me = null; }
  }
  const path = location.pathname.replace(/\/+$/, '') || '/';
  window.scrollTo(0, 0);
  try {
    if (!state.me) return viewSignIn();
    if (path === '/') return await viewHome();
    if (path === '/world') return await viewWorld();
    if (path.startsWith('/plan/')) return await viewPlan(decodeURIComponent(path.slice(6)));
    if (path === '/journal' || path.startsWith('/journal/')) return await viewJournal(path.slice(9));
    if (path === '/list') return await viewList();
    if (path.startsWith('/p/')) return await viewPage(decodeURIComponent(path.slice(3)));
    if (path === '/ais') return await viewAis();
    if (path === '/devices') return await viewDevices();
    go('/', true);
  } catch (e) {
    if (e.status === 401) { state.me = null; return viewSignIn(); }
    app.innerHTML = shell('', `<main class="page"><h1 class="h1">Not right now.</h1><p class="empty">${esc(e.message)}</p>
      <a class="btn" href="/" data-link>Back to the start</a></main>`);
  }
}

async function loadItems(force) {
  if (!state.items || force) state.items = (await api('/items')).items;
  return state.items;
}
async function loadCatalog() {
  if (!state.catalog) state.catalog = (await api('/catalog')).catalog;
  return state.catalog;
}
function putItem(item) {
  if (!state.items) return;
  const i = state.items.findIndex((x) => x.id === item.id);
  if (i >= 0) state.items[i] = item; else state.items.push(item);
}

function greeting() {
  const h = new Date().getHours();
  return h < 5 ? 'Good evening' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

function shell(current, body) {
  const link = (href, label, key) => `<a href="${href}" data-link ${current === key ? 'aria-current="page"' : ''}>${label}</a>`;
  return `<header class="topbar"><div class="in">
    <a class="mast" href="/" data-link>Goventi</a>
    <nav class="nav" aria-label="Pages">${link('/world', 'My world', 'world')}${link('/journal', 'Journal', 'journal')}${link('/list', 'Bucket list', 'list')}${link('/ais', 'My AIs', 'ais')}</nav>
    <span class="hide-sm"><a class="linkbtn" href="/devices" data-link>Devices</a><button class="linkbtn" data-action="signout">Sign out</button></span>
  </div></header>${body}`;
}
document.addEventListener('click', async (e) => {
  if (!e.target.closest('[data-action="signout"]')) return;
  await api('/auth/logout', { method: 'POST' }).catch(() => {});
  state.me = null; state.items = null;
  go('/', true);
});

// ---------- sign in ----------
const SAMPLE = [
  { id: 's1', title: 'Seat 1A to Tokyo', meta: { toCity: 'Tokyo' } },
  { id: 's2', title: 'The watch', meta: {} },
  { id: 's3', title: 'Tee time at Pebble Beach', meta: { course: 'Pebble Beach', club: 'Golf Links', tee: '7:40' } },
  { id: 's4', title: 'An Alaska cruise', meta: {} },
  { id: 's5', title: 'Member of the club', meta: {} },
  { id: 's6', title: 'Northern lights from a glass cabin', meta: {} },
  { id: 's7', title: 'Heli-ski in British Columbia', meta: {} }
];

function viewSignIn() {
  const supported = passkeysSupported();
  app.innerHTML = `<div class="home signin">
    <header><span class="mast">Goventi</span></header>
    <main class="hero">
      <div class="left">
        <span class="greet fx" style="animation-delay:.1s">${greeting()}</span>
        <h1 class="fx" style="animation-delay:.25s">Turn left.</h1>
        <div class="rule"></div>
        <div class="panel fx" style="animation-delay:.5s">
          <div class="row">
            <button class="cta" data-action="signin">Sign in</button>
            <button class="cta ghost" data-action="showjoin">Join</button>
          </div>
          <form class="join" id="joinform" hidden>
            <label>Your name<input class="field" name="name" autocomplete="name" required maxlength="60"></label>
            <label>Invite code<input class="field" name="invite" autocomplete="off" required></label>
            <button class="btn" type="submit">Make my passkey</button>
            <span class="small">Your phone or computer saves a passkey for Goventi. No password to remember.</span>
          </form>
          <form class="join" id="addform" hidden>
            <label>Code from your other device<input class="field" name="code" autocomplete="one-time-code" autocapitalize="characters" spellcheck="false" required maxlength="14" placeholder="ABCDE-12345"></label>
            <button class="btn" type="submit">Make a passkey here</button>
            <span class="small">Already signed in somewhere? There, open Devices and click Add a device to get a code.</span>
          </form>
          <button class="linkbtn" data-action="showadd" style="align-self:flex-start">Add this device to my account</button>
          <p class="error" id="err">${supported ? '' : 'This browser cannot use passkeys. Try Safari, Chrome or Edge.'}</p>
        </div>
      </div>
      <div class="table" aria-hidden="true">${tableHTML(SAMPLE, '').replace(/<a /g, '<span ').replace(/<\/a>/g, '</span>').replace(/ href="[^"]*" data-link/g, '')}</div>
    </main></div>`;
  const err = document.getElementById('err');
  app.querySelector('[data-action="signin"]').onclick = async (e) => {
    err.textContent = ''; e.target.disabled = true;
    try { const r = await signIn(); state.me = r.user; state.items = null; go('/', true); }
    catch (x) { err.textContent = x.message; }
    finally { e.target.disabled = false; }
  };
  app.querySelector('[data-action="showjoin"]').onclick = () => {
    const f = document.getElementById('joinform'); f.hidden = !f.hidden; if (!f.hidden) f.name.focus();
  };
  const addForm = document.getElementById('addform');
  const showAdd = () => { addForm.hidden = false; document.getElementById('joinform').hidden = true; addForm.code.focus(); };
  app.querySelector('[data-action="showadd"]').onclick = () => { if (addForm.hidden) showAdd(); else addForm.hidden = true; };
  if (location.pathname.replace(/\/+$/, '') === '/add') showAdd();
  addForm.onsubmit = async (e) => {
    e.preventDefault(); err.textContent = '';
    const b = addForm.querySelector('button'); b.disabled = true;
    try { const r = await addDevice(addForm.code.value.trim()); state.me = r.user; state.items = null; go('/', true); }
    catch (x) { err.textContent = x.message; }
    finally { b.disabled = false; }
  };
  document.getElementById('joinform').onsubmit = async (e) => {
    e.preventDefault(); err.textContent = '';
    const f = e.target; const b = f.querySelector('button'); b.disabled = true;
    try { const r = await join(f.name.value.trim(), f.invite.value.trim()); state.me = r.user; state.items = []; go('/', true); }
    catch (x) { err.textContent = x.message; }
    finally { b.disabled = false; }
  };
}

// ---------- home ----------
async function viewHome() {
  const items = await loadItems();
  const open = items.filter((x) => !x.lived).slice().reverse(); // newest first
  const extra = open.length - SLOTS.length;
  app.innerHTML = `<div class="home">
    <header><a class="mast" href="/" data-link>Goventi</a><button class="linkbtn" data-action="signout">Sign out</button></header>
    <main class="hero">
      <div class="left">
        <span class="greet fx" style="animation-delay:.1s">${greeting()}, ${esc(state.me.name)}</span>
        <h1 class="fx" style="animation-delay:.25s">Turn left.</h1>
        <div class="rule"></div>
        <a class="cta fx" href="/world" data-link style="animation-delay:.5s">My world</a>
      </div>
      <div class="table">${tableHTML(open, state.me.name)}
        ${extra > 0 ? `<a class="more" href="/world" data-link>${extra} more in my world</a>` : ''}</div>
    </main></div>`;
}

// ---------- add box (shared by My world and the bucket list) ----------
function addBoxHTML(id, chips) {
  return `<div class="addbox" data-addbox>
    <form autocomplete="off"><label for="${id}" class="sr">Add to my world</label>
      <input id="${id}" class="field" name="q" placeholder="Add to my world" maxlength="120" role="combobox" aria-expanded="false" aria-controls="${id}-list">
      <button class="btn" type="submit">Add</button></form>
    <ul class="suggest" id="${id}-list" role="listbox" hidden></ul>
    ${chips ? '<div class="chips" data-chips></div>' : ''}
  </div>`;
}
async function wireAddBox(root, onAdded) {
  const box = root.querySelector('[data-addbox]');
  const input = box.querySelector('input'); const list = box.querySelector('.suggest'); const chips = box.querySelector('[data-chips]');
  const catalog = await loadCatalog();
  const mine = new Set((state.items || []).map((x) => x.title.toLowerCase()));
  const fresh = () => catalog.filter((c) => !mine.has(c.title.toLowerCase()));
  const add = async (body) => {
    const { item } = await api('/items', { method: 'POST', body });
    putItem(item); mine.add(item.title.toLowerCase());
    input.value = ''; list.hidden = true; onAdded(item);
  };
  const show = () => {
    const q = input.value.trim().toLowerCase();
    const hits = q ? fresh().filter((c) => (c.title + ' ' + c.tag).toLowerCase().includes(q)).slice(0, 6) : [];
    list.innerHTML = hits.map((c) => `<li><button type="button" data-cat="${esc(c.id)}">${esc(c.title)}<span>${esc(c.price)}</span></button></li>`).join('');
    list.hidden = !hits.length; input.setAttribute('aria-expanded', String(!!hits.length));
  };
  input.addEventListener('input', show);
  list.addEventListener('click', (e) => { const b = e.target.closest('[data-cat]'); if (b) add({ catalogId: b.dataset.cat }); });
  box.querySelector('form').onsubmit = (e) => { e.preventDefault(); const t = input.value.trim(); if (t) add({ title: t }); };
  if (chips) {
    const pick = fresh().slice(0, 6);
    chips.innerHTML = pick.map((c) => `<button type="button" data-cat="${esc(c.id)}">${esc(c.title)}</button>`).join('');
    chips.addEventListener('click', (e) => { const b = e.target.closest('[data-cat]'); if (b) add({ catalogId: b.dataset.cat }); });
  }
}

// ---------- my world ----------
const ICONS = {
  pass: 'M4 20l26-10-26-6 6 8-6 8zM10 12h8', club: 'M7 29V9a10 10 0 0 1 20 0v20M4 29h26M13 19h8',
  car: 'M5 21l3-8h18l3 8v6H5zM9 27v3M25 27v3M10 21h2M22 21h2',
  watch: 'M17 9a8 8 0 1 1 0 16 8 8 0 0 1 0-16zM13 9l1-6h6l1 6M13 25l1 6h6l1-6M17 13v4l3 2',
  golf: 'M10 30V4l14 5-14 5M6 30h12', key: 'M6 28V10l11-6 11 6v18zM14 28v-8h6v8',
  passport: 'M8 4h18v26H8zM17 12a5 5 0 1 0 0 10 5 5 0 0 0 0-10z', ticket: 'M17 4l4 9 9 1-7 6 2 9-8-5-8 5 2-9-7-6 9-1z',
  anchor: 'M17 4a3 3 0 1 1 0 6 3 3 0 0 1 0-6zM17 10v20M10 15h14M5 20c0 6 6 10 12 10s12-4 12-10', mountain: 'M3 28l10-16 6 8 4-5 8 13z',
  glass: 'M11 4h12l-1 12a5 5 0 0 1-10 0zM17 21v9M12 30h10', disc: 'M17 4a13 13 0 1 1 0 26 13 13 0 0 1 0-26zM17 14a3 3 0 1 1 0 6 3 3 0 0 1 0-6z'
};
// Each drawn object gets the nearest small icon for the My world tiles.
const ICON_OF = {
  window: 'pass', wings: 'pass', label: 'pass', porthole: 'anchor', helm: 'anchor', aurora: 'mountain', summit: 'mountain',
  compass: 'passport', postcard: 'passport', passport: 'passport', glass: 'glass', watch: 'watch', alarm: 'watch',
  club: 'club', hanger: 'club', carkey: 'car', hotelkey: 'key', housekey: 'key', golf: 'golf', vinyl: 'disc'
};
function tileHTML(x) {
  const pct = x.total ? Math.round((x.done / x.total) * 100) : 0;
  return `<article class="tile">
    <svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true" fill="none" stroke="#D7261E" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${ICONS[ICON_OF[kindOf(x)]] || ICONS.ticket}"/></svg>
    <span class="t">${esc(x.title)}</span>
    <span class="tg">${esc(x.tag)} · ${x.reach === 'within' ? 'Within reach' : 'Working toward'}</span>
    <div class="prog" aria-label="${x.done} of ${x.total} steps"><i style="width:${pct}%"></i></div>
    <div class="acts"><a class="btn small" href="/plan/${esc(x.id)}" data-link>Plan</a>
      <button class="outline" data-lived="${esc(x.id)}">Mark as lived</button></div>
  </article>`;
}

async function viewWorld() {
  const [items, journal, pagesData] = await Promise.all([loadItems(), api('/journal?limit=5'), api('/pages').catch(() => ({ pages: [] }))]);
  const open = items.filter((x) => !x.lived); const lived = items.filter((x) => x.lived);
  const today = dayKey(); const todayPage = journal.pages.find((p) => p.day === today);
  const recent = journal.pages.filter((p) => p.day !== today).slice(0, 4);
  const now = new Date();
  app.innerHTML = shell('world', `<main class="page">
    <div class="fx" style="display:flex;flex-wrap:wrap;align-items:flex-end;justify-content:space-between;gap:20px">
      <h1 class="h1">My world</h1>
      <span class="kicker" style="padding-bottom:12px">${esc(state.me.name)} · ${now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</span>
    </div>
    <div class="rule" style="margin:24px 0 40px"></div>
    ${pagesHTML(pagesData.pages)}
    <div class="two">
      <section aria-label="My things" class="fx" style="animation-delay:.15s">
        <div class="secthead"><h2 class="h2">Things</h2><span class="count">${open.length} open</span></div>
        ${open.length ? `<div class="tiles">${open.map(tileHTML).join('')}</div>` : '<p class="empty">Nothing here yet.</p>'}
        ${lived.length ? `<div class="livedrow"><span class="lbl">Lived · ${lived.length}</span>
          ${lived.map((x) => `<a href="/plan/${esc(x.id)}" data-link>${esc(x.title)}</a>`).join('')}</div>` : ''}
        ${addBoxHTML('mw-add', open.length < 3)}
      </section>
      <aside aria-label="Journal" class="fx" style="animation-delay:.3s;display:flex;flex-direction:column;gap:24px">
        <div class="card" id="today"></div>
        <div>
          <div class="secthead" style="margin-bottom:0"><h2 class="h2" style="font-size:26px">Past pages</h2><a href="/journal" data-link style="font-size:14px;font-weight:700">All pages</a></div>
          <div class="past">${recent.length ? recent.map((p) => { const d = parseDay(p.day);
            return `<a href="/journal/${p.day}" data-link><span><span class="d">${d.getDate()}</span><span class="mo">${MONTHS[d.getMonth()].slice(0, 3)}</span></span>
              <span style="display:flex;flex-direction:column;gap:4px;min-width:0"><span class="tt">${esc(p.title || 'A page')}</span><span class="tx">${esc(p.body)}</span></span></a>`; }).join('')
            : '<p class="empty">Your pages show up here.</p>'}</div>
        </div>
      </aside>
    </div></main>`);

  const todayBox = document.getElementById('today');
  const drawToday = (page, editing) => {
    const head = `<div style="display:flex;align-items:baseline;justify-content:space-between;gap:12px;margin-bottom:16px"><h2 class="h2">Today</h2>
      <span class="count">${now.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span></div>`;
    if (page && !editing) {
      todayBox.innerHTML = head + `<div class="todaytext">${esc(page.body)}</div><button class="outline" style="margin-top:14px" data-edit>Edit</button>`;
      todayBox.querySelector('[data-edit]').onclick = () => drawToday(page, true);
    } else {
      todayBox.innerHTML = head + `<form style="display:flex;flex-direction:column;gap:12px"><label for="mw-today" class="sr">Today's page</label>
        <textarea id="mw-today" class="lined" rows="6" placeholder="Write a line.">${esc(page ? page.body : '')}</textarea>
        <button class="btn dark" type="submit" style="align-self:flex-start">Save</button></form>`;
      todayBox.querySelector('form').onsubmit = async (e) => {
        e.preventDefault(); const body = e.target.querySelector('textarea').value.trim(); if (!body) return;
        const r = await api('/journal/' + today, { method: 'PUT', body: { title: page?.title || '', body, writtenAt: page?.writtenAt || new Date().toISOString() } });
        drawToday(r.page, false);
      };
    }
  };
  drawToday(todayPage, false);

  app.querySelectorAll('[data-lived]').forEach((b) => b.onclick = async () => {
    const { item } = await api('/items/' + b.dataset.lived, { method: 'PATCH', body: { lived: true } });
    putItem(item); viewWorld();
  });
  await wireAddBox(app, () => viewWorld());
}

// ---------- pages that AIs keep ----------
function whenText(iso) {
  const d = new Date(iso); if (isNaN(d)) return '';
  const today = new Date(); const y = new Date(); y.setDate(y.getDate() - 1);
  const day = d.toDateString() === today.toDateString() ? 'today' : d.toDateString() === y.toDateString() ? 'yesterday'
    : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  return `${day}, ${fmtTime(iso)}`;
}
function pagesHTML(pages) {
  return `<section aria-label="Pages" class="fx pages" style="animation-delay:.1s">
    <div class="secthead"><h2 class="h2">Pages</h2><a href="/ais" data-link style="font-size:14px;font-weight:700">My AIs</a></div>
    ${pages.length ? `<div class="ptiles">${pages.map((p) => `<a class="ptile" href="/p/${esc(p.slug)}" data-link>
        <span class="pk">Updated ${esc(whenText(p.updatedAt))}</span>
        <span class="pt">${esc(p.title)}</span>
        ${p.summary ? `<span class="ps">${esc(p.summary)}</span>` : ''}
        <span class="pb">Kept by ${esc(p.aiName)}</span></a>`).join('')}</div>`
      : `<p class="empty">No pages yet. Connect an AI under <a href="/ais" data-link>My AIs</a> and it can keep pages here.</p>`}
  </section>`;
}

async function viewPage(slug) {
  const { page } = await api('/pages/' + encodeURIComponent(slug));
  app.innerHTML = shell('', `<main class="page">
    <div class="pagebar fx"><span>Kept by <b>${esc(page.aiName)}</b></span><span>Updated ${esc(whenText(page.updatedAt))}</span></div>
    <h1 class="h1 fx" style="font-size:clamp(44px,6vw,84px)">${esc(page.title)}</h1>
    ${page.summary ? `<p class="lede fx">${esc(page.summary)}</p>` : ''}
    <div class="rule" style="margin:24px 0 36px"></div>
    <article class="md">${renderMarkdown(page.body)}</article>
    <div style="display:flex;flex-wrap:wrap;gap:20px;align-items:center;margin-top:56px;border-top:1px solid var(--line);padding-top:20px">
      <a href="/world" data-link style="min-height:44px;display:inline-flex;align-items:center;font-size:15px;font-weight:700">Back to my world</a>
      <button class="linkbtn" data-remove>Remove this page</button>
    </div></main>`);
  app.querySelector('[data-remove]').onclick = async () => {
    if (!confirm(`Remove "${page.title}"? ${page.aiName} can make it again next time it runs.`)) return;
    await api('/pages/' + encodeURIComponent(slug), { method: 'DELETE' });
    go('/world');
  };
}

// ---------- my AIs ----------
async function viewAis(justMade) {
  const [{ ais }, { activity }] = await Promise.all([api('/ais'), api('/activity')]);
  const live = ais.filter((a) => !a.revoked); const gone = ais.filter((a) => a.revoked);
  const card = (a) => `<article class="aicard ${a.revoked ? 'off' : ''}">
      <div class="aitop"><span class="ainame">${esc(a.name)}</span><span class="aistate">${a.revoked ? 'Key taken back' : a.lastUsedAt ? 'Connected' : 'Waiting for first use'}</span></div>
      <dl class="aifacts"><div><dt>Key</dt><dd class="mono">gk_••••••${esc(a.hint)}</dd></div>
        <div><dt>Pages</dt><dd>${a.pages}</dd></div>
        <div><dt>Last used</dt><dd>${a.lastUsedAt ? esc(whenText(a.lastUsedAt)) : 'Not yet'}</dd></div></dl>
      <p class="aican">Can make and change its own pages. Can't see or write your journal or your list.</p>
      ${a.revoked ? '' : `<button class="outline" data-revoke="${esc(a.id)}">Take back key</button>`}
    </article>`;
  app.innerHTML = shell('ais', `<main class="page">
    <h1 class="h1 fx">My AIs</h1>
    <div class="rule" style="margin:24px 0 40px"></div>
    <div class="two">
      <section aria-label="Connected AIs">
        <div class="secthead"><h2 class="h2">Connected</h2><span class="count">${live.length} with a key</span></div>
        <div id="newkey"></div>
        ${live.length ? `<div class="aicards">${live.map(card).join('')}</div>` : '<p class="empty">No AI has a key yet.</p>'}
        <form class="card connect" id="connect" autocomplete="off" style="margin-top:24px">
          <h3 class="h2" style="font-size:26px;margin-bottom:6px">Connect an AI</h3>
          <p style="margin:0 0 14px;color:var(--muted)">Give it a name you'll recognize. You get one address to paste into that AI. Each AI gets its own.</p>
          <label for="ai-name" class="sr">Name</label>
          <div style="display:flex;gap:10px;flex-wrap:wrap"><input id="ai-name" class="field" name="name" placeholder="Claude, daily news" maxlength="40" style="flex:1;min-width:200px">
          <button class="btn" type="submit">Make a key</button></div>
          <p class="error" id="ai-err"></p>
        </form>
        ${gone.length ? `<details style="margin-top:28px"><summary style="cursor:pointer;font-weight:700">Keys taken back · ${gone.length}</summary><div class="aicards" style="margin-top:16px">${gone.map(card).join('')}</div></details>` : ''}
      </section>
      <aside style="display:flex;flex-direction:column;gap:24px">
        <div class="card"><h2 class="h2" style="font-size:26px;margin-bottom:10px">How it works</h2>
          <p style="margin:0 0 10px;line-height:1.55">A key is like a valet key. It opens one door: that AI's own pages. Your journal and your list have no door at all.</p>
          <p style="margin:0;line-height:1.55">Take a key back and that AI stops at once. Its pages stay until you remove them.</p></div>
        <div><div class="secthead" style="margin-bottom:6px"><h2 class="h2" style="font-size:26px">Activity</h2></div>
          <ul class="activity">${activity.length ? activity.map((x) => `<li class="${x.ok ? '' : 'no'}"><span class="when">${esc(whenText(x.at))}</span><span><b>${esc(x.aiName)}</b> ${esc(x.action)}</span></li>`).join('') : '<li><span class="empty" style="font-size:17px">Nothing yet.</span></li>'}</ul></div>
      </aside>
    </div></main>`);

  if (justMade) {
    const box = document.getElementById('newkey');
    box.innerHTML = `<div class="card keybox"><h3 class="h2" style="font-size:24px;margin-bottom:6px">${esc(justMade.ai.name)} is ready</h3>
      <p style="margin:0 0 12px">Copy this address now. It won't be shown again. Treat it like a password.</p>
      <div class="keyrow"><code class="mono" id="addr">${esc(justMade.address)}</code><button class="btn small dark" data-copy>Copy</button></div>
      <p class="small" style="margin:12px 0 0;color:var(--muted)">In the AI app, add a custom connector and paste this as its address. Apps that ask for a server address and a key separately: address ${esc(justMade.endpoint)}, key is the part after /mcp/.</p></div>`;
    box.querySelector('[data-copy]').onclick = async (e) => {
      try { await navigator.clipboard.writeText(justMade.address); e.target.textContent = 'Copied'; } catch { e.target.textContent = 'Select and copy'; }
    };
  }
  document.getElementById('connect').onsubmit = async (e) => {
    e.preventDefault(); const name = e.target.name.value.trim(); const err = document.getElementById('ai-err'); err.textContent = '';
    if (!name) { err.textContent = 'Give it a name first.'; return; }
    try { const made = await api('/ais', { method: 'POST', body: { name } }); await viewAis(made); }
    catch (x) { err.textContent = x.message; }
  };
  app.querySelectorAll('[data-revoke]').forEach((b) => b.onclick = async () => {
    const a = ais.find((x) => x.id === b.dataset.revoke);
    if (!confirm(`Take back ${a.name}'s key? It stops working right away. Its pages stay.`)) return;
    await api('/ais/' + a.id, { method: 'DELETE' });
    viewAis();
  });
}

// ---------- devices ----------
function deviceLabel(d) {
  const t = d.transports || [];
  if (t.includes('hybrid')) return 'Passkey on a phone';
  if (t.includes('internal')) return 'Passkey saved on a device';
  if (t.includes('usb') || t.includes('nfc')) return 'Security key';
  return 'Passkey';
}
async function viewDevices() {
  const { devices } = await api('/devices');
  app.innerHTML = shell('', `<main class="page">
    <h1 class="h1 fx">Devices</h1>
    <div class="rule" style="margin:24px 0 40px"></div>
    <div class="two">
      <section aria-label="Your passkeys">
        <div class="secthead"><h2 class="h2">Your passkeys</h2><span class="count">${devices.length}</span></div>
        <ul class="activity">${devices.map((d, i) => `<li style="grid-template-columns:minmax(0,1fr) auto;align-items:center">
          <span><b>${esc(deviceLabel(d))}</b><br><span class="when">Added ${esc(new Date(d.createdAt.replace(' ', 'T') + 'Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }))}</span></span>
          ${devices.length > 1 ? `<button class="outline" data-remove="${esc(d.id)}">Remove</button>` : ''}</li>`).join('')}</ul>
      </section>
      <aside class="card" id="adddev">
        <h2 class="h2" style="font-size:26px;margin-bottom:10px">Add a device</h2>
        <p style="margin:0 0 16px;line-height:1.55">Get a code here, then type it on your Mac or phone. That device makes its own passkey for this account.</p>
        <button class="btn" data-code>Get a code</button>
      </aside>
    </div></main>`);
  const box = document.getElementById('adddev');
  box.querySelector('[data-code]').onclick = async () => {
    const { code, minutes } = await api('/devices/code', { method: 'POST' });
    box.innerHTML = `<h2 class="h2" style="font-size:26px;margin-bottom:10px">Your code</h2>
      <div class="devcode mono">${esc(code)}</div>
      <ol style="margin:16px 0 0;padding-left:20px;line-height:1.7">
        <li>On the other device, open <b>${esc(location.host)}/add</b></li>
        <li>Type this code and tap <b>Make a passkey here</b></li>
        <li>Approve with Face ID, Touch ID or the device PIN</li></ol>
      <p class="small" style="margin-top:14px">Works once, for the next ${minutes} minutes.</p>
      <button class="btn ghost small" data-again style="margin-top:8px">Done, refresh the list</button>`;
    box.querySelector('[data-again]').onclick = () => viewDevices();
  };
  app.querySelectorAll('[data-remove]').forEach((b) => b.onclick = async () => {
    if (!confirm('Remove this passkey? That device will need a new code to sign in again.')) return;
    await api('/devices/' + encodeURIComponent(b.dataset.remove), { method: 'DELETE' });
    viewDevices();
  });
}

// ---------- plan ----------
function nudge(done, total) {
  if (total && done === total) return 'Done. Every step.';
  if (total - done === 1) return 'One step left.';
  return total && done / total >= 0.5 ? 'More than halfway there.' : 'Started. That counts.';
}
function party(item) {
  const colors = ['#D7261E', '#1A1A1A', '#C9A24A', '#2F6FEB', '#24513A'];
  let bits = '';
  for (let i = 0; i < 40; i++) bits += `<span class="bit" style="left:${(i * 37) % 100}%;background:${colors[i % 5]};animation-duration:${2.2 + (i % 7) * 0.35}s;animation-delay:${(i % 10) * 0.12}s"></span>`;
  const el = document.createElement('div');
  el.className = 'party'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Lived it');
  el.innerHTML = `${bits}<div class="box"><div class="kicker">${new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}</div>
    <div class="big">Lived it.</div><div class="what">${esc(item.title)}</div>
    <div class="acts"><a class="btn" href="/world" data-link>Back to my world</a><button class="btn ghost" data-close>Stay here</button></div></div>`;
  document.body.appendChild(el);
  const close = () => el.remove();
  el.querySelector('[data-close]').onclick = close;
  el.querySelector('a').addEventListener('click', close);
  el.querySelector('[data-close]').focus();
}

async function viewPlan(itemId) {
  let { item } = await api('/items/' + encodeURIComponent(itemId));
  const draw = () => {
    const pct = item.total ? Math.round((item.done / item.total) * 100) : 0;
    app.innerHTML = shell('', `<main class="page">
      <div class="fx" style="display:flex;flex-direction:column;gap:14px">
        <div style="display:flex;flex-wrap:wrap;align-items:center;gap:12px">
          <button class="chip ${item.reach}" data-reach title="Switch">${item.reach === 'within' ? 'Within reach' : 'Working toward'}</button>
          <span class="count">${esc(item.when)}</span>
        </div>
        <div class="plantitle"><h1 class="h1">${esc(item.title)}</h1>${item.lived ? '<span class="stamp">Lived it</span>' : ''}</div>
      </div>
      <div class="rule" style="margin:26px 0 36px"></div>
      <div class="two">
        <section aria-label="Steps">
          <div style="display:flex;align-items:baseline;justify-content:space-between;gap:12px;margin-bottom:12px">
            <h2 class="h2" style="font-size:32px">Steps</h2><span style="font-size:15px;font-weight:600">${item.done} of ${item.total}</span></div>
          <div class="bar"><i style="width:${pct}%"></i></div>
          <p class="nudge">${nudge(item.done, item.total)}</p>
          <ul class="steps">${item.steps.map((s) => `<li class="${s.done ? 'done' : ''}">
            <button class="st" data-step="${esc(s.id)}" aria-pressed="${s.done}"><span class="box"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="#FFFFFF" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8.5l3.2 3.2L13 4.5"/></svg></span>
            <span class="tx"><b>${esc(s.text)}</b>${s.note ? `<span>${esc(s.note)}</span>` : ''}</span></button>
            <button class="x" data-delstep="${esc(s.id)}" aria-label="Remove step: ${esc(s.text)}">×</button></li>`).join('')}</ul>
          <form class="addstep" autocomplete="off"><label for="pl-step" class="sr">Add a step</label>
            <input id="pl-step" class="field" placeholder="Add a step" maxlength="140"><button class="btn dark" type="submit">Add</button></form>
        </section>
        <aside style="display:flex;flex-direction:column;gap:20px">
          <div class="facts">
            <label>When<input data-field="when" value="${esc(item.when)}" placeholder="Pick a time" maxlength="60"></label>
            <label>Sticker price<input data-field="price" value="${esc(item.price)}" placeholder="$" maxlength="60"></label>
          </div>
          <div class="card" style="padding:22px">
            <label for="pl-why" style="display:block;font-family:var(--serif);font-weight:900;font-size:26px;margin-bottom:10px">Why</label>
            <textarea id="pl-why" class="lined" rows="5" data-field="why">${esc(item.why)}</textarea>
          </div>
          ${item.lived ? '' : '<button class="outline" data-livednow style="align-self:flex-start">Mark as lived</button>'}
          <a href="/world" data-link style="min-height:44px;display:inline-flex;align-items:center;font-size:15px;font-weight:700">Back to my world</a>
          <button class="linkbtn" data-remove style="align-self:flex-start">Take it off my list</button>
        </aside>
      </div></main>`);

    app.querySelectorAll('[data-step]').forEach((b) => b.onclick = async () => {
      const s = item.steps.find((x) => x.id === b.dataset.step);
      const r = await api(`/items/${item.id}/steps/${s.id}`, { method: 'PATCH', body: { done: !s.done } });
      item = r.item; putItem(item); draw();
      if (r.justLived) party(item);
    });
    app.querySelectorAll('[data-delstep]').forEach((b) => b.onclick = async () => {
      const r = await api(`/items/${item.id}/steps/${b.dataset.delstep}`, { method: 'DELETE' });
      item = r.item; putItem(item); draw();
    });
    app.querySelector('.addstep').onsubmit = async (e) => {
      e.preventDefault(); const t = e.target.querySelector('input').value.trim(); if (!t) return;
      const r = await api(`/items/${item.id}/steps`, { method: 'POST', body: { text: t } });
      item = r.item; putItem(item); draw(); document.getElementById('pl-step').focus();
    };
    app.querySelector('[data-reach]').onclick = async () => {
      const r = await api('/items/' + item.id, { method: 'PATCH', body: { reach: item.reach === 'within' ? 'toward' : 'within' } });
      item = r.item; putItem(item); draw();
    };
    app.querySelectorAll('[data-field]').forEach((el) => el.addEventListener('change', async () => {
      const r = await api('/items/' + item.id, { method: 'PATCH', body: { [el.dataset.field]: el.value } });
      item = r.item; putItem(item);
      const when = app.querySelector('.count'); if (when) when.textContent = item.when;
    }));
    const livedNow = app.querySelector('[data-livednow]');
    if (livedNow) livedNow.onclick = async () => {
      const r = await api('/items/' + item.id, { method: 'PATCH', body: { lived: true } });
      item = r.item; putItem(item); draw(); party(item);
    };
    app.querySelector('[data-remove]').onclick = async () => {
      if (!confirm(`Take "${item.title}" off your list? Its plan goes with it.`)) return;
      await api('/items/' + item.id, { method: 'DELETE' });
      state.items = (state.items || []).filter((x) => x.id !== item.id);
      go('/world');
    };
  };
  draw();
}

// ---------- journal ----------
async function viewJournal(rest) {
  const today = dayKey();
  let sel = /^\d{4}-\d{2}-\d{2}$/.test(rest) ? rest : today;
  const data = await api('/journal?limit=365');
  const pages = {}; data.pages.forEach((p) => { pages[p.day] = p; });
  let view = parseDay(sel); view = new Date(view.getFullYear(), view.getMonth(), 1);
  let editing = false;

  const streak = () => { let n = 0; const d = new Date(); if (!pages[today]) d.setDate(d.getDate() - 1); while (pages[dayKey(d)]) { n++; d.setDate(d.getDate() - 1); } return n; };

  const draw = () => {
    const first = view.getDay(); const dim = new Date(view.getFullYear(), view.getMonth() + 1, 0).getDate();
    let cells = ''; let monthN = 0;
    for (let i = 0; i < first; i++) cells += '<span aria-hidden="true"></span>';
    for (let d = 1; d <= dim; d++) {
      const k = dayKey(new Date(view.getFullYear(), view.getMonth(), d)); const has = !!pages[k]; if (has) monthN++;
      const cls = ['day', has && 'has', k === today && 'today', k === sel && 'sel'].filter(Boolean).join(' ');
      cells += `<button class="${cls}" data-day="${k}" aria-pressed="${k === sel}" aria-label="${MONTHS[view.getMonth()]} ${d}${has ? ', a page written' : ''}${k === today ? ', today' : ''}">${d}<small>${k === today ? 'Today' : has ? '•' : ''}</small></button>`;
    }
    const p = pages[sel]; const sd = parseDay(sel);
    let sheet;
    if (p && !editing) {
      sheet = `<h3>${esc(p.title || 'A page')}</h3><p class="body"><span class="drop">${esc(p.body.charAt(0))}</span>${esc(p.body.slice(1))}</p>
        <button class="btn ghost small" data-edit style="margin-top:24px">Edit this page</button>`;
    } else if (p || sel === today || editing) {
      sheet = `<form><label>Headline, if it has one<input name="title" value="${esc(p ? p.title : '')}" placeholder="A good day for no reason" maxlength="120"></label>
        <label>${sel === today ? 'Today’s page' : 'This page'}<textarea name="body" rows="8" placeholder="What happened, what you noticed, what you want next.">${esc(p ? p.body : '')}</textarea></label>
        <div style="display:flex;flex-wrap:wrap;align-items:center;gap:16px"><button class="btn" type="submit">Save the page</button>
        ${p ? '<button class="btn ghost" type="button" data-cancel>Cancel</button>' : ''}<span class="small">Private to you.</span></div></form>`;
    } else {
      sheet = `<div style="display:flex;flex-direction:column;gap:16px;padding-top:40px"><h3 style="margin:0">A blank page.</h3>
        <p class="body" style="color:var(--muted);font-size:22px">Not every day needs one.</p>
        <div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn ghost" data-today>Go to today</button><button class="btn ghost" data-write>Write this page</button></div></div>`;
    }
    const all = Object.keys(pages).sort().reverse();
    app.innerHTML = shell('journal', `<main class="page">
      <div class="fx" style="display:flex;flex-wrap:wrap;align-items:flex-end;justify-content:space-between;gap:24px;margin-bottom:12px">
        <h1 class="h1">Journal</h1>
        <div class="stats"><div><b>${all.length}</b><span>Pages written</span></div><div><b style="color:var(--red-dark)">${streak()}</b><span>Days in a row</span></div></div>
      </div>
      <div class="rule" style="margin-bottom:40px"></div>
      <div class="two" style="grid-template-columns:minmax(0,5fr) minmax(0,7fr)">
        <section class="cal" aria-label="Calendar">
          <div class="hd"><button data-prev aria-label="Previous month"><svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="#1A1A1A" stroke-width="2" aria-hidden="true"><path d="M11 3L5 9l6 6"/></svg></button>
            <h2 class="h2" style="font-size:28px">${MONTHS[view.getMonth()]} ${view.getFullYear()}</h2>
            <button data-next aria-label="Next month"><svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="#1A1A1A" stroke-width="2" aria-hidden="true"><path d="M7 3l6 6-6 6"/></svg></button></div>
          <div class="dows"><span>S</span><span>M</span><span>T</span><span>W</span><span>T</span><span>F</span><span>S</span></div>
          <div class="grid">${cells}</div>
          <div class="legend"><span><i style="background:var(--red)"></i>A page written</span><span><i style="border:2px dashed var(--red)"></i>Today</span>
            <span>${monthN === 1 ? '1 page this month' : monthN + ' pages this month'}</span></div>
        </section>
        <section class="sheet" aria-label="Selected page">
          <div class="meta"><b>${DOWS[sd.getDay()]}, ${MONTHS[sd.getMonth()]} ${sd.getDate()}</b><span>${p ? 'Written at ' + fmtTime(p.writtenAt) : sel === today ? 'Today' : ''}</span></div>
          ${sheet}
        </section>
      </div>
      <section aria-label="Past pages" style="margin-top:72px">
        <div class="secthead" style="margin-bottom:8px"><h2 class="h2" style="font-size:40px">Past pages</h2></div>
        <div class="rows">${all.length ? all.map((k) => { const d = parseDay(k); const x = pages[k];
          return `<a href="/journal/${k}" data-day-link="${k}" class="${k === sel ? 'sel' : ''}"><span><span class="d">${d.getDate()}</span><span class="mo">${MONTHS[d.getMonth()].slice(0, 3)} · ${DOWS[d.getDay()].slice(0, 3)}</span></span>
            <span style="min-width:0"><span class="tt">${esc(x.title || 'A page')}</span><span class="tx">${esc(x.body)}</span></span></a>`; }).join('')
          : '<p class="empty">Your first page is today’s.</p>'}</div>
      </section></main>`);

    const pick = (k) => { sel = k; editing = false; const d = parseDay(k); view = new Date(d.getFullYear(), d.getMonth(), 1); history.replaceState({}, '', k === today ? '/journal' : '/journal/' + k); draw(); };
    app.querySelectorAll('[data-day]').forEach((b) => b.onclick = () => pick(b.dataset.day));
    app.querySelectorAll('[data-day-link]').forEach((a) => a.onclick = (e) => { e.preventDefault(); e.stopPropagation(); pick(a.dataset.dayLink); window.scrollTo({ top: 0, behavior: 'smooth' }); });
    app.querySelector('[data-prev]').onclick = () => { view = new Date(view.getFullYear(), view.getMonth() - 1, 1); draw(); };
    app.querySelector('[data-next]').onclick = () => { view = new Date(view.getFullYear(), view.getMonth() + 1, 1); draw(); };
    const q = (s) => app.querySelector(s);
    if (q('[data-edit]')) q('[data-edit]').onclick = () => { editing = true; draw(); };
    if (q('[data-cancel]')) q('[data-cancel]').onclick = () => { editing = false; draw(); };
    if (q('[data-today]')) q('[data-today]').onclick = () => pick(today);
    if (q('[data-write]')) q('[data-write]').onclick = () => { editing = true; draw(); };
    const form = q('.sheet form');
    if (form) form.onsubmit = async (e) => {
      e.preventDefault();
      const body = form.body.value.trim(); const title = form.title.value.trim();
      if (!body && !pages[sel]) return;
      const r = await api('/journal/' + sel, { method: 'PUT', body: { title: title || body.split(/[.!?\n]/)[0].slice(0, 48), body, writtenAt: pages[sel]?.writtenAt || new Date().toISOString() } });
      if (r.page) pages[sel] = r.page; else delete pages[sel];
      editing = false; draw();
    };
  };
  draw();
}

// ---------- bucket list ----------
async function viewList() {
  const items = await loadItems();
  let filter = 'all';
  const draw = () => {
    const tags = [...new Set(items.map((x) => x.tag))];
    const done = items.filter((x) => x.lived).length; const left = items.length - done;
    const pct = items.length ? Math.round((done / items.length) * 100) : 0;
    const quip = !items.length ? 'Every list starts with one line.' : done === 0 ? 'Nothing lived yet. Plenty of time.' : left === 0 ? 'All of it. Time for a longer list.' : done >= left ? 'More lived than not. Keep going.' : 'A good start. The list is long on purpose.';
    const shown = items.map((x, i) => ({ x, i })).filter(({ x }) => filter === 'all' || (filter === 'lived' ? x.lived : x.tag === filter));
    const filters = [['all', 'All'], ...tags.map((t) => [t, t]), ['lived', 'Lived it']];
    app.innerHTML = shell('list', `<main class="page">
      <div class="fx two" style="grid-template-columns:minmax(0,7fr) minmax(0,4fr);align-items:end;margin-bottom:12px">
        <div style="display:flex;flex-direction:column;gap:14px"><span class="kicker" style="font-size:13px">${esc(state.me.name)}</span>
          <h1 class="h1">The Bucket List</h1>
          <p style="margin:0;font-family:var(--serif);font-style:italic;font-size:clamp(22px,2.4vw,30px);line-height:1.3;max-width:640px">Things to do before the knees file a formal complaint.</p></div>
        <div class="tally"><div class="nums"><b class="r">${done}</b><span>lived</span><b>${left}</b><span>to go</span></div>
          <div class="tb"><i style="width:${pct}%"></i></div><em>${quip}</em></div>
      </div>
      <div class="rule" style="margin:28px 0"></div>
      ${items.length ? `<div class="filters" role="group" aria-label="Filter the list">${filters.map(([k, l]) => `<button data-filter="${esc(k)}" aria-pressed="${filter === k}">${esc(l)}</button>`).join('')}</div>` : ''}
      <div class="cards">${shown.map(({ x, i }) => `<article class="bcard ${x.lived ? 'lived' : ''}">
        <span class="no">${String(i + 1).padStart(2, '0')}</span>
        <div class="body"><span class="tg">${esc(x.tag)}${x.price ? ' · ' + esc(x.price) : ''}</span>
          <a class="tt" href="/plan/${esc(x.id)}" data-link>${esc(x.title)}</a>
          ${x.note ? `<span class="nt">${esc(x.note)}</span>` : ''}
          <div class="acts"><button class="outline" data-toggle="${esc(x.id)}" aria-pressed="${x.lived}">${x.lived ? 'Lived it' : 'Mark as lived'}</button>
            <a class="btn small" href="/plan/${esc(x.id)}" data-link>Plan</a></div></div>
        ${x.lived ? `<span class="stamp" aria-hidden="true">Lived it · ${new Date(x.livedAt).getFullYear()}</span>` : ''}
      </article>`).join('')}</div>
      ${items.length && !shown.length ? '<p class="empty">Nothing here yet. Give it time.</p>' : ''}
      <div class="redform">${addBoxHTML('bl-add', !items.length).replace('class="addbox"', 'class="addbox" style="margin:0"')}</div>
    </main>`);
    app.querySelectorAll('[data-filter]').forEach((b) => b.onclick = () => { filter = b.dataset.filter; draw(); });
    app.querySelectorAll('[data-toggle]').forEach((b) => b.onclick = async () => {
      const x = items.find((y) => y.id === b.dataset.toggle);
      const { item } = await api('/items/' + x.id, { method: 'PATCH', body: { lived: !x.lived } });
      Object.assign(x, item); putItem(item); draw();
    });
    wireAddBox(app, (item) => { if (!items.includes(item)) { if (!state.items.includes(item)) items.push(item); } draw(); });
  };
  draw();
}

render();
