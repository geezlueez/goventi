// The things on the main page. Each one stands for one open item on the
// member's own list, and clicking it opens that item's plan.
import { esc } from './util.js';

// Where things sit on the table (desktop). Extra items go to My world.
export const SLOTS = [
  { left: '4%', top: '2%', r: -6 },
  { left: '58%', top: '0', r: 8 },
  { left: '78%', top: '33%', r: -4 },
  { left: '2%', top: '38%', r: 4 },
  { left: '46%', top: '40%', r: -10 },
  { left: '66%', top: '70%', r: 22 },
  { left: '22%', top: '70%', r: -14 }
];

function watchFace() {
  const d = new Date();
  const h = d.getHours(), m = d.getMinutes(), s = d.getSeconds();
  let ticks = '';
  for (let i = 0; i < 12; i++) ticks += `<span class="tick" style="height:${i % 3 === 0 ? 12 : 6}px;transform:rotate(${i * 30}deg)"></span>`;
  return `<div class="watch"><div class="face">${ticks}
    <span class="brand">Goventi</span>
    <div class="hand" style="transform:rotate(${(h % 12) * 30 + m * 0.5 + s / 120}deg)"><i style="animation:spin 43200s linear infinite"><span style="position:absolute;left:50%;top:40px;width:6px;height:43px;margin-left:-3px;border-radius:3px;background:#F7F4EE"></span></i></div>
    <div class="hand" style="transform:rotate(${m * 6 + s * 0.1}deg)"><i style="animation:spin 3600s linear infinite"><span style="position:absolute;left:50%;top:18px;width:4px;height:65px;margin-left:-2px;border-radius:2px;background:#F7F4EE"></span></i></div>
    <div class="hand" style="transform:rotate(${s * 6}deg)"><i style="animation:spin 60s linear infinite"><span style="position:absolute;left:50%;top:12px;width:2px;height:80px;margin-left:-1px;background:#D7261E"></span></i></div>
    <span class="pin"></span></div></div>`;
}

export function objectArt(item, memberName) {
  const m = item.meta || {};
  const who = esc((memberName || '').toUpperCase());
  switch (item.object) {
    case 'pass':
      return `<div class="pass"><div class="top"><span>${esc(m.head || 'Boarding pass')}</span><span>${esc(m.cls === 'J' ? 'Polaris' : (m.cls || ''))}</span></div>
        ${m.to ? `<div class="route"><div><div class="code">${esc(m.from || 'RDU')}</div><div class="city">${esc(m.fromCity || '')}</div></div>
        <svg width="34" height="16" viewBox="0 0 34 16" aria-hidden="true"><path d="M1 8h28M23 2l6 6-6 6" fill="none" stroke="#141210" stroke-width="2"/></svg>
        <div style="text-align:right"><div class="code">${esc(m.to)}</div><div class="city">${esc(m.toCity || '')}</div></div></div>`
        : `<div class="route"><div style="font-family:var(--serif);font-weight:900;font-size:20px;line-height:1.1">${esc(item.title)}</div></div>`}
        <div class="grid"><div>Seat<b>${esc(m.seat || '1A')}</b></div><div>Class<b>${esc(m.cls || 'J')}</b></div><div>Name<b class="nm">${who}</b></div></div>
        <div class="bar"></div></div>`;
    case 'watch':
      return watchFace();
    case 'golf':
      return `<div class="golf"><div class="swing">
        <svg width="30" height="34" viewBox="0 0 30 34" aria-hidden="true" style="display:block;margin:0 auto -6px"><path d="M15 32V10a8 8 0 1 1 0 0" fill="none" stroke="#3A2A1A" stroke-width="3.2" stroke-linecap="round"/></svg>
        <div class="tag"><span class="hole"></span><div class="k">${esc(m.club || 'Golf')}</div><div class="c">${esc(m.course || item.title)}</div>
        <div class="m">Member</div><div class="n">${who}</div><div class="t">Tee time ${esc(m.tee || '7:40')}</div></div></div></div>`;
    case 'club':
      return `<div class="clubcard"><div class="row"><span class="nm">${esc(m.club || 'The Club')}</span><span class="chip"></span></div>
        <div><div class="who">${who}</div><div class="since">Member since ${new Date().getFullYear()}</div></div></div>`;
    case 'key':
      return `<div class="keycard"><div class="h">${esc(m.hotel || item.title)}</div>
        <div class="row"><span class="rm">${esc(m.room || 'Key')}</span><span class="s">${m.room ? 'Suite' : 'Room'}</span></div></div>`;
    case 'car':
      return `<svg width="150" height="90" viewBox="0 0 150 90" aria-hidden="true"><circle cx="20" cy="45" r="14" fill="none" stroke="#9A9A9A" stroke-width="4"/><rect x="32" y="22" width="112" height="46" rx="23" fill="#151515"/><rect x="36" y="26" width="104" height="38" rx="19" fill="none" stroke="#3A3A3A"/><circle cx="70" cy="45" r="7" fill="#2A2A2A" stroke="#4A4A4A"/><circle cx="94" cy="45" r="7" fill="#2A2A2A" stroke="#4A4A4A"/><path d="M118 36l7 9-7 9-7-9z" fill="#C9A24A"/></svg>`;
    case 'passport':
      return `<div class="passport" style="position:relative"><svg width="46" height="46" viewBox="0 0 46 46" aria-hidden="true"><circle cx="23" cy="23" r="20" fill="none" stroke="#C9A24A" stroke-width="2"/><path d="M3 23h40M23 3c-8 10-8 30 0 40M23 3c8 10 8 30 0 40" fill="none" stroke="#C9A24A" stroke-width="1.6"/></svg>
        <span class="w">PASSPORT</span><span class="pst" aria-hidden="true">${esc(m.stamp || 'NRT')}<br>ARRIVED</span></div>`;
    default:
      return `<div class="ticket"><div class="main"><div class="k">${esc(m.kicker || 'Admit one')}</div><div class="big">${esc(m.big || item.title)}</div>
        <div class="adm">${who}</div></div><div class="stub">GOVENTI</div></div>`;
  }
}

export function tableHTML(items, memberName) {
  return items.slice(0, SLOTS.length).map((item, i) => {
    const s = SLOTS[i];
    return `<a class="obj" href="/plan/${esc(item.id)}" data-link aria-label="Open the plan: ${esc(item.title)}"
      style="--r:${s.r}deg;left:${s.left};top:${s.top};animation-delay:${0.6 + i * 0.15}s,${1.6 + i * 0.6}s">${objectArt(item, memberName)}</a>`;
  }).join('');
}
