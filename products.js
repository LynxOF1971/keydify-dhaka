// Every product: its default choices, live preview, options, and price.
import { COLORS, PRICES, SHOP } from './config.js?v=20261202-2';
import { toBangla, toEnglish } from './translit.js';

// ── helpers ─────────────────────────────────────────────────
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const tk = (n) => '৳' + Number(n).toLocaleString('en-IN');
const COLOR = Object.fromEntries(COLORS.map((c) => [c.id, c]));
const C = (id) => (COLOR[id] || COLORS[0]).hex;
const N = (id) => (COLOR[id] || COLORS[0]).name;
const shade = (hex, f) => {
  const n = parseInt(hex.slice(1), 16);
  return '#' + [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.max(0, Math.min(255, Math.round(v * f))).toString(16).padStart(2, '0')).join('');
};
const fit = (text, avail, wf, max, min) => Math.round(Math.max(min, Math.min(max, avail / (Math.max([...text].length, 3) * wf))));
const depth = (hex) => `drop-shadow(0 1.5px 0 ${shade(hex, .78)}) drop-shadow(0 1.5px 0 ${shade(hex, .78)}) drop-shadow(0 2px 0 ${shade(hex, .6)}) drop-shadow(0 12px 12px rgba(20,20,20,.25))`;
const soft = (hex) => `drop-shadow(0 3px 0 ${shade(hex, .8)}) drop-shadow(0 14px 16px rgba(20,20,20,.22))`;
const front = (hex) => `drop-shadow(0 1.5px 0 ${shade(hex, .7)})`;
const RING = `<svg class="hw" width="54" height="54" viewBox="0 0 80 80" aria-hidden="true" style="position:relative;z-index:3;flex:none;transform:rotate(-18deg)"><circle cx="40" cy="40" r="30" fill="none" stroke="#A4A8AF" stroke-width="7"/><circle cx="40" cy="40" r="30" fill="none" stroke="#F1F2F4" stroke-width="4"/><circle cx="40" cy="40" r="30" fill="none" stroke="#7D828A" stroke-width="1"/></svg>`;
const HOLE = `<span style="width:12px;height:12px;border-radius:50%;background:#E7E6E0;box-shadow:inset 0 2px 3px rgba(0,0,0,.35)"></span>`;

// The rest of this file is unchanged except for the Doriee section below.
