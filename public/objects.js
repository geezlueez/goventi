// The things on the main page. Each one stands for one open item on the
// member's own list, and clicking it opens that item's plan.
// The object is picked from the item's words (see kinds.js), drawn as SVG,
// and carries the item's own name.
import { esc } from './util.js';
import { pickKind, hashOf } from './kinds.js';

// Where things sit on the table (desktop). Extra items go to My world.
export const SLOTS = [
  { left: '2%', top: '0', r: -6 },
  { left: '56%', top: '0', r: 7 },
  { left: '76%', top: '34%', r: -5 },
  { left: '0', top: '40%', r: 4 },
  { left: '40%', top: '38%', r: -8 },
  { left: '64%', top: '70%', r: 10 },
  { left: '20%', top: '70%', r: -9 }
];

const SERIF = 'Playfair Display, Georgia, serif';
const MONO = 'Space Mono, ui-monospace, monospace';
const SANS = 'Libre Franklin, system-ui, sans-serif';

// ---------- text helpers ----------
// Break a title into at most n lines of about max characters; cut the rest with an ellipsis.
export function wrap(text, max, n) {
  const words = String(text || '').trim().replace(/[.!]+$/, '').split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = '';
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const next = cur ? cur + ' ' + w : w;
    if (next.length <= max || !cur) { cur = next; continue; }
    lines.push(cur); cur = w;
    if (lines.length === n) { cur = ''; lines[n - 1] += ' ' + words.slice(i).join(' '); break; }
  }
  if (cur) lines.push(cur);
  const out = lines.slice(0, n);
  const last = out.length - 1;
  if (last >= 0 && out[last].length > max + 2) out[last] = out[last].slice(0, max).replace(/[\s,;:]+\S*$/, '') + '…';
  return out;
}
// Font size so the longest line fits the width. k is the font's average width per character.
function fit(lines, width, base, k = 0.56) {
  const longest = Math.max(1, ...lines.map((l) => l.length));
  return Math.max(9, Math.min(base, Math.floor(width / (longest * k))));
}
function text(lines, o) {
  const { x, y, size, lh = 1.08, anchor = 'middle', family = SERIF, weight = 900, fill = '#1A1A1A', italic = false, ls = 0, upper = false } = o;
  const spans = lines.map((l, i) => `<tspan x="${x}" dy="${i ? Math.round(size * lh) : 0}">${esc(upper ? l.toUpperCase() : l)}</tspan>`).join('');
  return `<text x="${x}" y="${y}" text-anchor="${anchor}" font-family="${family}" font-size="${size}" font-weight="${weight}"${italic ? ' font-style="italic"' : ''}${ls ? ` letter-spacing="${ls}"` : ''} fill="${fill}">${spans}</text>`;
}
const pick = (arr, h, shift = 0) => arr[(h >>> shift) % arr.length];
const shadow = (id) => `<filter id="${id}" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="12" stdDeviation="9" flood-color="#000" flood-opacity=".35"/></filter>`;
const brass = (id) => `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F6E7B8"/><stop offset=".45" stop-color="#C9A24A"/><stop offset=".7" stop-color="#8E6B26"/><stop offset="1" stop-color="#E2C77A"/></linearGradient>`;
const svg = (kind, w, h, vb, body) => `<svg class="o o-${kind}" width="${w}" height="${h}" viewBox="${vb}" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">${body}</svg>`;

// ---------- the objects ----------
const ART = {
  // An airliner window at altitude, clouds sliding past.
  window(item, u, h) {
    const skies = [
      { n: 'dawn', s: ['#5B4A7A', '#E98A6B', '#F8CF94'], sun: '#FFE7B0' },
      { n: 'day', s: ['#2F6FB8', '#7FB8E6', '#D6EEFA'], sun: '#FFFFFF' },
      { n: 'dusk', s: ['#241E4A', '#C9485B', '#FFB36B'], sun: '#FFD089' },
      { n: 'night', s: ['#05081A', '#18224A', '#34447A'], sun: '#F3EBD2' }
    ];
    const sky = pick(skies, h);
    const m = item.meta || {};
    const dest = m.toCity || (/\bto ([A-Z][\w' ]+)/.exec(item.title) || [])[1] || '';
    const lines = wrap(item.title, 18, 2);
    const stars = sky.n === 'night' ? [[62, 60], [120, 48], [140, 92], [80, 110], [104, 76], [150, 130]].map(([x, y], i) => `<circle class="twinkle" style="animation-delay:${i * .7}s" cx="${x}" cy="${y}" r="1.4" fill="#fff"/>`).join('') : '';
    const sunY = sky.n === 'night' ? 70 : 128;
    return svg('window', 196, 262, '0 0 200 268', `<defs>${shadow(u + 'f')}
      <linearGradient id="${u}s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky.s[0]}"/><stop offset=".6" stop-color="${sky.s[1]}"/><stop offset="1" stop-color="${sky.s[2]}"/></linearGradient>
      <linearGradient id="${u}w" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FBF8F1"/><stop offset="1" stop-color="#DCD4C4"/></linearGradient>
      <radialGradient id="${u}g"><stop offset="0" stop-color="${sky.sun}" stop-opacity=".95"/><stop offset="1" stop-color="${sky.sun}" stop-opacity="0"/></radialGradient>
      <clipPath id="${u}c"><rect x="38" y="30" width="124" height="168" rx="58"/></clipPath></defs>
      <g filter="url(#${u}f)"><rect x="4" y="4" width="192" height="258" rx="40" fill="url(#${u}w)"/></g>
      <rect x="26" y="18" width="148" height="192" rx="70" fill="#CFC6B4"/>
      <rect x="32" y="24" width="136" height="180" rx="64" fill="#B9AF9B"/>
      <g clip-path="url(#${u}c)">
        <rect x="38" y="30" width="124" height="168" fill="url(#${u}s)"/>${stars}
        <circle class="glow" cx="128" cy="${sunY}" r="46" fill="url(#${u}g)"/>
        <circle cx="128" cy="${sunY}" r="${sky.n === 'night' ? 9 : 11}" fill="${sky.sun}"/>
        <g class="drift"><g fill="#fff" opacity=".9">
          <ellipse cx="60" cy="170" rx="42" ry="10"/><ellipse cx="150" cy="182" rx="50" ry="12"/><ellipse cx="250" cy="168" rx="44" ry="10"/><ellipse cx="330" cy="180" rx="48" ry="11"/>
          <ellipse cx="96" cy="196" rx="70" ry="14"/><ellipse cx="290" cy="196" rx="70" ry="14"/></g>
          <g fill="#fff" opacity=".55"><ellipse cx="110" cy="146" rx="28" ry="5"/><ellipse cx="300" cy="140" rx="30" ry="5"/></g></g>
        <path d="M38 198 L120 160 L162 156 L162 172 L70 198Z" fill="#E7E2D8" opacity=".95"/><path d="M120 160 L162 156 L162 160 L124 163Z" fill="#9C968A"/>
        <rect x="38" y="30" width="124" height="22" fill="#EFE9DD" opacity=".96"/><rect x="88" y="46" width="24" height="5" rx="2.5" fill="#B9AF9B"/>
      </g>
      <path d="M58 52 Q 50 110 64 160" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="5" stroke-linecap="round"/>
      <rect x="30" y="222" width="140" height="${lines.length > 1 ? 36 : 26}" fill="#1A1A1A"/>
      ${text(lines, { x: 100, y: 239, size: fit(lines, 128, 13, 0.62), family: MONO, weight: 700, fill: '#F7F4EE', ls: 0.5, lh: 1.2 })}
      ${dest && lines.length < 2 ? `<text x="100" y="262" text-anchor="middle" font-family="${SANS}" font-size="8" letter-spacing="2.5" fill="#57514A">${esc(dest.toUpperCase())}</text>` : ''}`);
  },

  // A brass porthole: glaciers for the north, a low sun for warm water.
  porthole(item, u, h) {
    const t = item.title.toLowerCase();
    const icy = /(alaska|antarctic|arctic|fjord|norway|iceland|greenland|glacier)/.test(t);
    const sky = icy ? ['#9FC3DD', '#E3EEF5'] : pick([['#F08A5D', '#FFD9A0'], ['#4F86C6', '#CFE6F5'], ['#2A2F5E', '#E07A6A']], h);
    const sea = icy ? ['#3F6E8C', '#183A52'] : ['#2B5F86', '#0F2C44'];
    const lines = wrap(item.title, 16, 2);
    const bolts = Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * Math.PI * 2; return `<circle cx="${(105 + Math.cos(a) * 82).toFixed(1)}" cy="${(100 + Math.sin(a) * 82).toFixed(1)}" r="4.2" fill="#7A5A1E"/><circle cx="${(104 + Math.cos(a) * 82).toFixed(1)}" cy="${(99 + Math.sin(a) * 82).toFixed(1)}" r="1.6" fill="#F6E7B8"/>`; }).join('');
    const scene = icy
      ? `<path d="M30 132 L58 92 L70 104 L92 70 L112 98 L126 84 L150 116 L176 132Z" fill="#F5FAFD"/><path d="M92 70 L100 132 L58 132 L70 104Z" fill="#CFE2EE"/><path d="M126 84 L134 132 L112 132Z" fill="#DCEAF3"/>
         <g class="berg"><path d="M136 140 L146 128 L160 134 L166 142Z" fill="#F5FAFD"/></g>`
      : `<circle cx="105" cy="128" r="18" fill="#FFE2A8"/><circle cx="105" cy="128" r="30" fill="#FFE2A8" opacity=".25"/>`;
    return svg('porthole', 206, 240, '0 0 210 244', `<defs>${shadow(u + 'f')}${brass(u + 'b')}
      <linearGradient id="${u}k" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky[0]}"/><stop offset="1" stop-color="${sky[1]}"/></linearGradient>
      <linearGradient id="${u}s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sea[0]}"/><stop offset="1" stop-color="${sea[1]}"/></linearGradient>
      <clipPath id="${u}c"><circle cx="105" cy="100" r="66"/></clipPath></defs>
      <g filter="url(#${u}f)"><circle cx="105" cy="100" r="96" fill="url(#${u}b)"/></g>
      <circle cx="105" cy="100" r="90" fill="none" stroke="#6E5019" stroke-width="2" opacity=".5"/>
      <circle cx="105" cy="100" r="72" fill="#5E4414"/>${bolts}
      <g clip-path="url(#${u}c)"><rect x="30" y="30" width="150" height="140" fill="url(#${u}k)"/>${scene}
        <g class="sea"><rect x="20" y="132" width="180" height="60" fill="url(#${u}s)"/>
          <path d="M20 140 q12 -5 24 0 t24 0 t24 0 t24 0 t24 0 t24 0 t24 0" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="2"/>
          <path d="M8 152 q12 -5 24 0 t24 0 t24 0 t24 0 t24 0 t24 0 t24 0 t24 0" fill="none" stroke="#fff" stroke-opacity=".2" stroke-width="2"/></g>
        <path d="M60 44 A66 66 0 0 1 150 52" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="7" stroke-linecap="round"/></g>
      <circle cx="105" cy="100" r="66" fill="none" stroke="#3E2C0B" stroke-width="3"/>
      <rect x="40" y="200" width="130" height="${lines.length > 1 ? 40 : 30}" rx="3" fill="url(#${u}b)"/><rect x="44" y="204" width="122" height="${lines.length > 1 ? 32 : 22}" rx="2" fill="none" stroke="#6E5019" stroke-width="1"/>
      ${text(lines, { x: 105, y: lines.length > 1 ? 217 : 220, size: fit(lines, 112, lines.length > 1 ? 14 : 15), fill: '#3E2C0B', lh: 1.1 })}`);
  },

  // A teak and brass ship's wheel.
  helm(item, u) {
    const lines = wrap(item.title, 18, 2);
    const spokes = Array.from({ length: 8 }, (_, i) => `<g transform="rotate(${i * 45} 100 96)"><rect x="96" y="8" width="8" height="30" rx="4" fill="#6B3E1E"/><rect x="97.5" y="34" width="5" height="48" fill="#8A5428"/></g>`).join('');
    return svg('helm', 200, 240, '0 0 200 244', `<defs>${shadow(u + 'f')}${brass(u + 'b')}
      <radialGradient id="${u}t"><stop offset=".7" stop-color="#9A5F2E"/><stop offset="1" stop-color="#5C3418"/></radialGradient></defs>
      <g class="rock" filter="url(#${u}f)">${spokes}
        <circle cx="100" cy="96" r="58" fill="none" stroke="url(#${u}t)" stroke-width="13"/>
        <circle cx="100" cy="96" r="58" fill="none" stroke="#C9A24A" stroke-width="2" stroke-dasharray="3 9"/>
        <circle cx="100" cy="96" r="20" fill="url(#${u}b)"/><circle cx="100" cy="96" r="9" fill="#5E4414"/><circle cx="98" cy="94" r="3" fill="#F6E7B8"/></g>
      <rect x="30" y="196" width="140" height="${lines.length > 1 ? 40 : 30}" fill="#0F2C44"/><rect x="34" y="200" width="132" height="${lines.length > 1 ? 32 : 22}" fill="none" stroke="#C9A24A" stroke-width="1"/>
      ${text(lines, { x: 100, y: 216, size: fit(lines, 120, 15), fill: '#E9D9A8', italic: true, weight: 700 })}`);
  },

  // A round first-class luggage label on its string.
  label(item, u, h) {
    const c = pick([['#13284A', '#E9D9A8', '#B33A2E'], ['#5A1A22', '#F1E3C2', '#C9A24A'], ['#163323', '#F3E6C4', '#C9A24A']], h);
    const lines = wrap(item.title, 13, 3);
    const size = fit(lines, 104, 19);
    const rays = Array.from({ length: 16 }, (_, i) => `<path d="M100 120 L${(100 + Math.cos(i * Math.PI / 8) * 70).toFixed(1)} ${(120 + Math.sin(i * Math.PI / 8) * 70).toFixed(1)}" stroke="${c[1]}" stroke-opacity=".12" stroke-width="7"/>`).join('');
    return svg('label', 196, 222, '0 0 200 226', `<defs>${shadow(u + 'f')}<path id="${u}a" d="M40 120 A60 60 0 0 1 160 120"/><path id="${u}z" d="M30 120 A70 70 0 0 0 170 120"/></defs>
      <path d="M100 6 C 92 20, 108 30, 100 46" fill="none" stroke="#8A7A5A" stroke-width="2"/>
      <g class="swing"><g filter="url(#${u}f)"><circle cx="100" cy="120" r="80" fill="${c[0]}"/></g>
        <circle cx="100" cy="120" r="72" fill="none" stroke="${c[1]}" stroke-width="1.5"/>${rays}
        <circle cx="100" cy="120" r="54" fill="none" stroke="${c[1]}" stroke-width="1"/>
        <text font-family="${SANS}" font-size="9" font-weight="700" letter-spacing="3" fill="${c[1]}"><textPath href="#${u}a" startOffset="50%" text-anchor="middle">FIRST CLASS</textPath></text>
        <text font-family="${SANS}" font-size="9" font-weight="700" letter-spacing="6" fill="${c[2]}"><textPath href="#${u}z" startOffset="50%" text-anchor="middle">★ ★ ★</textPath></text>
        <circle cx="100" cy="46" r="6" fill="#F7F4EE" stroke="${c[1]}" stroke-width="2"/>
        ${text(lines, { x: 100, y: Math.round(124 - ((lines.length - 1) * size * 1.05) / 2 + size * 0.3), size, fill: c[1], lh: 1.05 })}</g>`);
  },

  // A taped-in instant photo of the lights dancing.
  aurora(item, u, h) {
    const lines = wrap(item.title, 20, 2);
    const hue = pick([['#5BF2A6', '#2BB673', '#9B6BFF'], ['#73FFC9', '#33D29A', '#FF7BC5']], h);
    return svg('aurora', 186, 226, '0 0 190 232', `<defs>${shadow(u + 'f')}
      <linearGradient id="${u}n" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#050A1E"/><stop offset="1" stop-color="#14254A"/></linearGradient>
      <linearGradient id="${u}a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${hue[2]}" stop-opacity="0"/><stop offset=".45" stop-color="${hue[0]}" stop-opacity=".85"/><stop offset="1" stop-color="${hue[1]}" stop-opacity="0"/></linearGradient>
      <filter id="${u}b"><feGaussianBlur stdDeviation="4"/></filter><clipPath id="${u}c"><rect x="16" y="16" width="158" height="150"/></clipPath></defs>
      <g filter="url(#${u}f)"><rect x="5" y="5" width="180" height="222" fill="#FBFAF6"/></g>
      <g clip-path="url(#${u}c)"><rect x="16" y="16" width="158" height="150" fill="url(#${u}n)"/>
        ${[[30, 30], [60, 22], [150, 34], [120, 26], [92, 40], [164, 60], [40, 70]].map(([x, y], i) => `<circle class="twinkle" style="animation-delay:${i * .5}s" cx="${x}" cy="${y}" r="1.2" fill="#fff"/>`).join('')}
        <g filter="url(#${u}b)"><path class="curtain" d="M0 120 C 40 40, 70 110, 100 60 S 160 30, 200 70 L200 130 C 160 90, 130 140, 100 110 S 40 150, 0 150Z" fill="url(#${u}a)"/>
          <path class="curtain c2" d="M0 90 C 50 30, 90 90, 130 40 S 180 50, 200 30 L200 80 C 170 70, 140 120, 110 90 S 50 110, 0 120Z" fill="url(#${u}a)" opacity=".7"/></g>
        <path d="M16 166 L16 140 L44 128 L70 142 L100 124 L132 140 L174 126 L174 166Z" fill="#0A1222"/>
        <rect x="120" y="134" width="22" height="14" fill="#FFCF7A" opacity=".9"/><path d="M116 136 L131 124 L146 136Z" fill="#0A1222"/></g>
      <rect x="60" y="-2" width="70" height="20" fill="#EFE6CF" opacity=".75" transform="rotate(-4 95 8)"/>
      ${text(lines, { x: 95, y: 192, size: fit(lines, 160, 17, 0.5), italic: true, weight: 600, fill: '#2A2622', lh: 1.15 })}`);
  },

  // A stitched trail patch, snow falling across the peaks.
  summit(item, u, h) {
    const lines = wrap(item.title, 16, 2);
    const c = pick([['#C9483A', '#F3E6C4'], ['#1F4D6B', '#F3E6C4'], ['#2F5A3A', '#F3E6C4']], h);
    const snow = Array.from({ length: 14 }, (_, i) => `<circle cx="${30 + ((i * 37) % 140)}" cy="${20 + ((i * 53) % 120)}" r="${(1.2 + (i % 3) * .6).toFixed(1)}" fill="#fff"/>`).join('');
    const top = lines.length > 1 ? 136 : 142, bot = lines.length > 1 ? 184 : 170, mid = (top + bot) / 2;
    return svg('summit', 200, 210, '0 0 200 212', `<defs>${shadow(u + 'f')}
      <linearGradient id="${u}k" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8FB8D8"/><stop offset="1" stop-color="#E7F0F6"/></linearGradient><clipPath id="${u}c"><circle cx="100" cy="100" r="80"/></clipPath></defs>
      <g filter="url(#${u}f)"><circle cx="100" cy="100" r="94" fill="${c[0]}"/></g>
      <circle cx="100" cy="100" r="88" fill="none" stroke="${c[1]}" stroke-width="2" stroke-dasharray="5 4"/>
      <g clip-path="url(#${u}c)"><rect x="10" y="10" width="180" height="180" fill="url(#${u}k)"/>
        <path d="M10 150 L62 70 L84 100 L112 48 L150 104 L168 86 L200 130 L200 200 L10 200Z" fill="#3B4F63"/>
        <path d="M112 48 L126 70 L118 66 L110 78 L102 66 L96 72Z" fill="#fff"/><path d="M62 70 L72 86 L64 82 L58 90 L54 82Z" fill="#fff"/><path d="M168 86 L176 98 L168 96 L162 100Z" fill="#fff"/>
        <path d="M10 160 L70 120 L120 150 L200 116 L200 200 L10 200Z" fill="#26384A"/>
        <g class="snow">${snow}</g><g class="snow s2">${snow}</g></g>
      <path d="M4 ${top} L196 ${top} L186 ${mid} L196 ${bot} L4 ${bot} L14 ${mid}Z" fill="${c[1]}" stroke="${c[0]}" stroke-width="2"/>
      ${text(lines, { x: 100, y: lines.length > 1 ? 156 : 161, size: fit(lines, 156, 15, 0.66), fill: c[0], upper: true, family: SANS, weight: 800, ls: 1, lh: 1.2 })}`);
  },

  // A brass field compass, needle still settling.
  compass(item, u) {
    const lines = wrap(item.title, 18, 2);
    const marks = Array.from({ length: 36 }, (_, i) => `<path d="M100 30 L100 ${i % 9 === 0 ? 40 : 35}" stroke="#3E2C0B" stroke-width="${i % 9 === 0 ? 2 : 1}" transform="rotate(${i * 10} 100 100)"/>`).join('');
    return svg('compass', 200, 236, '0 0 200 240', `<defs>${shadow(u + 'f')}${brass(u + 'b')}
      <radialGradient id="${u}d"><stop offset="0" stop-color="#FBF4E2"/><stop offset="1" stop-color="#E4D6B4"/></radialGradient></defs>
      <rect x="88" y="0" width="24" height="16" rx="6" fill="url(#${u}b)"/><circle cx="100" cy="8" r="5" fill="#5E4414"/>
      <g filter="url(#${u}f)"><circle cx="100" cy="100" r="86" fill="url(#${u}b)"/></g>
      <circle cx="100" cy="100" r="74" fill="url(#${u}d)" stroke="#5E4414" stroke-width="3"/>${marks}
      ${[['N', 100, 58], ['E', 148, 105], ['S', 100, 152], ['W', 52, 105]].map(([l, x, y]) => `<text x="${x}" y="${y}" text-anchor="middle" font-family="${SERIF}" font-size="14" font-weight="900" fill="${l === 'N' ? '#B71F18' : '#3E2C0B'}">${l}</text>`).join('')}
      <g class="needle"><path d="M100 60 L108 100 L92 100Z" fill="#B71F18"/><path d="M100 140 L108 100 L92 100Z" fill="#1A1A1A"/></g>
      <circle cx="100" cy="100" r="6" fill="url(#${u}b)" stroke="#5E4414"/>
      <path d="M50 60 A70 70 0 0 1 140 44" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="5" stroke-linecap="round"/>
      ${text(lines, { x: 100, y: lines.length > 1 ? 210 : 218, size: fit(lines, 184, 17), fill: '#1A1A1A', lh: 1.1 })}`);
  },

  // An all-access credential on a lanyard.
  lanyard(item, u, h, who) {
    const c = pick(['#D7261E', '#13284A', '#0B6B4F', '#1A1A1A', '#6B2A8C'], h);
    const lines = wrap(item.title, 13, 3);
    const size = fit(lines, 124, 22);
    return svg('lanyard', 170, 268, '0 0 170 272', `<defs>${shadow(u + 'f')}
      <linearGradient id="${u}h" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#E7F7FF"/><stop offset=".3" stop-color="#F9D7FF"/><stop offset=".6" stop-color="#D7FFE9"/><stop offset="1" stop-color="#FFF3C7"/></linearGradient></defs>
      <path d="M44 0 L78 70 M126 0 L92 70" stroke="${c}" stroke-width="12"/><path d="M44 0 L78 70 M126 0 L92 70" stroke="#fff" stroke-opacity=".35" stroke-width="2" stroke-dasharray="4 5"/>
      <g class="swing">
        <rect x="74" y="64" width="22" height="20" rx="4" fill="#9A9A9A"/><rect x="79" y="70" width="12" height="10" rx="2" fill="#5A5A5A"/>
        <g filter="url(#${u}f)"><rect x="12" y="82" width="146" height="186" rx="8" fill="#FFFDF7"/></g>
        <rect x="70" y="90" width="30" height="7" rx="3.5" fill="#E2DCCF"/>
        <rect x="12" y="104" width="146" height="34" fill="${c}"/>
        <text x="85" y="127" text-anchor="middle" font-family="${SANS}" font-size="15" font-weight="800" letter-spacing="4" fill="#fff">ALL ACCESS</text>
        ${text(lines, { x: 85, y: 168, size, lh: 1.05 })}
        <text x="24" y="252" font-family="${MONO}" font-size="10" font-weight="700" fill="#1A1A1A">${esc((who || 'GUEST').slice(0, 14))}</text>
        <rect class="holo" x="120" y="234" width="26" height="22" rx="3" fill="url(#${u}h)"/></g>`);
  },

  // A coupe of champagne, bubbles rising, beside its place card.
  glass(item, u) {
    const lines = wrap(item.title, 14, 3);
    const size = fit(lines, 96, 17, 0.5);
    const bubbles = Array.from({ length: 9 }, (_, i) => `<circle class="bub" style="animation-delay:${(i * .43).toFixed(2)}s" cx="${56 + (i * 13) % 30}" cy="116" r="${(1.4 + (i % 3) * .7).toFixed(1)}" fill="#FFF8DC"/>`).join('');
    return svg('glass', 232, 220, '0 0 236 224', `<defs>${shadow(u + 'f')}
      <linearGradient id="${u}c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F9E39A"/><stop offset="1" stop-color="#D9A93E"/></linearGradient>
      <linearGradient id="${u}g" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".5" stop-color="#fff" stop-opacity=".08"/><stop offset="1" stop-color="#fff" stop-opacity=".4"/></linearGradient>
      <clipPath id="${u}k"><path d="M50 30 L92 30 L88 112 Q71 132 54 112Z"/></clipPath></defs>
      <g filter="url(#${u}f)"><path d="M114 112 L222 98 L230 194 L122 208Z" fill="#FFFDF7"/></g>
      <g transform="rotate(-7.5 172 152)">${text(lines, { x: 172, y: Math.round(156 - ((lines.length - 1) * size * 1.1) / 2 + size * .3), size, italic: true, weight: 700, lh: 1.1 })}</g>
      <g filter="url(#${u}f)"><g clip-path="url(#${u}k)"><rect x="40" y="46" width="70" height="90" fill="url(#${u}c)"/>${bubbles}</g>
        <path d="M50 30 L92 30 L88 112 Q71 132 54 112Z" fill="url(#${u}g)" stroke="#fff" stroke-opacity=".9" stroke-width="1.5"/>
        <rect x="69" y="120" width="4" height="70" fill="#F2EEE6"/><ellipse cx="71" cy="194" rx="26" ry="6" fill="#F2EEE6" stroke="#DCD4C4"/>
        <path d="M56 36 L58 106" stroke="#fff" stroke-opacity=".7" stroke-width="3" stroke-linecap="round"/></g>`);
  },

  // A twin-bell alarm clock, finally off duty.
  alarm(item, u) {
    const lines = wrap(item.title, 16, 2);
    return svg('alarm', 210, 236, '0 0 214 240', `<defs>${shadow(u + 'f')}${brass(u + 'b')}
      <radialGradient id="${u}r" cx=".35" cy=".3"><stop offset="0" stop-color="#F0534A"/><stop offset="1" stop-color="#9E1A14"/></radialGradient></defs>
      <g filter="url(#${u}f)">
        <path d="M44 52 A30 30 0 0 1 92 22 Z" fill="url(#${u}b)"/><path d="M122 22 A30 30 0 0 1 170 52 Z" fill="url(#${u}b)"/>
        <rect x="101" y="20" width="12" height="12" rx="3" fill="#7A5A1E"/>
        <path d="M70 160 L58 182 M144 160 L156 182" stroke="#5E4414" stroke-width="6" stroke-linecap="round"/>
        <circle cx="107" cy="100" r="70" fill="url(#${u}r)"/></g>
      <circle cx="107" cy="100" r="56" fill="#FFFDF7"/>
      ${Array.from({ length: 12 }, (_, i) => `<path d="M107 48 L107 ${i % 3 ? 53 : 57}" stroke="#1A1A1A" stroke-width="${i % 3 ? 1.5 : 3}" transform="rotate(${i * 30} 107 100)"/>`).join('')}
      <path d="M107 100 L107 70" stroke="#1A1A1A" stroke-width="4" stroke-linecap="round" transform="rotate(300 107 100)"/>
      <path d="M107 100 L107 60" stroke="#1A1A1A" stroke-width="3" stroke-linecap="round"/>
      <circle cx="107" cy="100" r="4" fill="#D7261E"/>
      <g class="zz" font-family="${SERIF}" font-style="italic" font-weight="900" fill="#1A1A1A"><text x="170" y="62" font-size="20">z</text><text x="184" y="44" font-size="14">z</text><text x="194" y="30" font-size="10">z</text></g>
      <rect x="22" y="192" width="170" height="${lines.length > 1 ? 44 : 32}" fill="#1A1A1A"/>
      ${text(lines, { x: 107, y: 213, size: fit(lines, 156, 17), fill: '#F7F4EE', italic: true, weight: 700, lh: 1.1 })}`);
  },

  // A tailor's hanger with a silk square and its maker's tag.
  hanger(item, u, h) {
    const lines = wrap(item.title, 10, 4);
    const silk = pick(['#D7261E', '#13284A', '#C9A24A', '#0B6B4F'], h);
    return svg('hanger', 230, 232, '0 0 234 236', `<defs>${shadow(u + 'f')}
      <linearGradient id="${u}w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#B07A44"/><stop offset="1" stop-color="#7A4D24"/></linearGradient></defs>
      <path d="M117 70 L117 32 A12 12 0 1 1 129 20" fill="none" stroke="#A9A9A9" stroke-width="4" stroke-linecap="round"/>
      <g class="swing"><g filter="url(#${u}f)"><path d="M14 98 Q117 38 220 98 L214 106 Q117 54 20 106Z" fill="url(#${u}w)"/>
        <rect x="20" y="102" width="194" height="7" rx="3.5" fill="#7A4D24"/>
        <path d="M62 108 L92 108 L104 196 L78 182 L56 200Z" fill="${silk}"/><path d="M62 108 L92 108 L80 164Z" fill="#000" opacity=".15"/></g>
        <path d="M152 108 L156 128" stroke="#8A7A5A" stroke-width="1.5"/>
        <g transform="rotate(6 160 172)" filter="url(#${u}f)"><rect x="122" y="128" width="72" height="92" fill="#1A1A1A"/></g>
        <g transform="rotate(6 160 172)"><circle cx="158" cy="138" r="4" fill="#F7F4EE"/><rect x="132" y="148" width="52" height="1" fill="#C9A24A"/>
          ${text(lines, { x: 158, y: 168, size: fit(lines, 58, 13, 0.5), fill: '#E9D9A8', weight: 700, italic: true, lh: 1.15 })}</g></g>`);
  },

  // A metal member's card that catches the light.
  club(item, u, h, who) {
    const metal = pick([['#2A2A2A', '#0B0B0B', '#E9D9A8'], ['#E9D9A8', '#B48C3C', '#2A1F0A'], ['#E8E8EA', '#9EA1A8', '#1A1A1A']], h);
    const lines = wrap(item.title, 18, 2);
    return svg('club', 290, 186, '0 0 294 190', `<defs>${shadow(u + 'f')}
      <linearGradient id="${u}m" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${metal[0]}"/><stop offset=".6" stop-color="${metal[1]}"/><stop offset="1" stop-color="${metal[0]}"/></linearGradient>
      <linearGradient id="${u}s" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".35"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
      <clipPath id="${u}c"><rect x="6" y="6" width="282" height="176" rx="14"/></clipPath></defs>
      <g filter="url(#${u}f)"><rect x="6" y="6" width="282" height="176" rx="14" fill="url(#${u}m)"/></g>
      <g clip-path="url(#${u}c)"><g class="sheen"><rect x="-120" y="-40" width="80" height="280" fill="url(#${u}s)" transform="rotate(20)"/></g></g>
      ${text(lines, { x: 28, y: 48, size: fit(lines, 190, 22), anchor: 'start', fill: metal[2], lh: 1.1 })}
      <rect x="232" y="30" width="38" height="28" rx="5" fill="#D9C27A"/><path d="M232 44h38M251 30v28M240 30v28M262 30v28" stroke="#A98A3E" stroke-width="1"/>
      <text x="28" y="146" font-family="${MONO}" font-size="15" letter-spacing="2" fill="${metal[2]}">${esc((who || 'MEMBER').slice(0, 18))}</text>
      <text x="28" y="166" font-family="${SANS}" font-size="9" letter-spacing="2.5" fill="${metal[2]}" opacity=".7">MEMBER SINCE ${new Date().getFullYear()}</text>`);
  },

  // A car key fob on its ring.
  carkey(item, u, h) {
    const body = pick(['#151515', '#A3171A', '#1E3D2C', '#9EA1A8', '#13284A'], h);
    const lines = wrap(item.title, 20, 2);
    return svg('carkey', 236, 200, '0 0 240 204', `<defs>${shadow(u + 'f')}${brass(u + 'b')}
      <linearGradient id="${u}k" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".28"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>
      <g class="swing">
        <circle cx="50" cy="40" r="26" fill="none" stroke="#B9B9B9" stroke-width="5"/><circle cx="50" cy="40" r="26" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="1"/>
        <path d="M66 60 L86 80" stroke="#8A8A8A" stroke-width="6" stroke-linecap="round"/>
        <g transform="rotate(28 150 96)"><g filter="url(#${u}f)"><rect x="82" y="64" width="140" height="64" rx="32" fill="${body}"/></g>
          <rect x="82" y="64" width="140" height="64" rx="32" fill="url(#${u}k)"/>
          <path d="M120 80 L142 80 L142 98 Q131 110 120 98Z" fill="url(#${u}b)"/><path d="M126 86 L136 86 L136 96 L131 101 L126 96Z" fill="#5E4414"/>
          <circle cx="170" cy="86" r="8" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="2"/><circle cx="170" cy="108" r="8" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="2"/>
          <circle class="led" cx="200" cy="96" r="3.5" fill="#FF4A3D"/></g></g>
      ${text(lines, { x: 120, y: lines.length > 1 ? 176 : 186, size: fit(lines, 210, 18), lh: 1.1 })}`);
  },

  // A heavy brass hotel key on a tasseled fob.
  hotelkey(item, u, h) {
    const m = item.meta || {};
    const lines = wrap(item.title, 12, 2);
    const tassel = pick(['#B71F18', '#13284A', '#0B6B4F'], h);
    const room = esc(String(m.room || (100 + (h % 1800))).slice(0, 5));
    return svg('hotelkey', 196, 260, '0 0 200 264', `<defs>${shadow(u + 'f')}${brass(u + 'b')}</defs>
      <g class="swing"><g filter="url(#${u}f)">
        <circle cx="100" cy="22" r="14" fill="none" stroke="url(#${u}b)" stroke-width="7"/>
        <rect x="95" y="34" width="10" height="70" fill="url(#${u}b)"/><path d="M105 76 h14 v8 h-8 v6 h10 v8 h-16Z" fill="url(#${u}b)"/>
        <path d="M100 102 C 46 108, 36 196, 100 214 C 164 196, 154 108, 100 102Z" fill="url(#${u}b)"/></g>
        <path d="M100 112 C 56 118, 50 190, 100 204 C 150 190, 144 118, 100 112Z" fill="none" stroke="#6E5019" stroke-width="1.5"/>
        <text x="100" y="150" text-anchor="middle" font-family="${SERIF}" font-size="${room.length > 4 ? 22 : 28}" font-weight="900" fill="#3E2C0B">${room}</text>
        ${text(lines, { x: 100, y: 172, size: fit(lines, 80, 13), fill: '#3E2C0B', italic: true, weight: 700, lh: 1.15 })}
        <g class="tassel"><rect x="96" y="212" width="8" height="10" fill="${tassel}"/>
          ${Array.from({ length: 9 }, (_, i) => `<path d="M${92 + i * 2} 222 L${86 + i * 3.5} 256" stroke="${tassel}" stroke-width="2.2"/>`).join('')}
          <rect x="92" y="220" width="16" height="5" fill="#C9A24A"/></g></g>`);
  },

  // An old brass house key on a ring, with a handwritten tag.
  housekey(item, u) {
    const lines = wrap(item.title, 12, 3);
    return svg('housekey', 236, 214, '0 0 240 218', `<defs>${shadow(u + 'f')}${brass(u + 'b')}</defs>
      <g class="swing"><circle cx="60" cy="34" r="22" fill="none" stroke="#B9B9B9" stroke-width="4"/>
        <g filter="url(#${u}f)" transform="rotate(32 92 60)">
          <circle cx="92" cy="60" r="22" fill="none" stroke="url(#${u}b)" stroke-width="10"/><circle cx="92" cy="60" r="7" fill="url(#${u}b)"/>
          <rect x="112" y="55" width="104" height="10" fill="url(#${u}b)"/>
          <path d="M190 65 v18 h8 v-10 h6 v14 h8 v-22Z" fill="url(#${u}b)"/></g>
        <path d="M52 54 C 40 80, 60 96, 48 116" fill="none" stroke="#8A7A5A" stroke-width="1.5"/>
        <g transform="rotate(-8 64 166)"><g filter="url(#${u}f)"><path d="M14 118 L40 104 L118 104 L118 210 L14 210Z" fill="#E8D7AE"/></g><circle cx="34" cy="118" r="5" fill="#FFFDF7" stroke="#B59A5C"/>
          ${text(lines, { x: 68, y: 146, size: fit(lines, 88, 16, 0.5), italic: true, weight: 600, fill: '#2A2622', lh: 1.15 })}</g></g>`);
  },

  // A passport that collects a fresh stamp.
  passport(item, u, h) {
    const lines = wrap(item.title, 12, 3);
    const stamp = esc(((item.meta || {}).stamp || pick(['NRT', 'CDG', 'LHR', 'FCO', 'CPT', 'SYD'], h)).slice(0, 3));
    return svg('passport', 196, 240, '0 0 200 244', `<defs>${shadow(u + 'f')}</defs>
      <g filter="url(#${u}f)"><path d="M24 10 L170 10 Q180 10 180 20 L180 220 Q180 230 170 230 L24 230Z" fill="#14234A"/></g>
      <rect x="24" y="10" width="8" height="220" fill="#0C1633"/>
      <text x="104" y="46" text-anchor="middle" font-family="${SANS}" font-size="12" letter-spacing="5" fill="#C9A24A">PASSPORT</text>
      <circle cx="104" cy="92" r="28" fill="none" stroke="#C9A24A" stroke-width="2"/><path d="M76 92h56M104 64c-13 17-13 39 0 56M104 64c13 17 13 39 0 56M80 78h48M80 106h48" fill="none" stroke="#C9A24A" stroke-width="1.5"/>
      ${text(lines, { x: 104, y: 150, size: fit(lines, 120, 15), fill: '#E9D9A8', weight: 700, italic: true, lh: 1.15 })}
      <g transform="translate(156 204)"><g class="stamp"><g transform="rotate(-14)"><circle r="30" fill="#F7F4EE" fill-opacity=".92" stroke="#D7261E" stroke-width="3"/><circle r="24" fill="none" stroke="#D7261E" stroke-width="1"/>
        <text y="4" text-anchor="middle" font-family="${MONO}" font-size="15" font-weight="700" fill="#D7261E">${stamp}</text><text y="15" text-anchor="middle" font-family="${MONO}" font-size="6" fill="#D7261E">ARRIVED</text></g></g></g>`);
  },

  // A record spinning out of its sleeve.
  vinyl(item, u, h) {
    const lines = wrap(item.title, 18, 2);
    const lab = pick(['#D7261E', '#C9A24A', '#2F6FEB', '#0B6B4F'], h);
    return svg('vinyl', 236, 220, '0 0 240 224', `<defs>${shadow(u + 'f')}</defs>
      <g filter="url(#${u}f)"><rect x="6" y="14" width="150" height="150" fill="#F3E6C4"/></g>
      <rect x="16" y="24" width="130" height="130" fill="none" stroke="#1A1A1A" stroke-width="1"/>
      <text x="26" y="146" font-family="${SERIF}" font-size="44" font-weight="900" fill="#1A1A1A" opacity=".12">LP</text>
      <g class="spin"><g filter="url(#${u}f)"><circle cx="150" cy="90" r="76" fill="#111"/></g>
        ${[68, 60, 52, 44, 36].map((r) => `<circle cx="150" cy="90" r="${r}" fill="none" stroke="#2A2A2A" stroke-width="1"/>`).join('')}
        <path d="M104 42 A66 66 0 0 1 196 42" fill="none" stroke="#fff" stroke-opacity=".14" stroke-width="10"/>
        <circle cx="150" cy="90" r="26" fill="${lab}"/><path d="M134 84 h32 M134 96 h32" stroke="#fff" stroke-opacity=".5"/><circle cx="150" cy="90" r="3" fill="#F7F4EE"/></g>
      ${text(lines, { x: 118, y: lines.length > 1 ? 194 : 202, size: fit(lines, 220, 18), lh: 1.1 })}`);
  },

  // A fountain pen resting across a card that already says it.
  pen(item, u) {
    const lines = wrap(item.title, 18, 3);
    const size = fit(lines, 170, 20, 0.5);
    return svg('pen', 236, 184, '0 0 240 188', `<defs>${shadow(u + 'f')}${brass(u + 'b')}</defs>
      <g filter="url(#${u}f)"><rect x="8" y="20" width="220" height="150" fill="#FFFDF7"/></g>
      <path d="M24 44 h188" stroke="#D7261E" stroke-width="1"/>
      ${text(lines, { x: 118, y: Math.round(92 - ((lines.length - 1) * size * 1.1) / 2), size, italic: true, weight: 600, fill: '#1B2A4A', lh: 1.1 })}
      <path class="ink" d="M50 ${126 + (lines.length - 1) * 6} q 20 -10 40 0 t 40 0 t 40 0" fill="none" stroke="#1B2A4A" stroke-width="2" stroke-linecap="round"/>
      <g filter="url(#${u}f)" transform="rotate(-28 176 150)"><rect x="118" y="144" width="100" height="14" rx="7" fill="#151515"/><rect x="160" y="143" width="8" height="16" fill="url(#${u}b)"/>
        <path d="M118 144 L94 151 L118 158Z" fill="url(#${u}b)"/><path d="M118 151 L98 151" stroke="#5E4414" stroke-width="1"/><rect x="186" y="140" width="26" height="3" rx="1.5" fill="url(#${u}b)"/></g>`);
  },

  // A wrapped box with a bow and a gift tag.
  gift(item, u, h) {
    const box = pick([['#13284A', '#C9A24A'], ['#D7261E', '#F7F4EE'], ['#0B6B4F', '#E9D9A8'], ['#1A1A1A', '#D7261E']], h);
    const lines = wrap(item.title, 10, 4);
    return svg('gift', 224, 216, '0 0 228 220', `<defs>${shadow(u + 'f')}</defs>
      <g filter="url(#${u}f)"><rect x="18" y="86" width="140" height="120" fill="${box[0]}"/><rect x="10" y="66" width="156" height="28" fill="${box[0]}"/></g>
      <rect x="10" y="66" width="156" height="28" fill="#fff" opacity=".08"/><rect x="18" y="94" width="140" height="4" fill="#000" opacity=".15"/>
      <rect x="80" y="66" width="16" height="140" fill="${box[1]}"/>
      <g class="bow"><path d="M88 66 C 60 30, 30 50, 50 66Z M88 66 C 116 30, 146 50, 126 66Z" fill="${box[1]}"/><circle cx="88" cy="64" r="8" fill="${box[1]}" stroke="#000" stroke-opacity=".15"/></g>
      <path d="M96 104 C 120 104, 136 110, 146 122" fill="none" stroke="#8A7A5A" stroke-width="1.5"/>
      <g transform="rotate(10 180 160)"><g filter="url(#${u}f)"><path d="M150 112 L214 112 L214 204 L150 204 L138 158Z" fill="#FFFDF7"/></g>
        <circle cx="150" cy="158" r="3.5" fill="#fff" stroke="#B59A5C"/>${text(lines, { x: 184, y: Math.round(160 - (lines.length - 1) * 7), size: fit(lines, 54, 12, 0.5), italic: true, weight: 700, lh: 1.15 })}</g>`);
  },

  // A postcard home, picture on the front side, words on the back.
  postcard(item, u, h) {
    const t = item.title.toLowerCase();
    const sceneKind = /(lake|como|alps|swiss|switzerland|scotland|mountain|lodge)/.test(t) ? 'lake' : /(paris|rome|london|tokyo|kyoto|new york|city|vienna|prague|madrid)/.test(t) ? 'city' : 'sea';
    const lines = wrap(item.title, 13, 3);
    const scene = {
      sea: `<rect x="14" y="14" width="118" height="132" fill="#F6B26B"/><rect x="14" y="14" width="118" height="60" fill="#F08A5D"/><circle cx="74" cy="92" r="20" fill="#FFE2A8"/><rect x="14" y="96" width="118" height="50" fill="#2B6C8E"/>
        <path d="M14 104 h118 M14 114 h118" stroke="#fff" stroke-opacity=".25"/><path d="M104 146 C 100 120, 104 104, 112 92" stroke="#3A2A1A" stroke-width="4" fill="none"/>
        <path d="M112 92 c -14 -6 -24 0 -28 6 M112 92 c 12 -8 22 -4 26 2 M112 92 c -4 -12 -12 -16 -20 -16 M112 92 c 6 -12 14 -14 22 -12" stroke="#1E4D2B" stroke-width="5" fill="none" stroke-linecap="round"/>`,
      lake: `<rect x="14" y="14" width="118" height="132" fill="#BFDDEF"/><path d="M14 96 L44 56 L64 78 L92 40 L132 96Z" fill="#5C7A8E"/><path d="M92 40 L102 54 L94 52 L86 60 L82 52Z" fill="#fff"/>
        <path d="M14 96 L132 96 L132 146 L14 146Z" fill="#3E7FA6"/><path d="M14 98 L44 120 L64 104 L92 132 L132 98Z" fill="#5C7A8E" opacity=".35"/><path d="M14 92 h40 v6 h-40Z" fill="#E7C98C"/><path d="M22 82 h18 v10 h-18Z M20 82 L31 74 L42 82Z" fill="#C9483A"/>`,
      city: `<rect x="14" y="14" width="118" height="132" fill="#F3D9B1"/><circle cx="102" cy="48" r="14" fill="#F08A5D"/>
        <path d="M14 146 V104 h14 v-14 h12 v24 h10 V80 h8 l4 -24 l4 24 h8 v66Z M88 146 V96 h10 v-10 h12 v10 h10 v50Z" fill="#1A1A1A"/>`
    }[sceneKind];
    return svg('postcard', 260, 178, '0 0 264 182', `<defs>${shadow(u + 'f')}<clipPath id="${u}c"><rect x="14" y="14" width="118" height="132"/></clipPath></defs>
      <g filter="url(#${u}f)"><rect x="4" y="4" width="254" height="152" fill="#FFFDF7"/></g>
      <g clip-path="url(#${u}c)">${scene}</g><rect x="14" y="14" width="118" height="132" fill="none" stroke="#fff" stroke-width="3"/>
      <path d="M142 18 V146" stroke="#DDD6CA"/>
      <g transform="translate(206 18)"><rect width="38" height="44" fill="#fff" stroke="#C9A24A" stroke-width="1" stroke-dasharray="3 2"/><rect x="5" y="5" width="28" height="34" fill="${pick(['#D7261E', '#13284A', '#0B6B4F'], h)}"/><text x="19" y="27" text-anchor="middle" font-family="${SERIF}" font-weight="900" font-size="14" fill="#fff">G</text></g>
      <g transform="translate(192 44)"><g class="postmark"><circle r="17" fill="none" stroke="#1A1A1A" stroke-opacity=".55" stroke-width="1.5"/><path d="M12 -6 q 8 -4 16 0 t 16 0 M12 0 q 8 -4 16 0 t 16 0 M12 6 q 8 -4 16 0 t 16 0" fill="none" stroke="#1A1A1A" stroke-opacity=".45" stroke-width="1.2"/></g></g>
      ${[74, 92, 110, 128, 146].map((y) => `<path d="M152 ${y} H246" stroke="#DDD6CA"/>`).join('')}
      ${text(lines, { x: 154, y: 107 - (lines.length - 1) * 18, size: Math.min(15, fit(lines, 92, 15, 0.5)), anchor: 'start', italic: true, weight: 600, fill: '#1B2A4A', lh: 18 / Math.min(15, fit(lines, 92, 15, 0.5)) })}`);
  },

  // A cream envelope closed with a wax seal.
  envelope(item, u, h) {
    const wax = pick(['#A3171A', '#13284A', '#1E4D2B', '#B48C3C'], h);
    const lines = wrap(item.title, 22, 2);
    const initial = esc((item.title.replace(/^(a|an|the)\s+/i, '').trim()[0] || 'G').toUpperCase());
    return svg('envelope', 250, 176, '0 0 254 180', `<defs>${shadow(u + 'f')}</defs>
      <g filter="url(#${u}f)"><rect x="6" y="8" width="240" height="160" fill="#F4ECDC"/></g>
      <path d="M6 8 L126 88 L246 8" fill="#EADFC8" stroke="#DCCFB2"/>
      <g class="seal"><circle cx="126" cy="88" r="22" fill="${wax}"/><circle cx="126" cy="88" r="16" fill="none" stroke="#000" stroke-opacity=".2" stroke-width="2"/>
        <text x="126" y="96" text-anchor="middle" font-family="${SERIF}" font-size="22" font-weight="900" font-style="italic" fill="#fff" fill-opacity=".85">${initial}</text></g>
      ${text(lines, { x: 126, y: lines.length > 1 ? 134 : 144, size: fit(lines, 210, 17, 0.5), italic: true, weight: 600, fill: '#2A2622', lh: 1.15 })}`);
  },

  // Gold pilot's wings.
  wings(item, u) {
    const lines = wrap(item.title, 22, 2);
    const feathers = (dir) => Array.from({ length: 5 }, (_, i) => `<path d="M${100 + dir * 22} ${62 + i * 4} Q ${100 + dir * (56 + i * 4)} ${56 + i * 5} ${100 + dir * (104 - i * 14)} ${50 + i * 7}" fill="none" stroke="#6E5019" stroke-width="1.2"/>`).join('');
    return svg('wings', 240, 170, '0 0 240 174', `<defs>${shadow(u + 'f')}${brass(u + 'b')}</defs>
      <g transform="translate(20 4)"><g filter="url(#${u}f)">
        <path d="M100 58 C 70 46, 20 40, -10 46 C 20 56, 50 76, 92 84Z" fill="url(#${u}b)"/>
        <path d="M100 58 C 130 46, 180 40, 210 46 C 180 56, 150 76, 108 84Z" fill="url(#${u}b)"/>
        <path d="M100 40 L120 54 L114 84 L100 94 L86 84 L80 54Z" fill="url(#${u}b)" stroke="#6E5019"/></g>${feathers(-1)}${feathers(1)}
        <path d="M100 52 L108 60 L100 82 L92 60Z" fill="#14234A"/></g>
      <rect x="20" y="${lines.length > 1 ? 118 : 124}" width="200" height="${lines.length > 1 ? 44 : 30}" fill="#14234A"/>
      ${text(lines, { x: 120, y: lines.length > 1 ? 136 : 144, size: fit(lines, 184, 15, 0.66), family: SANS, weight: 800, fill: '#E9D9A8', upper: true, ls: 1, lh: 1.2 })}`);
  }
};

function watchFace(item) {
  const d = new Date();
  const h = d.getHours(), m = d.getMinutes(), s = d.getSeconds();
  let ticks = '';
  for (let i = 0; i < 12; i++) ticks += `<span class="tick" style="height:${i % 3 === 0 ? 12 : 6}px;transform:rotate(${i * 30}deg)"></span>`;
  const name = wrap(item.title, 14, 1)[0] || 'Goventi';
  return `<div class="watch"><div class="face">${ticks}
    <span class="brand">${esc(name)}</span>
    <div class="hand" style="transform:rotate(${(h % 12) * 30 + m * 0.5 + s / 120}deg)"><i style="animation:spin 43200s linear infinite"><span style="position:absolute;left:50%;top:40px;width:6px;height:43px;margin-left:-3px;border-radius:3px;background:#F7F4EE"></span></i></div>
    <div class="hand" style="transform:rotate(${m * 6 + s * 0.1}deg)"><i style="animation:spin 3600s linear infinite"><span style="position:absolute;left:50%;top:18px;width:4px;height:65px;margin-left:-2px;border-radius:2px;background:#F7F4EE"></span></i></div>
    <div class="hand" style="transform:rotate(${s * 6}deg)"><i style="animation:spin 60s linear infinite"><span style="position:absolute;left:50%;top:12px;width:2px;height:80px;margin-left:-1px;background:#D7261E"></span></i></div>
    <span class="pin"></span></div></div>`;
}

// Which object an item gets. The object stored by older versions is ignored.
export function kindOf(item) {
  return pickKind(item.title, item.tag);
}

export function objectArt(item, memberName, index = 0) {
  const m = item.meta || {};
  const who = (memberName || '').toUpperCase();
  const kind = kindOf(item);
  const h = hashOf(item.id + '|' + item.title);
  const u = 'o' + index + h.toString(36);
  if (kind === 'watch') return watchFace(item);
  if (kind === 'golf') {
    return `<div class="golf"><div class="swing">
      <svg width="30" height="34" viewBox="0 0 30 34" aria-hidden="true" style="display:block;margin:0 auto -6px"><path d="M15 32V10a8 8 0 1 1 0 0" fill="none" stroke="#3A2A1A" stroke-width="3.2" stroke-linecap="round"/></svg>
      <div class="tag"><span class="hole"></span><div class="k">${esc(m.club || 'Golf')}</div><div class="c">${esc(m.course || item.title)}</div>
      <div class="m">Member</div><div class="n">${esc(who)}</div><div class="t">Tee time ${esc(m.tee || '7:40')}</div></div></div></div>`;
  }
  if (kind === 'ticket') {
    const stub = pick(['#D7261E', '#13284A', '#1A1A1A', '#0B6B4F'], h);
    return `<div class="ticket"><div class="main"><div class="k">${esc(m.kicker || 'Admit one')}</div><div class="big">${esc(wrap(m.big || item.title, 16, 3).join(' '))}</div>
      <div class="adm">${esc(who)}</div></div><div class="stub" style="background:${stub}">GOVENTI</div></div>`;
  }
  return ART[kind](item, u, h, who);
}

export function tableHTML(items, memberName) {
  return items.slice(0, SLOTS.length).map((item, i) => {
    const s = SLOTS[i];
    return `<a class="obj" href="/plan/${esc(item.id)}" data-link aria-label="Open the plan: ${esc(item.title)}" title="${esc(item.title)}"
      style="--r:${s.r}deg;left:${s.left};top:${s.top};animation-delay:${0.6 + i * 0.15}s,${1.6 + i * 0.6}s">${objectArt(item, memberName, i)}</a>`;
  }).join('');
}
