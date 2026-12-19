// Every product: its default choices, live preview, options, and price.
import { COLORS, PRICES, SHOP } from './config.js?v=20261215-102';
import { toBangla, toEnglish } from './translit.js';

// ── helpers ─────────────────────────────────────────────────
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const tk = (n) => '৳' + Number(n).toLocaleString('en-IN');
// Prices that land on a round hundred drop a little: ৳200 → ৳190. ৳150 stays ৳150.
export const charm = (n) => (PRICES.roundOff && n > 0 && n % 100 === 0 ? n - PRICES.roundOff : n);
const COLOR = Object.fromEntries(COLORS.map((c) => [c.id, c]));
const C = (id) => (COLOR[id] || COLORS[0]).hex;
const N = (id) => (COLOR[id] || COLORS[0]).name;
export { C, N, COLORS };
const shade = (hex, f) => {
  const n = parseInt(hex.slice(1), 16);
  return '#' + [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.max(0, Math.min(255, Math.round(v * f))).toString(16).padStart(2, '0')).join('');
};
const fit = (text, avail, wf, max, min) => Math.round(Math.max(min, Math.min(max, avail / (Math.max([...text].length, 3) * wf))));
const depth = (hex) => `drop-shadow(0 1.5px 0 ${shade(hex, .78)}) drop-shadow(0 1.5px 0 ${shade(hex, .78)}) drop-shadow(0 2px 0 ${shade(hex, .6)}) drop-shadow(0 12px 12px rgba(20,20,20,.25))`;
const soft = (hex) => `drop-shadow(0 3px 0 ${shade(hex, .8)}) drop-shadow(0 14px 16px rgba(20,20,20,.22))`;
const front = (hex) => `drop-shadow(0 1.5px 0 ${shade(hex, .7)})`;
const RING = `<svg class="hw" width="54" height="54" viewBox="0 0 80 80" aria-hidden="true" style="position:relative;z-index:3;flex:none;transform:rotate(-18deg)"><circle cx="40" cy="40" r="30" fill="none" stroke="#A4A8AF" stroke-width="7"/><circle cx="40" cy="40" r="33.5" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="1"/></svg>`;
const HOLE = `<span style="width:12px;height:12px;border-radius:50%;background:#E7E6E0;box-shadow:inset 0 2px 3px rgba(0,0,0,.35)"></span>`;

// Real 3D thickness: stack copies of the flat design behind it, darker toward the back,
// so the piece has sides when it rotates. The front copy is the live, interactive one.
export const extrude = (html, base, n = 9, d = 1.7, back = '') => {
  // Side and back slices are a silhouette of the piece in its base colour, the way the print
  // really looks: letters and icons are only on top. An SVG filter paints every pixel the base colour.
  const hex = (base || '#999999').replace('#', ''), id = `sil-${hex}`;
  const [r, g, b] = [0, 2, 4].map((k) => (parseInt(hex.slice(k, k + 2), 16) / 255).toFixed(3));
  const defs = `<svg width="0" height="0" aria-hidden="true" style="position:absolute"><filter id="${id}" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="0 0 0 0 ${r} 0 0 0 0 ${g} 0 0 0 0 ${b} 0 0 0 1 0"/></filter></svg>`;
  let out = '';
  for (let i = n; i >= 1; i--) {
    const sh = (0.74 + 0.16 * (1 - i / n) + (i % 2 ? 0.05 : 0)).toFixed(2); // alternate shades read as print layer lines
    out += `<div class="lyr side" inert aria-hidden="true" style="transform:translateZ(${(-i * d).toFixed(1)}px);filter:url(#${id}) brightness(${sh})">${html}</div>`;
  }
  // Writing on the back sits just behind the last slice, turned round so it reads the right way from behind.
  const backFace = back ? `<div class="lyr" aria-hidden="true" style="transform:translateZ(${(-(n + .3) * d).toFixed(1)}px) rotateY(180deg);backface-visibility:hidden">${back}</div>` : '';
  return `${defs}<div class="x3d">${backFace}${out}<div class="lyr">${html}</div></div>`;
};

// Which colour dropdown is open (only one at a time). app.js resets it on page change.
// colors: the colour pickers the product's options asked for; app.js draws them inside the live preview.
export const UI = { pick: null, colors: [] };
const CHEV = '<svg class="chev" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
const swatches = (key, cur, title) => { UI.colors.push({ key, cur, title }); return ''; };
const choice = (key, cur, items, cls = 'grid2', title = '') => `
  <div>${title ? `<p class="group-title">${title}</p>` : ''}
    <div class="${cls}">${items.map((it) => `<button type="button" class="opt" aria-pressed="${String(it.v) === String(cur)}" data-set="${key}" data-val="${it.v}"${typeof it.v === 'number' ? ' data-num' : ''}${it.style ? ` style="${it.style}"` : ''}>${it.label}${it.sub ? `<small>${it.sub}</small>` : ''}</button>`).join('')}</div>
  </div>`;
const check = (key, on, title, sub, price) => `
  <label class="check${on ? ' on' : ''}"><input type="checkbox" data-toggle="${key}"${on ? ' checked' : ''}>
    <span class="grow"><b>${title}</b>${sub ? `<span class="small muted">${sub}</span>` : ''}</span>${price ? `<b>${price}</b>` : ''}</label>`;
// Optional writing on the back (every product except Clicky and Doriee; the plate has its own). Off by default.
const BACK_MAX = 20;
const backOpt = (st) => `${check('backOn', st.backOn, 'Write on the back', 'A date, a short message or a phone number', '+' + tk(PRICES.backText))}
  ${st.backOn ? `<label class="stack" style="gap:4px;margin-top:-8px"><span class="small muted">Text on the back · up to ${BACK_MAX} characters</span>
    <input class="input" data-bind="backText" maxlength="${BACK_MAX}" value="${esc(st.backText || '')}" placeholder="e.g. 01XXXXXXXXX" autocomplete="off"></label>` : ''}`;
// Writing on the back. o.ring: room taken by the ring end on the front (it is on the right when seen from behind),
// so the text centres on the keychain body; o.w: the body width the text should fill.
const backFace = (st, ink, o = {}) => {
  const t = st.backOn && (st.backText || '').trim();
  if (!t) return '';
  const size = o.w ? Math.max(12, Math.min(o.max || 30, Math.round(o.w / (Math.max([...t].length, 4) * .62)))) : Math.min(22, Math.round(230 / Math.max(t.length, 6)));
  return `<div style="box-sizing:border-box;width:100%;${o.mid ? 'height:100%;align-items:center;' : ''}padding-right:${o.ring || 0}px;padding-top:${o.top || 0}px;display:flex;justify-content:center"><div style="font-family:${FONTS.fredoka.family};font-weight:700;font-size:${size}px;line-height:1.1;color:${ink};text-align:center;max-width:${o.w ? o.w + 'px' : '90%'};overflow-wrap:anywhere;filter:drop-shadow(0 1px 0 rgba(0,0,0,.18))">${esc(t)}</div></div>`;
};
const MAX_COLORS = PRICES.maxColors || 5; // colours allowed on one keychain
const backLine = (st) => st.backOn ? [['Writing on the back', PRICES.backText]] : [];
const backPrice = (st) => st.backOn ? PRICES.backText : 0;
const backSpec = (st) => st.backOn ? ` · back: "${(st.backText || '').trim()}"` : '';
const backCheck = (st) => st.backOn && !(st.backText || '').trim() ? 'Type the text for the back, or untick it.' : '';
const views = (cur, a = ['flat', 'Front'], b = ['tilt', 'Tilt'], key = 'view') => `
  <div class="seg" role="group" aria-label="Preview view">
    <button type="button" aria-pressed="${cur === a[0]}" data-set="${key}" data-val="${a[0]}">${a[1]}</button>
    <button type="button" aria-pressed="${cur === b[0]}" data-set="${key}" data-val="${b[0]}">${b[1]}</button>
  </div>`;

// Every Latin font falls back to Baloo Da 2, so a name typed in Bangla still looks rounded and bold.
const BN = "'Baloo Da 2'";
const FONTS = {
  // English fonts. Bubbly comes first and is the default everywhere.
  fredoka: { label: 'Bubbly', family: `'Fredoka', ${BN}, sans-serif`, weight: 700, wf: .6 },
  rainbow: { label: 'Rainbow', family: `'LY Rainbow', ${BN}, sans-serif`, weight: 400, wf: .56 },
  bartex: { label: 'Bartex', family: `'LY Bartex', ${BN}, sans-serif`, weight: 400, wf: .52 },
  rapunled: { label: 'Rapunled', family: `'LY Rapunled', ${BN}, cursive`, weight: 400, wf: .56 },
  vampire: { label: 'Vampire', family: `'LY Vampire Wars', ${BN}, sans-serif`, weight: 400, wf: .56 },
  lobster: { label: 'Lobster', family: `'LY Lobster', ${BN}, cursive`, weight: 400, wf: .5 },
  minecrafter: { label: 'Minecraft', family: `'LY Minecrafter', ${BN}, sans-serif`, weight: 400, wf: .78 },
  junigarden: { label: 'Junigarden', family: `'LY Junigarden', ${BN}, cursive`, weight: 400, wf: .64 },
  // Bangla fonts
  baloo: { label: 'বাংলা', family: `${BN}, sans-serif`, weight: 800, wf: .62, bn: true },
  abusayed: { label: 'আবু সাঈদ', family: `'LY Abu Sayed', ${BN}, sans-serif`, weight: 400, wf: .62, bn: true },
};
// Older bags may still name a font that was removed; show those in Bubbly.
const F = (id) => FONTS[id] || FONTS.fredoka;
const EN_FONTS = ['fredoka', 'rainbow', 'bartex', 'rapunled', 'vampire', 'lobster', 'minecrafter', 'junigarden'];
const BN_FONTS = ['baloo', 'abusayed'];
const ALL_FONTS = [...EN_FONTS, ...BN_FONTS];
const fontOpt = (id, label = F(id).label) => ({ v: id, label, style: `font-family:${F(id).family};font-weight:${F(id).weight};font-size:18px` });
const BN_NOTE = `<p class="small muted" style="margin:6px 0 0">বাংলায় নাম লিখুন, the preview shows it right away.</p>`;
const fontChoice = (cur, ids, title = 'Font') => choice('font', cur, ids.map((id) => fontOpt(id)), 'grid3 fontgrid', title) + (F(cur).bn ? BN_NOTE : '');

const PLATFORMS = {
  ig: { label: 'Instagram', field: 'Instagram username', hint: '@username', url: (v) => 'instagram.com/' + v.replace(/^@/, '') },
  wa: { label: 'WhatsApp', field: 'WhatsApp number', hint: '01XXXXXXXXX', url: (v) => 'wa.me/88' + v },
  fb: { label: 'Facebook', field: 'Facebook profile link', hint: 'facebook.com/…', url: (v) => v },
  tt: { label: 'TikTok', field: 'TikTok username', hint: '@username', url: (v) => 'tiktok.com/@' + v.replace(/^@/, '') },
  web: { label: 'Any link', field: 'Link', hint: 'https://…', url: (v) => v },
};
const PLATFORM_ICON = {
  ig: '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.3" cy="6.7" r=".8"/>',
  wa: '<path d="M4 20l1.3-3.8A8.5 8.5 0 1 1 8 19z"/><path d="M9 9.5c.3 2 2.5 4.6 5.5 5.5l1-1.3-1.6-.8-.8.8c-1-.5-2-1.5-2.5-2.5l.8-.8-.8-1.6z"/>',
  fb: '<path d="M15 3h-2.5A3.5 3.5 0 0 0 9 6.5V10H6.5v3.5H9V21h3.5v-7.5H15l.5-3.5h-3V7a1 1 0 0 1 1-1H15z"/>',
  tt: '<path d="M14 3v11.5a3.5 3.5 0 1 1-3.5-3.5"/><path d="M14 3c.5 2.5 2.5 4.5 5 4.5"/>',
  web: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
};
// Icon box colour for each platform (customers can still change it).
const PLATFORM_BOX = { fb: 'blue', wa: 'green', tt: 'white', ig: 'sky', web: 'orange' };
const LIGHT = ['white', 'bone', 'yellow', 'neon', 'babypink'];
const PLATFORM_SOLID = { fb: '<path d="M13.6 21.5v-7.8h2.7l.4-3.2h-3.1V8.6c0-.9.3-1.6 1.6-1.6h1.7V4.2c-.3 0-1.3-.1-2.4-.1-2.4 0-4.1 1.5-4.1 4.2v2.2H7.6v3.2h2.8v7.8z"/>' };
const NFC_WAVES = '<path d="M6 8a6 6 0 0 1 0 8"/><path d="M10 5a10 10 0 0 1 0 14"/><path d="M14 2a14 14 0 0 1 0 20"/>';
const nfcOptions = (st) => {
  const pf = PLATFORMS[st.platform];
  return `${choice('platform', st.platform, Object.entries(PLATFORMS).map(([v, p]) => ({ v, label: p.label })), 'grid3', 'Opens when a phone taps it')}
    <label class="stack" style="gap:4px"><span class="small muted">${pf.field}</span>
      <input class="input" data-bind="link" maxlength="80" value="${esc(st.link)}" placeholder="${pf.hint}" autocomplete="off"></label>`;
};
// Optional NFC chip on products that aren't the NFC keychain. Off by default.
const nfcOpt = (st) => `${check('nfc', st.nfc, 'Add NFC chip', 'Phones tap it to open your Instagram, WhatsApp or link', '+' + tk(PRICES.nfc))}
    ${st.nfc ? nfcOptions(st) : ''}`;
const nfcLine = (st) => (st.nfc ? [['NFC chip', PRICES.nfc]] : []);
const nfcPrice = (st) => (st.nfc ? PRICES.nfc : 0);
const nfcCheck = (st) => (st.nfc && !(st.link || '').trim() ? `Add the ${PLATFORMS[st.platform].field.toLowerCase()} for the NFC chip.` : '');
const NFC_INIT = { nfc: false, platform: 'ig', link: '' };
const nfcSpec = (st) => `NFC → ${PLATFORMS[st.platform].label}${st.link ? ' ' + st.link : ''}`;

// Metal swivel clasp, jump ring and split ring, laid out from photos of the real pieces.
// Drawn from the keyring hole; k scales it (1 = photo size, where a clicker cup is 135 units).
const chainSVG = (k, style) => `<svg class="hw" width="1" height="1" aria-hidden="true" style="position:absolute;overflow:visible;${style}">
      <defs><linearGradient id="mt" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="#9A9EA5"/><stop offset=".45" stop-color="#F1F2F4"/><stop offset="1" stop-color="#8C9097"/></linearGradient></defs>
      <g transform="scale(${k.toFixed(3)})" fill="none" stroke="url(#mt)" stroke-linecap="round" stroke-linejoin="round">
        <path d="M2 -6 C14 -2 12 14 -2 20" stroke-width="7"/>
        <g transform="rotate(22 -18 48)"><rect x="-28" y="18" width="20" height="58" rx="10" stroke-width="7"/><path d="M-12 28 L-12 62" stroke-width="3" stroke-opacity=".7"/></g>
        <rect x="-44" y="80" width="12" height="30" rx="5" transform="rotate(18 -38 95)" stroke-width="7"/>
        <circle cx="-50" cy="128" r="14" stroke-width="6"/>
        <circle cx="-86" cy="232" r="76" stroke-width="9"/>
        <circle cx="-86" cy="232" r="70" stroke-width="3" stroke-opacity=".6"/>
        <circle cx="-86" cy="232" r="76" stroke="#fff" stroke-opacity=".5" stroke-width="1.5"/>
      </g></svg>`;

// ── 1. CLICKER (hero) ──────────────────────────────────────
const THEMES = {
  rainbow: { label: 'Rainbow', keys: [['yellow', 'hotpink'], ['blue', 'yellow'], ['babypink', 'white'], ['white', 'blue'], ['green', 'white'], ['orange', 'white']] },
  pastel: { label: 'Pastel', keys: [['babypink', 'hotpink'], ['sky', 'navy'], ['bone', 'lavender'], ['lavender', 'white'], ['yellow', 'orange']] },
  neon: { label: 'Neon', keys: [['neon', 'white'], ['hotpink', 'white'], ['yellow', 'white'], ['orange', 'white']] },
};
// "Your colours": every key uses the cap and letter colours the customer picks.
// Keys: a ready set (Rainbow, Pastel, Neon), two colours taking turns (dual), or one colour (solid).
// A letter colour the customer picks is used on every key; otherwise each set keeps its own letters.
const capA = (st) => st.cap || 'yellow', capB = (st) => st.cap2 || 'blue';
const keyColours = (st) => {
  const keys = st.theme === 'dual' ? [[capA(st), 'white'], [capB(st), 'white']] : st.theme === 'solid' ? [[capA(st), 'white']] : (THEMES[st.theme] || THEMES.rainbow).keys;
  return st.ink ? keys.map(([c]) => [c, st.ink]) : keys.map(([c, i]) => [c, st.theme === 'dual' || st.theme === 'solid' ? 'black' : i]);
};
const keySetName = (st) => (st.theme === 'dual' ? `${N(capA(st))} + ${N(capB(st))} keys` : st.theme === 'solid' ? `${N(capA(st))} keys` : `${(THEMES[st.theme] || THEMES.rainbow).label} keys`) + (st.ink ? ` with ${N(st.ink)} letters` : '');
// Symbol keys, drawn on a 24×24 grid like the printed caps. Each is stored in the name as one
// character so it counts as one key; `f` is the symbol colour and `b` the key colour (for holes and eyes).
const leaf = (r) => `<g transform="rotate(${r} 12 12)"><circle cx="9.9" cy="6.4" r="3.3"/><circle cx="14.1" cy="6.4" r="3.3"/><path d="M6.8 7.6h10.4L12 12.6z"/></g>`;
const SYMBOLS = {
  '🎀': { label: 'Bow', svg: (f, b) => `<path d="M12 10.6c-2-3-7-5.6-8.6-3.6S4 14.2 6 14.6c2 .4 4.5-1.6 6-3 1.5 1.4 4 3.4 6 3s3.6-5.6 2-7.6S14 7.6 12 10.6z"/><path d="M10.6 12.4 7.8 18.6l2.3-.6 1.3 1.9 1-6.8zM13.4 12.4l2.8 6.2-2.3-.6-1.3 1.9-1-6.8z"/><circle cx="12" cy="11.2" r="2.4"/>` },
  '☘': { label: 'Clover', svg: () => [0, 90, 180, 270].map(leaf).join('') },
  '✿': { label: 'Flower', svg: (f, b) => `${[0, 60, 120, 180, 240, 300].map((r) => `<circle cx="12" cy="6" r="3.9" transform="rotate(${r} 12 12)"/>`).join('')}<circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5" fill="${b}"/>` },
  '🐱': { label: 'Cat', svg: (f, b) => `<path d="M4.2 8.4 4.6 3.2l4.6 3.4c1.9-.5 3.7-.5 5.6 0l4.6-3.4.4 5.2c1 2 1.2 4.6.4 6.7-1.3 3.6-4.4 5-8.2 5s-6.9-1.4-8.2-5c-.8-2.1-.6-4.7.4-6.7z"/><circle cx="9" cy="12.8" r="1.2" fill="${b}"/><circle cx="15" cy="12.8" r="1.2" fill="${b}"/>` },
  '🐾': { label: 'Paw', svg: () => `<path d="M12 11.2c2.8 0 6 3.4 6 6.2 0 1.9-1.6 2.6-3.2 2.4-1.2-.2-1.9-.7-2.8-.7s-1.6.5-2.8.7C7.6 20 6 19.3 6 17.4c0-2.8 3.2-6.2 6-6.2z"/><ellipse cx="5.4" cy="10.4" rx="2" ry="2.5" transform="rotate(-25 5.4 10.4)"/><ellipse cx="9.4" cy="6.2" rx="2" ry="2.6" transform="rotate(-10 9.4 6.2)"/><ellipse cx="14.6" cy="6.2" rx="2" ry="2.6" transform="rotate(10 14.6 6.2)"/><ellipse cx="18.6" cy="10.4" rx="2" ry="2.5" transform="rotate(25 18.6 10.4)"/>` },
  '🦆': { label: 'Duck', svg: (f, b) => `<path d="M4.5 13.6c1.5.6 3.6.8 5.4.2-1.2-1-1.9-2.4-1.9-4C8 7 10.2 4.8 13 4.8s5 2.2 5 5c0 .9-.2 1.6-.6 2.3 1.6-.4 3-1.3 3.9-2.4.6 2.6.3 5.8-1.6 7.9-1.7 1.9-4.4 2.6-7.4 2.6-4.1 0-7-2.4-7.8-6.6z"/><path d="M8.6 9.2 5 9.8l3.8 1.6z"/><circle cx="12.4" cy="8.6" r=".95" fill="${b}"/>` },
  '♥': { label: 'Heart', svg: () => '<path d="M12 20.6S3.4 15 3.4 9.3A4.7 4.7 0 0 1 12 6.7a4.7 4.7 0 0 1 8.6 2.6C20.6 15 12 20.6 12 20.6z"/>' },
  '★': { label: 'Star', svg: (f) => `<path d="M12 3.2l2.6 5.6 6.1.7-4.5 4.2 1.2 6.1L12 16.8l-5.4 3 1.2-6.1-4.5-4.2 6.1-.7z" stroke="${f}" stroke-width="1.8" stroke-linejoin="round"/>` },
  '☾': { label: 'Moon', svg: () => '<path d="M20.6 14.6A8.6 8.6 0 1 1 10.8 3.2a7 7 0 0 0 9.8 11.4z"/>' },
  '☁': { label: 'Cloud', svg: () => '<path d="M7 18.8a4.1 4.1 0 0 1-.7-8.1 5.6 5.6 0 0 1 10.8-1.4 4.8 4.8 0 0 1 .4 9.5z"/>' },
  '🔥': { label: 'Flame', svg: () => '<path d="M12 21.2c-3.9 0-6.6-2.7-6.6-6.3 0-3.6 2.7-5.5 3.9-8.1.5 1.7 1.4 2.8 2.5 3.3.4-3.1 2-5.7 4.5-7.5-.4 2.6.2 4.7 1.6 6.7 1.1 1.6 1.7 3.4 1.7 5.6 0 3.6-3.2 6.3-7.6 6.3z"/>' },
  '⚡': { label: 'Lightning', svg: () => '<path d="M14.2 2.6 5.2 13.4h6.2l-1.8 8 9.2-11.2h-6.3z"/>' },
  '✈': { label: 'Plane', svg: () => '<path d="M21.2 12c0-.9-.8-1.6-1.8-1.6h-4.2L10.4 2.8H8.2l2.4 7.6H6.1L4.6 8.4H3.1l1 3.6-1 3.6h1.5l1.5-2h4.5l-2.4 7.6h2.2l4.8-7.6h4.2c1 0 1.8-.7 1.8-1.6z"/>' },
  '♫': { label: 'Music', svg: () => '<path d="M8.4 17.2V6.6l11-2.4v10.6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/><path d="M8.4 6.6l11-2.4v3.3l-11 2.4z"/><ellipse cx="6" cy="17.4" rx="3" ry="2.4"/><ellipse cx="17" cy="15" rx="3" ry="2.4"/>' },
  '☕': { label: 'Coffee', svg: () => '<g fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"><rect x="5" y="3.4" width="14" height="3.4" rx="1.2"/><path d="M6.6 6.8 8 21h8l1.4-14.2"/><path d="M7.4 11h9.2l-.4 4.4H7.8z"/></g>' },
};
const symSVG = (ch, f, b, size) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="${f}" style="color:${f}" aria-hidden="true">${SYMBOLS[ch].svg(f, b)}</svg>`;
const GRAPHEMES = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('bn', { granularity: 'grapheme' }) : null;
const letters = (t) => GRAPHEMES ? [...GRAPHEMES.segment(t)].map((g) => g.segment) : [...t];
const HAS_BN = /[\u0980-\u09FF]/, HAS_EN = /[A-Za-z]/;
// Symbols on a name keychain: up to NAME_SYMBOLS in all, each before or after the name.
// Older orders saved one symbol as `sym` + `symPos`, so those are read too.
const NAME_SYMBOLS = 4;
// A symbol box is one font size tall, so its drawing comes out about as tall as a capital letter.
const SYM_EM = 1;
// Symbols picked on the name keychain page.
const pickedSyms = (st) => {
  const ok = (l) => (Array.isArray(l) ? l : []).filter((c) => SYMBOLS[c]);
  // An old single symbol wins: adding or removing a symbol turns it into the lists and clears it.
  if (SYMBOLS[st.sym]) return st.symPos === 'start' ? { start: [st.sym], end: [] } : { start: [], end: [st.sym] };
  return { start: ok(st.symStart), end: ok(st.symEnd) };
};
// Symbol keys added on a Clicky travel in the shared name as characters (Jisan✿). Other keychains read
// them back out: symbols before the first letter go before the name, the rest after it.
const typedSyms = (name) => {
  const ch = letters(String(name || '')), first = ch.findIndex((c) => !SYMBOLS[c] && c.trim()), start = [], end = [];
  ch.forEach((c, i) => { if (SYMBOLS[c]) (first < 0 || i < first ? start : end).push(c); });
  return { start, end };
};
// The name without symbol characters: the letters that are printed as text.
export const plainName = (name) => letters(String(name || '')).filter((c) => !SYMBOLS[c]).join('').replace(/\s{2,}/g, ' ').trim();
// Every symbol on the keychain: typed in the name and picked on the page. These are drawn, printed and charged.
export const symsOf = (st) => {
  const own = pickedSyms(st), typed = typedSyms(st.name);
  return { start: [...typed.start, ...own.start], end: [...own.end, ...typed.end] };
};
const symCount = (st) => { const s = symsOf(st); return s.start.length + s.end.length; };
const symLine = (st) => (symCount(st) ? [[symCount(st) === 1 ? `${symNames([...symsOf(st).start, ...symsOf(st).end])} symbol` : `${symCount(st)} symbols${PRICES.nameSymbol ? ` × ${tk(PRICES.nameSymbol)}` : ''}`, symCount(st) * PRICES.nameSymbol]] : []);
const pickedCount = (st) => { const s = pickedSyms(st); return s.start.length + s.end.length; };
// Symbols that came in the name box: say they are counted, and how to remove them.
const typedNote = (st) => { const t = typedSyms(st.name), n = t.start.length + t.end.length;
  return n ? `<p class="small muted" style="margin:8px 0 0">${n === 1 ? `The ${SYMBOLS[[...t.start, ...t.end][0]].label.toLowerCase()} symbol in your name is` : `The ${n} symbols in your name are`} printed as ${n === 1 ? 'a symbol' : 'symbols'}, ${tk(PRICES.nameSymbol)} each. Delete ${n === 1 ? 'it' : 'them'} from the name box to remove ${n === 1 ? 'it' : 'them'}.</p>` : ''; };
const symNames = (l) => l.map((c) => SYMBOLS[c].label).join(', ');
const firstKey = (st) => st.lang === 'bn' ? PRICES.clickerFirstKeyBn : PRICES.clickerFirstKey;
const keysOf = (st) => letters(st.name.replace(/\s+/g, '').toUpperCase()).slice(0, PRICES.clickerMaxKeys);

const clicker = {
  id: 'clicker', thumbScale: .34, title: 'Clicky', badge: 'Bestseller', tile: '#FFE500',
  icon: '<rect x="2" y="8" width="6" height="7" rx="1.5"/><rect x="9" y="8" width="6" height="7" rx="1.5"/><rect x="16" y="8" width="6" height="7" rx="1.5"/><path d="M2 18.5h20"/>',
  h1: 'Name Clicky', lede: 'Every letter is its own key. Press it, click it, fidget all day.',
  from: `${tk(PRICES.clickerFirstKey)} + ${tk(PRICES.clickerExtraKey)}/key`,
  nameField: { label: 'Letters on your Clicky', max: PRICES.clickerMaxKeys, placeholder: 'Type a name', upper: true },
  init: (name) => ({ name, lang: HAS_BN.test(name) ? 'bn' : 'en', theme: 'rainbow', base: 'sky', cap: 'yellow', cap2: 'blue', ink: '', font: HAS_BN.test(name) ? 'baloo' : 'fredoka' }),
  onSet(st, key) {
    if (key === 'cap' && st.theme !== 'dual') st.theme = 'solid'; // picking a keycap colour makes every key that colour
    if (key === 'theme' && THEMES[st.theme]) st.ink = ''; // a ready set comes with its own letter colours
    if (key !== 'lang') return;
    st.font = st.lang === 'bn' ? 'baloo' : 'fredoka';
    // Switching the language rewrites the name in that script. Switching straight back
    // restores exactly what the customer typed, so nothing gets lost in the round trip.
    const name = st.name, wrongScript = st.lang === 'bn' ? HAS_EN.test(name) && !HAS_BN.test(name) : HAS_BN.test(name);
    if (!wrongScript) return;
    st.name = st._swap && st._swap.out === name ? st._swap.from : st.lang === 'bn' ? toBangla(name) : toEnglish(name);
    st._swap = { from: name, out: st.name };
  },
  // Typing Bangla switches to বাংলা (and English letters switch back), so the price follows the name.
  onBind(st, key) {
    if (key !== 'name') return false;
    const want = HAS_BN.test(st.name) ? 'bn' : HAS_EN.test(st.name) ? 'en' : st.lang;
    if (want === st.lang) return false;
    st.lang = want; st.font = want === 'bn' ? 'baloo' : 'fredoka'; st._swap = null; return true;
  },
  custom3d: true, tiltX: 22,
  // Built in real layers like the printed piece: a thick base of rounded cups joined by
  // narrow necks, a small loop tab on the top-left corner with a swivel clasp and ring,
  // and tall caps sitting down inside the cups.
  preview(st, thumb = false) {
    // Proportions measured from the real piece (a cup is 135 units wide in the photo).
    const shown = keysOf(st).length ? keysOf(st) : [...'JISAN'];
    const n = shown.length, cup = Math.min(48, Math.floor(250 / (n + 1.1))), k = cup / 135;
    const th = keyColours(st), f = F(st.font), base = C(st.base);
    const rim = Math.max(3, Math.round(cup * .085)), gap = 1.5, size = cup - 2 * (rim + gap), fs = Math.round(size * .62);
    const W = n * cup, r = Math.round(cup * .2), cr = Math.round(size * .2);
    const d = 2.2, B = thumb ? 1 : 10, K = thumb ? 1 : 10;
    const z = (v) => thumb ? '' : `transform:translateZ(${v.toFixed(1)}px);`;
    const tabS = Math.round(cup * .3), tabX = -tabS * .62, tabY = Math.round(cup * .1);
    // One slice of the base: cups that touch (the rounded corners leave a small notch at each join),
    // a bar behind the joins so they stay solid, and the loop tab sticking out on the upper left.
    const slice = (i) => {
      const top = i === B - 1;
      const col = top ? base : shade(base, .72 + (i % 2) * .06 + (i / B) * .1);
      const cups = shown.map((_, j) => `<div style="position:absolute;top:0;left:${j * cup}px;width:${cup}px;height:${cup}px;border-radius:${r}px;background:${col};${top ? `box-shadow:inset 0 0 0 ${rim}px ${col},inset 0 0 0 ${rim + gap + 1}px ${shade(base, .45)};` : ''}"></div>`).join('');
      const bar = n > 1 ? `<div style="position:absolute;left:${cup / 2}px;width:${W - cup}px;top:${cup * .12}px;height:${cup * .76}px;background:${col}"></div>` : '';
      const tab = `<div style="position:absolute;left:${tabX}px;top:${tabY}px;width:${tabS + 6}px;height:${tabS}px;border-radius:${tabS}px 4px 4px ${tabS}px;background:${col}">${top || thumb ? `<span style="position:absolute;left:${tabS * .3}px;top:50%;width:${Math.round(tabS * .4)}px;height:${Math.round(tabS * .4)}px;transform:translateY(-50%);border-radius:50%;background:#E7E6E0;box-shadow:inset 0 1px 2px rgba(0,0,0,.35)"></span>` : ''}</div>`;
      return `<div ${top ? '' : 'inert aria-hidden="true" '}style="position:absolute;inset:0;${z(i * d)}">${bar}${tab}${cups}</div>`;
    };
    // Hardware, laid out from the photo (units relative to the tab hole):
    // lobster clasp down and to the left, a swivel, a small jump ring, then a big split ring.
    const hx = tabX + tabS * .5, hy = tabY + tabS / 2;
    const metal = chainSVG(k, `left:${hx}px;top:${hy}px;${z(d)}`);
    const keys = shown.map((ch, j) => {
      const [bg, fg] = th[j % th.length], kb = C(bg);
      let layers = '';
      for (let m = 0; m < K; m++) {
        const topCap = m === K - 1;
        layers += `<span style="position:absolute;inset:0;border-radius:${cr}px;background:${topCap ? kb : shade(kb, .72 + (m % 2) * .07)};${z((B - 4) * d + m * d)}${topCap ? `display:flex;align-items:center;justify-content:center;box-shadow:inset 0 -2px 0 ${shade(kb, .86)},inset 0 1.5px 0 rgba(255,255,255,.35);font-family:${f.family};font-weight:${f.weight};font-size:${fs}px;line-height:1;color:${C(fg)};text-shadow:0 1.5px 0 ${shade(C(fg), .7)}` : ''}">${topCap ? (SYMBOLS[ch] ? `<span style="display:flex;filter:drop-shadow(0 1.5px 0 ${shade(C(fg), .7)})">${symSVG(ch, C(fg), kb, Math.round(size * .7))}</span>` : esc(ch)) : ''}</span>`;
      }
      return `<span class="key3d${thumb ? '' : ' auto'}" data-press aria-hidden="true" style="animation-delay:${(j * .16).toFixed(2)}s;position:absolute;top:${rim + gap}px;left:${j * cup + rim + gap}px;width:${size}px;height:${size}px;transform-style:preserve-3d">${layers}</span>`;
    }).join('');
    let slices = '';
    for (let i = 0; i < B; i++) slices += slice(i);
    // Margins keep the hanging ring inside the stage and the whole piece centred.
    return `<div class="x3d clicker3d" role="img" aria-label="Clicker with keys ${esc(shown.join(' '))}" style="position:relative;width:${W}px;height:${cup}px;margin:${Math.round(cup * .5)}px 0 ${Math.round(cup * .9)}px ${Math.round(cup * 1.1)}px">${metal}${slices}${keys}</div>`;
  },
  chips: (st) => ({ bl: 'Drag to turn · tap a key', br: `≈ ${+(Math.max(keysOf(st).length, 1) * 2.4).toFixed(2)} cm long` }),
  options: (st) => `
    ${choice('lang', st.lang, [{ v: 'en', label: 'English', sub: `from ${tk(PRICES.clickerFirstKey)}` }, { v: 'bn', label: 'বাংলা', sub: `from ${tk(PRICES.clickerFirstKeyBn)}` }], 'grid2', 'Letters')}
    <div><p class="group-title">Add a symbol key · <span>${tk(PRICES.clickerExtraKey)} each</span></p>
      <div class="symgrid">${Object.entries(SYMBOLS).map(([ch, y]) => `<button type="button" class="opt sym" data-act="symbol" data-val="${ch}" aria-label="Add ${y.label} key">${symSVG(ch, '#E8202A', '#fff', 26)}<small>${y.label}</small></button>`).join('')}</div></div>
    ${choice('theme', st.theme, Object.entries(THEMES).map(([v, t]) => ({ v, label: `<span style="display:flex;gap:3px">${[0, 1, 2, 3].map((i) => `<span style="width:14px;height:14px;border-radius:4px;background:${C(t.keys[i % t.keys.length][0])};box-shadow:inset 0 0 0 1px rgba(0,0,0,.12)"></span>`).join('')}</span>`, sub: t.label })).concat([{ v: 'dual', label: `<span style="display:flex;gap:3px">${[0, 1, 2, 3].map((i) => `<span style="width:14px;height:14px;border-radius:4px;background:${C(i % 2 ? capB(st) : capA(st))};box-shadow:inset 0 0 0 1px rgba(0,0,0,.12)"></span>`).join('')}</span>`, sub: 'Dual colour' }]), 'grid2', 'Key colours')}
    ${swatches('cap', capA(st), st.theme === 'dual' ? 'Keycap colour 1' : 'Keycap colour')}
    ${st.theme === 'dual' ? swatches('cap2', capB(st), 'Keycap colour 2') : ''}
    ${swatches('ink', st.ink || keyColours(st)[0][1], 'Letter colour')}
    ${swatches('base', st.base, 'Base')}
    ${st.lang === 'bn' ? BN_NOTE : ''}`,
  lines(st) {
    const n = keysOf(st).length;
    return n ? [[st.lang === 'bn' ? 'First key · বাংলা' : 'First key', firstKey(st)], ...(n > 1 ? [[`${n - 1} more key${n === 2 ? '' : 's'} × ${tk(PRICES.clickerExtraKey)}`, (n - 1) * PRICES.clickerExtraKey]] : [])] : [];
  },
  price: (st) => { const n = keysOf(st).length; return n ? firstKey(st) + (n - 1) * PRICES.clickerExtraKey : 0; },
  label: (st) => `Clicky · ${keysOf(st).join('')}`,
  spec: (st) => `${keysOf(st).length} keys · ${keySetName(st)} · ${N(st.base)} base · ${st.lang === 'bn' ? 'Bangla' : 'English'} · Bubbly letters`,
  check: (st) => !keysOf(st).length ? 'Type at least one letter.'
    : st.lang === 'en' && HAS_BN.test(st.name) ? 'Your name is in Bangla. Choose বাংলা under Letters.'
    : st.lang === 'bn' && HAS_EN.test(st.name) ? 'বাংলা is chosen. Type the name in Bangla, or choose English.' : '',
  facts: [[tk(PRICES.clickerExtraKey), 'each extra key'], ['2–3 days', 'printing'], ['COD', 'bKash · Nagad']],
};

// ── 2. BACKPACK KEYRING ────────────────────────────────────
const bag = {
  id: 'bag', stageClass: 'fit-bag', baseColor: (st) => C(st.body), title: 'Backpack keyring', tile: '#7CCCF7',
  icon: '<path d="M9 5a3 3 0 0 1 6 0"/><rect x="5" y="5" width="14" height="16" rx="5"/><rect x="8" y="13" width="8" height="5" rx="1"/>',
  h1: 'A tiny backpack with their name', lede: 'Made for school bags. Clip it on and nobody mixes them up again.',
  from: tk(PRICES.bag),
  nameField: { label: 'Name on the backpack', max: 10, placeholder: 'Type a name' },
  init: (name) => ({ name, body: 'sky', pocket: 'navy', font: 'fredoka', letter: 'white', backOn: false, backText: '' }),
  back: (st) => backFace(st, st.letter === 'white' ? '#FFFFFF' : C(st.pocket)),
  preview(st) {
    const a = C(st.body), b = C(st.pocket), f = F(st.font);
    const raw = st.name.trim() || 'Jisan', line = st.font === 'fredoka' ? raw.toUpperCase() : raw;
    const size = fit(line, 160, f.wf, 40, 14), letter = st.letter === 'white' ? '#FFFFFF' : b;
    return `<div style="position:relative;width:186px;height:206px;margin-top:30px;transform:rotateZ(-4deg);filter:${soft(a)}">
      <svg class="hw" width="46" height="46" viewBox="0 0 80 80" aria-hidden="true" style="position:absolute;left:70px;top:-62px"><circle cx="40" cy="40" r="30" fill="none" stroke="#A4A8AF" stroke-width="7"/></svg>
      <div style="position:absolute;left:63px;top:-30px;width:60px;height:44px;border:10px solid ${b};border-bottom:0;border-radius:30px 30px 0 0"></div>
      <div style="position:absolute;left:-16px;bottom:14px;width:30px;height:78px;border-radius:12px;background:${b}"></div>
      <div style="position:absolute;right:-16px;bottom:14px;width:30px;height:78px;border-radius:12px;background:${b}"></div>
      <div style="position:absolute;inset:0;border-radius:48px 48px 24px 24px;background:${a}"></div>
      <div style="position:absolute;left:50px;top:14px;width:86px;height:28px;border:7px solid ${b};border-bottom:0;border-radius:43px 43px 0 0"></div>
      <div style="position:absolute;left:0;right:0;top:50px;text-align:center;font-family:${f.family};font-weight:${f.weight};font-size:${size}px;line-height:1;color:${letter};white-space:nowrap;filter:drop-shadow(0 2px 0 ${letter === b ? shade(b, .6) : b}) drop-shadow(0 0 1px ${letter === b ? a : b})">${esc(line)}</div>
      <div style="position:absolute;left:26px;right:26px;bottom:18px;height:82px;border-radius:10px;background:${b}">
        <div style="position:absolute;left:14px;right:14px;top:14px;height:14px;border:4px solid ${a};border-bottom:0;border-radius:12px 12px 0 0"></div>
        <div style="position:absolute;left:22px;top:22px;width:6px;height:14px;border-radius:3px;background:${a}"></div>
      </div></div>`;
  },
  chips: () => ({ bl: '≈ 6 × 7 cm' }),
  options: (st) => `
    ${swatches('body', st.body, 'Body')}
    ${swatches('pocket', st.pocket, 'Pocket &amp; straps')}
    ${fontChoice(st.font, ALL_FONTS, 'Name style')}
    ${choice('letter', st.letter, [{ v: 'white', label: 'White' }, { v: 'match', label: 'Same as pocket' }], 'grid2', 'Letter colour')}
    ${backOpt(st)}`,
  lines: (st) => [['Backpack keyring', PRICES.bag], ...backLine(st)],
  price: (st) => PRICES.bag + backPrice(st),
  label: (st) => `Backpack keyring · ${st.name.trim()}`,
  spec: (st) => `${N(st.body)} body · ${N(st.pocket)} pocket · ${F(st.font).label} name · ${st.letter === 'white' ? 'White' : N(st.pocket)} letters${backSpec(st)}`,
  check: (st) => st.name.trim() ? backCheck(st) : 'Type a name for the backpack.',
  facts: [['Big size', '≈ 6 × 7 cm'], ['2–3 days', 'printing'], ['COD', 'bKash · Nagad']],
};

// ── 3. PHOTOBOOK ──────────────────────────────────────────
const BOOK_ICONS = {
  heart: (c) => `<path d="M12 21.2C6.2 17.4 1.4 13.4 1.4 8.1 1.4 4.8 3.9 2.4 7 2.4c2.2 0 3.9 1.2 5 3 1.1-1.8 2.8-3 5-3 3.1 0 5.6 2.4 5.6 5.7 0 5.3-4.8 9.3-10.6 13.1z" fill="${c}"/>`,
  star: (c) => `<path d="M12 1.5l3 6.4 7 .9-5.1 4.8 1.3 6.9L12 17.1l-6.2 3.4 1.3-6.9L2 8.8l7-.9z" fill="${c}"/>`,
  rings: (c) => `<circle cx="8.5" cy="13" r="6" fill="none" stroke="${c}" stroke-width="2.4"/><circle cx="15.5" cy="13" r="6" fill="none" stroke="${c}" stroke-width="2.4"/>`,
  none: () => '',
};
const DOT = (pos) => `<span style="position:absolute;${pos};width:8px;height:8px;border-radius:50%;background:#C9CCD2;box-shadow:inset 0 -1px 1px rgba(0,0,0,.35)"></span>`;
const knuckles = (cover, w, h) => [0, 1, 2].map(() => `<span style="width:${w}px;height:${h}px;border-radius:2px;background:${cover}"></span>`).join('');
// Every photo the customer uploads adds PRICES.bookPhoto on top of the book.
const bookPhotos = (st) => st.photos?.length || st.photoCount || 0;
const bookPhotoLine = (st) => (bookPhotos(st) ? [[`${bookPhotos(st)} photo${bookPhotos(st) === 1 ? '' : 's'} × ${tk(PRICES.bookPhoto)}`, bookPhotos(st) * PRICES.bookPhoto]] : []);
const bookPrice = (st) => PRICES.bookBase + (st.pages - PRICES.bookBasePages) * PRICES.bookExtraPage + bookPhotos(st) * PRICES.bookPhoto + (st.addName ? PRICES.bookName : 0);

const book = {
  id: 'book', baseColor: (st) => C(st.cover), title: 'Photobook', tile: '#F7B6D9',
  icon: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 3v18"/><path d="M13.5 15s-3-1.8-3-3.8a1.5 1.5 0 0 1 3-.5 1.5 1.5 0 0 1 3 .5c0 2-3 3.8-3 3.8z"/>',
  h1: 'A mini photo album for your keys', lede: 'A thick hinged cover with a magnet close, and framed photo pages that slide out.',
  from: tk(PRICES.bookBase),
  nameField: null,
  stageClass: 'tall book-fit',
  init: (name) => ({ name, addName: false, font: 'fredoka', cover: 'babypink', frame: 'white', ink: 'white', icon: 'heart', pages: PRICES.bookBasePages, photos: [], page: 0 , backOn: false, backText: ''}),
  custom3d: true, tiltX: 24,
  // Like the real piece: two thick covers joined at a hinged spine, and framed photo pages inside.
  // It plays on a loop: closed (so the cover design shows), the cover swings open, the pages
  // slide out in a fan, then everything goes back.
  preview(st, thumb = false) {
    const cover = C(st.cover), hinge = shade(cover, .84), ink = C(st.ink), frame = C(st.frame);
    const W = 112, H = 122, d = 2, CL = 7, CT = CL * d, PL = 2, PT = PL * d, n = st.pages;
    const raw = st.name.trim() || 'Jisan', f = F(st.font), rad = '3px 5px 5px 3px';
    const slab = (k, top = '') => `<div ${top ? '' : 'inert aria-hidden="true" '}style="position:absolute;inset:0;border-radius:${rad};transform:translateZ(${k * d}px);background:${top ? cover : shade(cover, .7 + (k % 2) * .06)}">${top}</div>`;
    const dots = `${DOT('right:9px;top:10px')}${DOT('right:9px;bottom:10px')}<span style="position:absolute;right:11px;top:38px;bottom:38px;width:5px;border-radius:3px;box-shadow:inset 0 0 0 1.5px rgba(0,0,0,.16)"></span>`;
    // Outside face of the front cover: hinge strip, a raised border, the icon and the name.
    // Outside of the front cover, like the real one: plain and flat, a thin hinge line down the
    // left edge with small knuckle notches, a big icon and the name underneath.
    const hasIcon = st.icon !== 'none', iw = Math.round(W * (st.addName ? .5 : .62));
    const face = `<div style="position:absolute;left:6px;top:0;bottom:0;width:1.5px;background:${shade(cover, .84)}"></div>
      ${[.12, .38, .62, .88].map((t) => `<div style="position:absolute;left:0;top:calc(${t * 100}% - 9px);width:6px;height:18px;border-radius:2px 0 0 2px;background:${shade(cover, .9)};box-shadow:inset -1px 0 0 ${shade(cover, .8)}"></div>`).join('')}
      <div style="position:absolute;left:8px;top:0;right:0;bottom:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:${Math.round(H * .06)}px;padding:0 6px">
        ${hasIcon ? `<svg width="${iw}" height="${Math.round(iw * .9)}" viewBox="0 0 24 22" aria-hidden="true">${BOOK_ICONS[st.icon](ink)}</svg>` : ''}
        ${st.addName ? `<span style="font-family:${f.family};font-weight:${f.weight};font-size:${fit(raw, W * .8, f.wf, hasIcon ? 26 : 32, 11)}px;line-height:1.05;color:${ink};white-space:nowrap">${esc(raw)}</span>` : ''}
      </div>`;
    if (thumb) return `<div role="img" aria-label="Photobook" style="position:relative;width:${W}px;height:${H}px;border-radius:${rad};background:${cover};box-shadow:0 7px 0 ${shade(cover, .72)}">${face}</div>`;
    // A photo page: frame colour, white card, the photo, a little ornament, magnets on the edge.
    const page = (i) => {
      const photo = st.photos[i];
      const card = `<div style="position:absolute;left:8px;top:8px;right:24px;bottom:8px;background:#fff;display:flex;flex-direction:column;padding:5px 5px 0">
        <div style="flex:1;min-height:0;background:#E4E2DB;overflow:hidden;display:flex;align-items:center;justify-content:center;color:#6B6B66;font-size:9px">${photo ? `<img src="${photo}" alt="Photo ${i + 1}" style="width:100%;height:100%;object-fit:cover">` : `Photo ${i + 1}`}</div>
        <div style="height:16px;display:flex;align-items:center;justify-content:center;gap:3px;font-size:6px;color:#6B6B66"><span style="width:14px;height:1px;background:#A3A3A3"></span>◇♥◇<span style="width:14px;height:1px;background:#A3A3A3"></span></div></div>`;
      let ls = '';
      for (let k = 0; k < PL; k++) ls += `<div ${k < PL - 1 ? 'inert aria-hidden="true" ' : ''}style="position:absolute;inset:0;border-radius:4px;transform:translateZ(${k * d}px);background:${k < PL - 1 ? shade(frame, .82) : frame};${k === PL - 1 ? 'box-shadow:-3px 0 5px rgba(0,0,0,.2),inset 0 0 0 1px rgba(0,0,0,.08)' : ''}">${k === PL - 1 ? card + dots : ''}</div>`;
      return ls;
    };
    const step = Math.min(18, Math.round(96 / n));
    let back = '', front = '', pages = '';
    for (let k = 0; k < CL; k++) back += slab(k);
    for (let k = 0; k < CL; k++) front += k === 0 ? `<div style="position:absolute;inset:0;border-radius:${rad};background:${shade(cover, .9)}">${dots}</div>` : slab(k, k === CL - 1 ? face : '');
    // Page 1 sits on top and slides out furthest, so it's the one you see whole.
    for (let i = n - 1; i >= 0; i--) {
      const z = CT + (n - 1 - i) * PT;
      pages += `<div class="bk-page" style="position:absolute;inset:0;transform-style:preserve-3d;--z:${z}px;--dx:${(n - i) * step}px;--dy:${(n - i) * 3}px;--z2:${z + (n - i) * 1.5}px;animation-delay:${((n - i) * .06).toFixed(2)}s">${page(i)}</div>`;
    }
    const zTop = CT + n * PT;
    return `<div class="x3d clicker3d bk" role="img" aria-label="Photobook with ${n} photo pages" style="position:relative;width:${W}px;height:${H}px;margin:18px ${n * step}px 0 ${W}px">
      <div style="position:absolute;inset:0;transform-style:preserve-3d">${back}</div>
      <svg class="hw" width="30" height="30" viewBox="0 0 30 30" aria-hidden="true" style="position:absolute;left:-14px;top:-16px;transform:translateZ(${CT + n * PT / 2}px)"><circle cx="15" cy="15" r="10" fill="none" stroke="#9EA3A9" stroke-width="4"/><circle cx="15" cy="15" r="10" fill="none" stroke="#E4E6E9" stroke-width="2" stroke-dasharray="20 4 30"/></svg>
      <div aria-hidden="true" style="position:absolute;left:0;top:0;bottom:0;width:${zTop + CT}px;border-radius:6px;transform-origin:left center;transform:rotateY(-90deg);background:${hinge}"></div>
      ${pages}
      <div style="position:absolute;inset:0;transform-style:preserve-3d;transform:translateZ(${zTop}px)"><div class="bk-cover" style="position:absolute;inset:0;transform-style:preserve-3d;transform-origin:left center">${front}</div></div>
    </div>`;
  },
  onSet(st, key) {
    if (key === 'pages') { st.photos = st.photos.slice(0, st.pages); st.page = Math.min(st.page, st.pages - 1); }
  },
  chips: (st) => ({ bl: `${st.photos.length} of ${st.pages} photos added` }),
  options: (st) => `
    <h2><span class="step">1</span> Photos</h2>
    ${choice('pages', st.pages, [PRICES.bookBasePages, PRICES.bookMaxPages].map((n) => ({ v: n, label: `<span style="font-size:18px">${n}</span>`, sub: tk(PRICES.bookBase + (n - 4) * PRICES.bookExtraPage) })), 'grid2', `Pages · <span>4 or 6 pages</span>`)}
    <div>
      <div class="field-head" style="margin-bottom:8px"><span class="label">Your photos <span class="muted" style="font-weight:400">· ${tk(PRICES.bookPhoto)} each</span></span><span class="small muted">${st.photos.length}/${st.pages}</span></div>
      <div class="grid4">
        ${st.photos.map((u, i) => `<span class="upthumb"><button type="button" data-act="page" data-val="${i}" aria-label="Show photo ${i + 1}" style="padding:0;border:0;width:100%;height:100%;display:block;background:none"><img src="${u}" alt=""></button><button type="button" class="upx" data-act="rmphoto" data-val="${i}" aria-label="Remove photo ${i + 1}">✕</button></span>`).join('')}
        ${st.photos.length < st.pages ? `<label style="position:relative;aspect-ratio:3/4;border-radius:10px;border:2px dashed #CFCEC7;display:flex;flex-direction:column;align-items:center;justify-content:center;cursor:pointer;font-size:12px;font-weight:600">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#121212" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>Add
          <input type="file" accept="image/*" multiple data-photos style="position:absolute;width:1px;height:1px;opacity:0"></label>` : ''}
      </div>
      <p class="small muted" style="margin:8px 0 0">Portrait photos fit best. Your photos are sent to us with your order.</p>
    </div>
    ${swatches('frame', st.frame, 'Page frames')}
    <h2 style="margin-top:6px"><span class="step">2</span> Cover</h2>
    ${swatches('cover', st.cover, 'Cover colour')}
    ${choice('icon', st.icon, [['heart', 'Heart'], ['star', 'Star'], ['rings', 'Rings'], ['none', 'None']].map(([v, label]) => ({ v, label })), 'grid4', 'Cover icon')}
    ${check('addName', st.addName, 'Add a name on the cover', '', '+' + tk(PRICES.bookName))}
    ${st.addName ? `<div class="stack" style="gap:6px">
        <div class="field-head"><label for="book-name">Name</label><span class="small muted" data-count>${[...st.name].length}/12</span></div>
        <input id="book-name" class="input" data-bind="name" data-max="12" maxlength="36" value="${esc(st.name)}" placeholder="Name, or two names" autocomplete="off" style="font-size:18px;font-weight:600">
        ${fontChoice(st.font, ALL_FONTS, '')}
      </div>` : ''}
    ${swatches('ink', st.ink, 'Icon &amp; name colour')}
    ${backOpt(st)}`,
  lines: (st) => [[`Photobook · ${st.pages} pages`, PRICES.bookBase + (st.pages - 4) * PRICES.bookExtraPage], ...bookPhotoLine(st), ...(st.addName ? [['Name on cover', PRICES.bookName]] : []), ...backLine(st)],
  price: (st) => bookPrice(st) + backPrice(st),
  label: (st) => `Photobook · ${st.pages} pages`,
  spec: (st) => `${N(st.cover)} cover · ${N(st.frame)} frames · ${st.icon === 'none' ? 'no icon' : st.icon + ' icon'}${st.addName ? ` · name "${st.name.trim()}"` : ''} · ${bookPhotos(st)} photo${bookPhotos(st) === 1 ? '' : 's'} chosen${backSpec(st)}`,
  check: (st) => st.addName && !st.name.trim() ? 'Type the name for the cover, or untick it.' : backCheck(st),
  facts: [['Opens', 'like a book'], ['3–4 days', 'print + photos'], ['COD', 'bKash · Nagad']],
};

// ── 4. NFC KEYCHAIN (name keychain + NFC chip) ─────────────
const SHAPES = { tag: { label: 'Name' }, card: { label: 'Card', w: 220, h: 140, r: '22px', hole: 14 }, square: { label: 'Rounded', w: 176, h: 176, r: '40px', hole: 16 }, circle: { label: 'Circle', w: 180, h: 180, r: '50%', hole: 30 } };
// The phone that taps an NFC keychain: it comes in, touches it, the "open link" card pops up, then it leaves.
const nfcPhone = (st, raw, cls = 'nfc-phone', pos = 'right:4px;bottom:calc(100% - 14px)') => {
    const pf = PLATFORMS[st.platform], target = pf.url(st.link.trim() || (['ig', 'tt'].includes(st.platform) ? raw.toLowerCase().replace(/\s+/g, '') : pf.hint));
    // A phone comes down, touches the keychain, the "open link" card pops up on its screen, then it lifts off.
    const pfIcon = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PLATFORM_ICON[st.platform]}</svg>`;
    return `<div class="hw ${cls}" aria-hidden="true" style="position:absolute;${pos};width:58px;height:110px;z-index:5;border-radius:14px;background:#1C1C1C;padding:4px;box-shadow:0 10px 24px rgba(0,0,0,.28)">
        <div style="position:relative;width:100%;height:100%;border-radius:11px;overflow:hidden;background:linear-gradient(160deg,#BFE3FA,#F7B6D9)">
          <span style="position:absolute;left:50%;top:4px;width:18px;height:4px;margin-left:-9px;border-radius:3px;background:#1C1C1C"></span>
          <div class="nfc-card" style="position:absolute;left:3px;right:3px;top:16px;border-radius:9px;background:#fff;padding:6px 5px;font-family:Inter,sans-serif;text-align:center;box-shadow:0 4px 10px rgba(0,0,0,.15)">
            <span style="display:flex;width:22px;height:22px;margin:0 auto 3px;border-radius:7px;background:${C(PLATFORM_BOX[st.platform] === 'white' ? 'black' : PLATFORM_BOX[st.platform])};align-items:center;justify-content:center">${pfIcon}</span>
            <b style="display:block;font-size:7px;line-height:1.2">NFC tag found</b>
            <span style="display:block;font-size:6.5px;color:#4A4A46;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">Open ${esc(target.replace(/^https?:\/\//, ''))}</span>
          </div></div>
        <span class="nfc-ring" style="position:absolute;left:50%;bottom:-8px;width:40px;height:16px;margin-left:-20px;border-radius:50%;border:2px solid #0A5BE0"></span>
      </div>`;
};
const nfc = {
  id: 'nfc', stageClass: 'fit-nfc', baseColor: (st) => C(st.tag), thumbScale: .38, title: 'NFC keychain', tile: '#7DF52A',
  icon: NFC_WAVES,
  h1: 'Tap it. They follow you.', lede: 'A name keychain with an NFC chip inside. Any phone that taps it opens your profile or link.',
  from: tk(charm(PRICES.name + PRICES.nfc)),
  nameField: { label: 'Name on the keychain', max: 12, placeholder: 'Name or @handle' },
  init: (name) => ({ name, platform: 'fb', link: '', shape: 'tag', tag: 'black', ink: 'white', box: 'blue', font: HAS_BN.test(name) ? 'baloo' : 'fredoka', swoosh: false, tapped: false, backOn: false, backText: '' }),
  back: (st) => backFace(st, C(st.ink)),
  preview(st) {
    const sh = SHAPES[st.shape], a = C(st.tag), b = C(st.ink), raw = plainName(st.name) || (symCount(st) ? '' : 'Jisan');
    // Symbols from the name sit before and after it, each about as wide as two letters (same as the name keychain).
    const syms = symsOf(st), fitText = raw + 'MM'.repeat(symCount(st));
    const withSyms = (size, ink) => { const one = (c) => `<span style="display:inline-flex;vertical-align:middle;margin:0 ${Math.round(size * .12)}px">${symSVG(c, ink, a, Math.round(size * SYM_EM))}</span>`;
      return syms.start.map(one).join('') + esc(raw) + syms.end.map(one).join(''); };
    const tapped = nfcPhone(st, raw);
    if (st.shape === 'tag') {
      // Proportions from the printed tags: about 3.2 : 1, the name filling the height,
      // a near full-height icon box on the right, and a tab with a chain on the left.
      const box = C(st.box), glyph = LIGHT.includes(st.box) ? '#1C1C1C' : '#FFFFFF', f = F(st.font);
      const W = 236, H = 74, bx = 60, size = fit(fitText, W - bx - 22, f.wf, 54, 16);
      const solid = PLATFORM_SOLID[st.platform];
      const icon = solid ? `<svg width="50" height="50" viewBox="0 0 24 24" fill="${glyph}" aria-hidden="true" style="margin:0 -6px -4px 0">${solid}</svg>`
        : `<svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="${glyph}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PLATFORM_ICON[st.platform]}</svg>`;
      return `<div style="position:relative;display:flex;align-items:center;margin:96px 0 10px 46px;transform:rotate(-3deg)">
        ${chainSVG(.26, 'left:7px;top:50%')}
        <div style="position:relative;width:22px;height:24px;margin-right:-3px;border-radius:12px 0 0 12px;background:${a};filter:${soft(a)}"><span style="position:absolute;left:5px;top:50%;width:8px;height:8px;margin-top:-4px;border-radius:50%;background:#E7E6E0;box-shadow:inset 0 1px 2px rgba(0,0,0,.35)"></span></div>
        <div style="width:${W}px;height:${H}px;border-radius:7px;background:${a};filter:${soft(a)};display:flex;align-items:center;gap:4px;padding:0 6px 0 8px">
          <div style="flex:1;min-width:0;display:flex;flex-direction:column;align-items:center;justify-content:center">
            <span style="font-family:${f.family};font-weight:${f.weight};font-size:${size}px;line-height:1.05;color:${b};white-space:nowrap;filter:${front(b)}">${withSyms(size, b)}</span>
            ${st.swoosh ? `<svg width="${Math.min(140, 34 + [...raw].length * 15)}" height="10" viewBox="0 0 150 12" preserveAspectRatio="none" aria-hidden="true" style="margin-top:-1px;filter:${front(b)}"><path d="M3 9 C40 1 110 1 147 5 C110 4 45 6 3 11 Z" fill="${b}"/></svg>` : ''}
          </div>
          <div style="width:${bx}px;height:${bx}px;flex:none;border-radius:5px;background:${box};box-shadow:inset 0 -3px 0 ${shade(box, .8)};display:flex;align-items:${solid ? 'flex-end' : 'center'};justify-content:${solid ? 'flex-end' : 'center'};overflow:hidden">${icon}</div>
        </div>${tapped}</div>`;
    }
    return `<div style="position:relative;width:${sh.w}px;height:${sh.h}px;margin-top:96px;border-radius:${sh.r};background:${a};filter:${soft(a)};transform:rotate(-5deg);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px">
        <span style="position:absolute;top:${sh.hole}px;left:${sh.hole}px;width:16px;height:16px;border-radius:50%;background:#E7E6E0;box-shadow:inset 0 2px 3px rgba(0,0,0,.35)"></span>
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="${b}" stroke-width="2" stroke-linecap="round" aria-hidden="true" style="position:absolute;top:${sh.hole}px;right:${sh.hole}px;opacity:.7">${NFC_WAVES}</svg>
        <svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="${b}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PLATFORM_ICON[st.platform]}</svg>
        <span style="font-family:'Fredoka','Baloo Da 2';font-weight:700;font-size:${fit(fitText, sh.w - 40, .6, 28, 13)}px;line-height:1;color:${b};white-space:nowrap">${withSyms(fit(fitText, sh.w - 40, .6, 28, 13), b)}</span>
      ${tapped}</div>`;
  },
  onSet(st, key) { if (key === 'platform') { st.link = ''; st.box = PLATFORM_BOX[st.platform]; } },
  chips: () => ({ bl: 'Watch it tap a phone' }),
  options: (st) => `
    ${nfcOptions(st)}
    ${choice('shape', st.shape, Object.entries(SHAPES).map(([v, s]) => ({ v, label: s.label })), 'grid4', 'Shape')}
    ${swatches('tag', st.tag, 'Keychain colour')}
    ${st.shape === 'tag' ? fontChoice(st.font, ALL_FONTS, 'Name font') : ''}
    ${st.shape === 'tag' ? check('swoosh', st.swoosh, 'Swoosh under the name', '', 'Free') : ''}
    ${swatches('ink', st.ink, st.shape === 'tag' ? 'Name colour' : 'Icon &amp; name colour')}
    ${st.shape === 'tag' ? swatches('box', st.box, 'Icon box colour') : ''}
    ${backOpt(st)}`,
  lines: (st) => [['Name keychain', PRICES.name], ...symLine(st), ['NFC chip', PRICES.nfc], ...backLine(st)],
  price: (st) => PRICES.name + symCount(st) * PRICES.nameSymbol + PRICES.nfc + backPrice(st),
  label: (st) => { const s = symsOf(st); return `NFC keychain · ${[s.start.join(''), plainName(st.name), s.end.join('')].filter(Boolean).join(' ')}`; },
  spec: (st) => `${SHAPES[st.shape].label}${symCount(st) ? ` · symbols: ${symNames([...symsOf(st).start, ...symsOf(st).end])}` : ''} · ${N(st.tag)} + ${N(st.ink)}${st.shape === 'tag' ? ` · ${F(st.font).label} font${st.swoosh ? ' + swoosh' : ''} · ${N(st.box)} icon box` : ''} · ${nfcSpec(st)}${backSpec(st)}`,
  check: (st) => !plainName(st.name) ? 'Type a name for the keychain.' : !st.link.trim() ? `Add the ${PLATFORMS[st.platform].field.toLowerCase()} it should open.` : backCheck(st),
  facts: [['No app', 'needed to tap'], ['2–3 days', 'printing'], ['COD', 'bKash · Nagad']],
};

// ── 5. NUMBER PLATE ───────────────────────────────────────
const CITIES = { en: ['DHAKA METRO-GA', 'DHAKA METRO-HA', 'CHATTA METRO-GA', 'SYLHET-KA'], bn: ['ঢাকা মেট্রো-গ', 'ঢাকা মেট্রো-হ', 'চট্ট মেট্রো-গ', 'সিলেট-ক'] };
const bnDigits = (t) => t.replace(/[0-9]/g, (d) => '০১২৩৪৫৬৭৮৯'[d]);
const plate = {
  id: 'plate', stageClass: 'fit-plate', baseColor: (st) => C(st.plate), thumbScale: .36, title: 'Number plate', tile: '#E8E7E2',
  icon: '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h12"/><path d="M8 14h8"/>',
  h1: 'Your ride, on your keys', lede: 'Your car plate, or your name in plate style. English or বাংলা.',
  from: tk(charm(PRICES.plate)),
  nameField: { label: 'Plate number or name', max: 10, placeholder: '11-2345', key: 'main' },
  init: () => ({ main: '11-2345', lang: 'en', vehicle: 'car', top: 'DHAKA METRO-GA', plate: 'white', ink: 'black', back: false, phone: '', side: 'both', ...NFC_INIT }),
  stageExtra: (st) => (st.nfc ? nfcPhone(st, st.main || 'plate', 'nfc-phone side', 'right:14px;top:50%;margin-top:-28px') : ''),
  preview(st, thumb = false) {
    const bn = st.lang === 'bn', raw = st.main.trim() || '11-2345', main = bn ? bnDigits(raw) : raw.toUpperCase();
    const car = true, w = car ? 230 : 170, h = car ? 104 : 124, a = C(st.plate), b = C(st.ink);
    // The back stays blank until the customer adds the option and types a number.
    const phone = st.back ? st.phone.trim() : '', ph = bn ? bnDigits(phone) : phone;
    const plateDiv = (back) => `<div style="position:relative;z-index:2;width:${w}px;height:${h}px;background:${a};border-radius:12px;outline:3px solid ${b};outline-offset:-8px;filter:${soft(a)};display:flex;flex-direction:column;align-items:center;justify-content:center;gap:${back ? 4 : 2}px;font-family:${bn ? "'Hind Siliguri'" : "'Bungee'"},sans-serif;color:${b};white-space:nowrap;line-height:1.05;padding:10px 16px 10px 22px">
        <span style="position:absolute;${back ? 'right' : 'left'}:10px;top:50%;width:10px;height:10px;margin-top:-5px;border-radius:50%;background:#E7E6E0;box-shadow:inset 0 1px 2px rgba(0,0,0,.35)"></span>
        ${back
          ? (ph ? `<span style="font-size:${fit(ph, w - 50, bn ? .55 : .74, car ? 30 : 26, 12)}px;letter-spacing:.02em">${esc(ph)}</span>` : '')
          : `<span style="font-size:${car ? 13 : 14}px;letter-spacing:.03em">${esc(st.top)}</span>
             <span style="font-size:${fit(main, w - 50, bn ? .55 : .78, car ? 36 : 32, 14)}px;letter-spacing:.02em">${esc(main)}</span>`}
      </div>`;
    const ring = RING.replace('width="54" height="54"', 'width="50" height="50"');
    const side = thumb ? (st.back ? 'both' : 'front') : st.side;
    if (side === 'both') {
      const tag = (t, extra = '') => `<span style="position:absolute;left:-6px;top:-10px;z-index:3;background:#121212;color:#fff;border-radius:999px;padding:2px 9px;font:600 11px/1.5 Inter,sans-serif;${extra}">${t}</span>`;
      const backTag = tag('Back');
      return `<div style="display:flex;flex-direction:column;align-items:center;gap:${car ? 18 : 12}px;margin-top:22px;transform:scale(${car ? .74 : .66}) rotate(-3deg)">
        <div style="position:relative;display:flex;align-items:center">${tag('Front')}${ring}<div style="margin-left:-18px">${plateDiv(false)}</div></div>
        <div style="position:relative;margin-left:32px">${backTag}${plateDiv(true)}</div>
      </div>`;
    }
    return `<div class="tilt" style="display:flex;align-items:center;margin-top:14px">${ring}<div style="margin-left:-18px">${plateDiv(side === 'back')}</div></div>`;
  },
  onSet(st, key) {
    if (key === 'lang') st.top = CITIES[st.lang][0];
    if (key === 'back') st.side = 'both';
  },
  onBind(st, key) { if (key === 'phone' && st.side === 'front') st.side = 'both'; else if ((key === 'main' || key === 'top') && st.side === 'back') st.side = 'both'; },
  chips: () => ({ bl: '≈ 8 × 3.5 cm' }),
  seg: (st) => `<div class="seg" role="group" aria-label="Preview side">${[['both', 'Both'], ['front', 'Front'], ['back', 'Back']].map(([v, l]) => `<button type="button" aria-pressed="${st.side === v}" data-set="side" data-val="${v}">${l}</button>`).join('')}</div>`,
  options: (st) => `
    ${check('back', st.back, 'Write on the back', 'A phone number, a date or a short message', '+' + tk(PRICES.plateBack))}
    ${st.back ? `<label class="stack" style="gap:4px;margin-top:-8px"><span class="small muted">Text on the back · up to 14 characters</span>
      <input class="input" data-bind="phone" maxlength="14" value="${esc(st.phone)}" placeholder="01XXXXXXXXX" autocomplete="off"></label>` : ''}
    ${choice('lang', st.lang, [{ v: 'en', label: 'English' }, { v: 'bn', label: 'বাংলা' }], 'grid2', 'Language')}
    <div class="stack" style="gap:8px"><p class="group-title" style="margin:0">City line</p>
      <div class="pills">${CITIES[st.lang].map((c) => `<button type="button" class="pill" aria-pressed="${st.top === c}" data-set="top" data-val="${c}">${c}</button>`).join('')}</div>
      <input class="input" data-bind="top" maxlength="20" value="${esc(st.top)}" aria-label="City line" autocomplete="off"></div>
    ${swatches('plate', st.plate, 'Plate')}
    ${swatches('ink', st.ink, 'Letters &amp; border')}
    ${nfcOpt(st)}`,
  lines: (st) => [['Number plate keyring', PRICES.plate], ...nfcLine(st), ...(st.back ? [['Writing on the back', PRICES.plateBack]] : [])],
  price: (st) => PRICES.plate + nfcPrice(st) + (st.back ? PRICES.plateBack : 0),
  label: (st) => `Number plate · ${st.main.trim()}`,
  spec: (st) => `${st.lang === 'bn' ? 'বাংলা' : 'English'} · "${st.top}" · ${N(st.plate)} + ${N(st.ink)}${st.nfc ? ' · ' + nfcSpec(st) : ''}${st.back ? ` · back: "${st.phone.trim()}"` : ''}`,
  check: (st) => !st.main.trim() ? 'Type the plate number or a name.' : nfcCheck(st) ? nfcCheck(st) : st.back && !st.phone.trim() ? 'Type the text for the back, or untick it.' : '',
  facts: [['বাংলা', 'or English'], ['2–3 days', 'printing'], ['COD', 'bKash · Nagad']],
};

// ── 6. NAME KEYCHAIN (+ optional NFC) ─────────────────────
// Name keychain colours: base, letters and each symbol's own colour (a symbol with none picked uses the letter colour).
const symCol = (st, side, k) => ((side === 'start' ? st.symColS : st.symColE) || [])[k] || st.symInk || st.text;
const nameColors = (st) => new Set([st.base, st.text, ...['start', 'end'].flatMap((side) => symsOf(st)[side].map((c, k) => symCol(st, side, k)))]);
const setColor = (st, key, id) => { if (key.startsWith('symc:')) { const [, side, k] = key.split(':'), cols = side === 'start' ? 'symColS' : 'symColE'; st[cols] = [...(st[cols] || [])]; st[cols][Number(k)] = id; } else st[key] = id; };
const nameKey = {
  id: 'name', baseColor: (st) => C(st.base), thumbScale: .34, title: 'Name keychain', tile: '#FF7F11',
  icon: '<circle cx="6" cy="12" r="3"/><path d="M9 12c2-4 3.5-4 3.5 0s2 4 3.5 0 2-3 4-1"/>',
  h1: 'Your name, printed in layers', lede: 'Raised letters on a base that follows your name. Add an NFC chip if you like.',
  from: tk(PRICES.name),
  nameField: { label: 'Name on the keychain', max: 12, placeholder: 'Type a name' },
  init: (name) => ({ name, style: 'cut', font: HAS_BN.test(name) ? 'baloo' : 'fredoka', base: 'sky', text: 'yellow', view: 'tilt', nfc: false, platform: 'ig', link: '', backOn: false, backText: '', symStart: [], symEnd: [], symPos: 'end', symInk: '', symColS: [], symColE: [] }),
  back: (st) => backFace(st, C(st.text), { ring: 44, w: 190, top: 16 }),
  preview(st) {
    const f = F(st.font), raw = plainName(st.name) || (symCount(st) ? '' : 'Jisan'), a = C(st.base), b = C(st.text), syms = symsOf(st);
    // Each symbol sits in the line like one more letter (about 1.8 letters wide), before or after the name.
    const fitText = raw + 'MM'.repeat(syms.start.length + syms.end.length);
    const line = (size, ink, under) => syms.start.map((c, k) => one(c, size, ink, under, symCol(st, 'start', k))).join('') + esc(raw) + syms.end.map((c, k) => one(c, size, ink, under, symCol(st, 'end', k))).join('');
    const one = (sym, size, ink, under, col) => {
      const px = Math.round(size * SYM_EM), w = (size * .34 / px) * 24;
      // The base under the symbol is the symbol grown outwards, like the stroke under the letters.
      const id = `sdil${Math.random().toString(36).slice(2, 8)}`;
      const art = under
        ? symSVG(sym, a, a, px).replace('<svg ', '<svg overflow="visible" ').replace(/(<svg[^>]*>)([\s\S]*)<\/svg>$/, `$1<defs><filter id="${id}" filterUnits="userSpaceOnUse" x="-24" y="-24" width="72" height="72"><feMorphology operator="dilate" radius="${(w / 2).toFixed(2)}"/></filter></defs><g filter="url(#${id})">$2</g></svg>`)
        : symSVG(sym, C(col), a, px); // every symbol can have its own colour
      return `<span style="display:inline-flex;vertical-align:middle;margin:0 ${Math.round(size * .12)}px">${art}</span>`;
    };
    let body;
    st.style = 'cut'; // every name keychain is a name cut (the name plate style is no longer offered)
    if (st.style === 'cut') {
      const size = fit(fitText, 230, f.wf, 60, 22);
      body = `<div style="position:relative;z-index:2;margin-left:-10px;font-family:${f.family};font-weight:${f.weight};font-size:${size}px;line-height:1.15;white-space:nowrap">
        <span style="display:block;color:${a};-webkit-text-stroke:${Math.round(size * .34)}px ${a};filter:${depth(a)};padding:0 6px">${line(size, a, true)}</span>
        <span style="position:absolute;inset:0;color:${b};filter:${front(b)};padding:0 6px">${line(size, b)}</span></div>`;
    } else {
      const size = fit(fitText, 210, f.wf, 48, 20);
      body = `<div style="position:relative;z-index:2;margin-left:-14px;background:${a};border-radius:16px;padding:8px 22px 8px 26px;filter:${depth(a)};font-family:${f.family};font-weight:${f.weight};font-size:${size}px;color:${b};white-space:nowrap;line-height:1.15"><span style="filter:${front(b)}">${line(size, b)}</span></div>`;
    }
    return `<div class="${st.view}" style="position:relative;display:flex;align-items:center;margin-top:16px">${RING}
      <div style="position:relative;z-index:1;width:40px;height:40px;flex:none;margin-left:-26px;border-radius:50%;background:${a};filter:${depth(a)};display:flex;align-items:center;justify-content:center">${HOLE}</div>${body}</div>`;
  },
  onSet(st, key) { if (key === 'platform') st.link = ''; if (key.startsWith('symc:')) { setColor(st, key, st[key]); delete st[key]; } },
  // Symbol buttons: add to the chosen side, remove one, or clear them all.
  act(st, a, v) {
    if (!['nsym', 'nsymdel', 'nsymclear'].includes(a)) return false;
    const s = pickedSyms(st);
    if (a === 'nsym') {
      if (symCount(st) >= NAME_SYMBOLS) { UI.toast?.(`Up to ${NAME_SYMBOLS} symbols fit on a name keychain`); return false; }
      const side = st.symPos === 'start' ? 'start' : 'end', cols = side === 'start' ? 'symColS' : 'symColE';
      s[side].push(v); st[cols] = [...(st[cols] || [])]; st[cols][s[side].length - 1] = '';
    } else if (a === 'nsymdel') { const [side, k] = v.split(':'), cols = side === 'start' ? 'symColS' : 'symColE'; s[side].splice(Number(k), 1); st[cols] = [...(st[cols] || [])]; st[cols].splice(Number(k), 1); }
    else { s.start = []; s.end = []; st.symColS = []; st.symColE = []; }
    st.symStart = s.start; st.symEnd = s.end; delete st.sym;
    return true;
  },
  // With NFC ticked, a phone taps the end of the keychain (drawn once over the stage, not in the 3D layers).
  stageExtra: (st) => st.nfc ? nfcPhone(st, plainName(st.name) || 'name', 'nfc-phone side', 'right:36px;top:50%;margin-top:-60px') : '',
  chips: (st) => ({ bl: `≈ ${Math.min(11, Math.max(5, (plainName(st.name).length + symCount(st) * 1.8) * .75 + 2.2)).toFixed(1)} cm wide`, br: st.nfc ? 'NFC chip inside' : '' }),
  options: (st) => `
    ${fontChoice(st.font, ALL_FONTS)}
    <div class="symbox"><div class="symhead"><p class="group-title" style="margin:0">Symbols</p><span class="small muted">${PRICES.nameSymbol ? tk(PRICES.nameSymbol) + ' each' : 'Free'} · ${pickedCount(st)}/${NAME_SYMBOLS}</span></div>
      <div class="segpick" role="group" aria-label="Where symbols go">${[['start', 'Before name'], ['end', 'After name']].map(([v, l]) => `<button type="button" data-set="symPos" data-val="${v}" aria-pressed="${(st.symPos === 'start' ? 'start' : 'end') === v}">${l}</button>`).join('')}</div>
      <div class="symgrid">${Object.entries(SYMBOLS).map(([ch, y]) => `<button type="button" class="sym" data-act="nsym" data-val="${ch}" title="${y.label}" aria-label="Add ${y.label} ${st.symPos === 'start' ? 'before' : 'after'} the name"${pickedCount(st) >= NAME_SYMBOLS ? ' aria-disabled="true"' : ''}>${symSVG(ch, '#1C1C1C', '#fff', 24)}<small>${y.label}</small></button>`).join('')}</div>
      ${typedNote(st)}${pickedCount(st) ? `<div class="symchosen">${['start', 'end'].map((side) => pickedSyms(st)[side].length ? `<span class="small muted">${side === 'start' ? 'Before' : 'After'}</span>${pickedSyms(st)[side].map((c, k) => `<button type="button" class="symchip" data-act="nsymdel" data-val="${side}:${k}" aria-label="Remove ${SYMBOLS[c].label}">${symSVG(c, '#E8202A', '#fff', 20)}<span aria-hidden="true">×</span></button>`).join('')}` : '').join('')}<button type="button" class="symclear" data-act="nsymclear">Clear all</button></div>` : ''}
    </div>
    ${swatches('base', st.base, 'Base')}
    ${swatches('text', st.text, 'Letters')}
    ${(() => { let n = 0; const one = symCount(st) === 1; return ['start', 'end'].map((side) => symsOf(st)[side].map((c, k) => swatches(`symc:${side}:${k}`, symCol(st, side, k), one ? 'Symbol' : `Symbol ${++n}`)).join('')).join(''); })()}
    ${check('nfc', st.nfc, 'Add NFC chip', 'Phones tap it to open your Instagram, WhatsApp or link', '+' + tk(PRICES.nfc))}
    ${st.nfc ? nfcOptions(st) : ''}
    ${backOpt(st)}`,
  lines: (st) => [['Name keychain', PRICES.name], ...symLine(st), ...(st.nfc ? [['NFC chip', PRICES.nfc]] : []), ...backLine(st)],
  price: (st) => PRICES.name + symCount(st) * PRICES.nameSymbol + (st.nfc ? PRICES.nfc : 0) + backPrice(st),
  // A colour that would make more than MAX_COLORS different colours can't be picked.
  colorAllowed: (st, key, id) => { const t = { ...st, symColS: [...(st.symColS || [])], symColE: [...(st.symColE || [])] }; setColor(t, key, id); return nameColors(t).size <= MAX_COLORS; },
  label: (st) => { const s = symsOf(st); return `Name keychain · ${[s.start.join(''), plainName(st.name), s.end.join('')].filter(Boolean).join(' ')}`; },
  spec: (st) => `Name cut · ${F(st.font).label} font${symsOf(st).start.length ? ` · before the name: ${symNames(symsOf(st).start)}` : ''}${symsOf(st).end.length ? ` · after the name: ${symNames(symsOf(st).end)}` : ''} · ${N(st.base)} base · ${N(st.text)} letters${symCount(st) ? ` · symbols: ${['start', 'end'].flatMap((side) => symsOf(st)[side].map((c, k) => `${SYMBOLS[c]?.label || c} ${N(symCol(st, side, k))}`)).join(', ')}` : ''} · ${nameColors(st).size} colours${st.nfc ? ' · ' + nfcSpec(st) : ''}${backSpec(st)}`,
  check: (st) => !plainName(st.name) ? 'Type a name.' : st.nfc && !st.link.trim() ? `Add the ${PLATFORMS[st.platform].field.toLowerCase()} for the NFC chip.` : backCheck(st),
  facts: [['Raised', 'letters'], ['2–3 days', 'printing'], ['COD', 'bKash · Nagad']],
};

// ── 7. DORIEE (cord keychain with letter beads) ──────────
// Charms printed in their own colours, drawn on a 40×40 grid.
const CHARMS = {
  bloom: { label: 'Blue flower', svg: `${[0, 72, 144, 216, 288].map((r) => `<circle cx="20" cy="10" r="8.6" fill="#FFE500" transform="rotate(${r} 20 20)"/>`).join('')}<circle cx="20" cy="20" r="9" fill="#FFE500"/>${[0, 72, 144, 216, 288].map((r) => `<circle cx="20" cy="10" r="6.6" fill="#7CCCF7" transform="rotate(${r} 20 20)"/>`).join('')}<circle cx="20" cy="20" r="7.5" fill="#7CCCF7"/><circle cx="20" cy="20" r="3.6" fill="#FFE500"/>` },
  disc: { label: 'Flower disc', svg: `<circle cx="20" cy="21" r="18" fill="#C25E0A"/><circle cx="20" cy="20" r="18" fill="#FF7F11"/>${[0, 72, 144, 216, 288].map((r) => `<circle cx="20" cy="12" r="6.4" fill="#7DF52A" transform="rotate(${r} 20 20)"/>`).join('')}<circle cx="20" cy="20" r="6" fill="#7DF52A"/><circle cx="20" cy="20" r="1.8" fill="#FF7F11"/>` },
  heart: { label: 'Heart', svg: '<path d="M20 35S4 25.5 4 14.5A8 8 0 0 1 20 10a8 8 0 0 1 16 4.5C36 25.5 20 35 20 35z" fill="#FF4FC8" stroke="#C2268F" stroke-width="2.5"/><path d="M25 17h4v4h-4z" fill="#fff"/><circle cx="23.5" cy="24" r="1.3" fill="#fff"/>' },
  flower: { label: 'Flower', svg: `${[0, 72, 144, 216, 288].map((r) => `<circle cx="20" cy="9.5" r="8" fill="#FF4F8B" stroke="#D02A62" stroke-width="2" transform="rotate(${r} 20 20)"/>`).join('')}<circle cx="20" cy="20" r="6.5" fill="#FF4F8B"/><circle cx="20" cy="20" r="3.5" fill="#fff"/>` },
  ball: { label: 'Football', svg: '<circle cx="20" cy="20" r="16" fill="#fff" stroke="#1C1C1C" stroke-width="2.5"/><path d="M20 13l6 4.5-2.3 7h-7.4L14 17.5z" fill="#1C1C1C"/><path d="M20 4v9M26 17.5l9-3M23.7 24.5l5.5 8M16.3 24.5l-5.5 8M14 17.5l-9-3" stroke="#1C1C1C" stroke-width="2"/>' },
  basket: { label: 'Basketball', svg: '<circle cx="20" cy="20" r="16" fill="#FF7F11" stroke="#7A3A00" stroke-width="2.5"/><path d="M4 20h32M20 4v32M8.5 8.5c6 6 6 17 0 23M31.5 8.5c-6 6-6 17 0 23" fill="none" stroke="#3A1C00" stroke-width="1.8"/>' },
  bolt: { label: 'Lightning', svg: '<path d="M3 12l12 5-3 4 11 3-3 4 17 10-21-4 3-4-12-3 3-4z" fill="#7DF52A" stroke="#2F7A12" stroke-width="2" stroke-linejoin="round"/>' },
  star: { label: 'Star', svg: '<path d="M20 3l5 10.5 11.5 1.6-8.4 8 2 11.4L20 29l-10.1 5.5 2-11.4-8.4-8L15 13.5z" fill="#FFE500" stroke="#C49A00" stroke-width="2.2" stroke-linejoin="round"/>' },
};
const SPACERS = ['orange', 'yellow', 'sky', 'babypink', 'lavender', 'neon'];
const dorieeLetters = (st) => letters(st.name.replace(/\s+/g, '').toUpperCase()).slice(0, PRICES.dorieeMaxLetters);
const doriee = {
  id: 'doriee', baseColor: (st) => C(st.outline), thumbScale: .34, stageClass: 'tall', tiltX: 8, title: 'Doriee', tile: '#7CCCF7',
  icon: '<path d="M2 9c3-3 5-3 7 0"/><path d="M9 9h13"/><path d="M9 9c0 4 2 6 4 7h7"/><rect x="11" y="6" width="4" height="6" rx="1.5"/><rect x="16" y="6" width="4" height="6" rx="1.5"/>',
  h1: 'Your name on a cord', lede: `Letter beads and charms are ${tk(PRICES.dorieeLetter)} each. Colourful square beads are complimentary.`,
  from: `${tk(PRICES.dorieeBase)}+`,
  nameField: { label: `Name on the cord · ${tk(PRICES.dorieeLetter)} per letter`, max: PRICES.dorieeMaxLetters, placeholder: 'Type a name', upper: true },
  init: (name) => ({ name, cord: 'sky', fill: 'sky', outline: 'white', charms: ['bloom', 'disc'], beads: 'two', beadA: 'orange', beadB: 'yellow' }),
  preview(st) {
    // Drawn like the real thing: a spring ring, a knotted loop, and two paracord strands.
    // Letters stack down the left strand, charms down the right, each strand tied off with a knot.
    const shown = dorieeLetters(st).length ? dorieeLetters(st) : [...'JISAN'];
    const fill = C(st.fill), out = C(st.outline), cord = C(st.cord), cordDk = shade(cord, .72), cordLt = shade(cord, 1.12);
    const rainbow = st.beads === 'rainbow';
    const beadL = (k) => C(rainbow ? SPACERS[k % SPACERS.length] : st.beads === 'match' ? st.outline : st.beadA || 'orange');
    const beadR = (k) => C(rainbow ? SPACERS[(k + 2) % SPACERS.length] : st.beads === 'match' ? st.outline : st.beadB || 'yellow');
    const W = 172, LX = 54, RX = 124, FS = 58, STEP = 45, CH = 60;
    const cube = (x, y, c, s = 24) => `<rect x="${x - s / 2}" y="${y - s / 2 + 3}" width="${s}" height="${s}" rx="6" fill="${shade(c, .72)}"/><rect x="${x - s / 2}" y="${y - s / 2}" width="${s}" height="${s}" rx="6" fill="${c}"/><rect x="${x - s / 2 + 3}" y="${y - s / 2 + 2.5}" width="${s - 6}" height="${s * .45}" rx="4" fill="#fff" opacity=".22"/>`;
    // Paracord: dark edge, body, then a woven diagonal texture.
    const strand = (d, w = 15) => `<path d="${d}" stroke="${cordDk}" stroke-width="${w}" stroke-linecap="round" fill="none"/><path d="${d}" stroke="${cord}" stroke-width="${w - 4}" stroke-linecap="round" fill="none"/><path d="${d}" stroke="${cordLt}" stroke-width="${w - 7}" stroke-dasharray="2 3" stroke-linecap="round" fill="none" opacity=".8"/>`;
    const knot = (x, y, r = 13) => `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r * .9}" fill="${cord}" stroke="${cordDk}" stroke-width="2.2"/><path d="M${x - r + 2} ${y - 3}c${r * .7} 6 ${r * 1.3} 6 ${r * 2 - 4} 0M${x - r + 3} ${y + 5}c${r * .7} -5 ${r * 1.3} -5 ${r * 2 - 6} 0" stroke="${cordDk}" stroke-width="2" fill="none"/>`;
    const fray = (x, y) => `<path d="M${x - 6} ${y}l2 5 2-4 2 5 2-5 2 4 2-5" stroke="${shade(cord, .5)}" stroke-width="2.4" fill="none" stroke-linejoin="round" stroke-linecap="round"/>`;
    // Left strand: bead, letters (touching), bead, knot, long tail.
    let y = 112; const yBeadL1 = y;
    // Letters lie sideways along the cord (turned 90°), so each one takes up its own width.
    const wide = (c) => (/[MW]/.test(c) ? .9 : /[I1]/.test(c) ? .34 : /[J]/.test(c) ? .5 : SYMBOLS[c] ? .8 : .64) * FS + 6;
    let pos = y + 16; const letterYs = shown.map((c) => { const w = wide(c); pos += w; return pos - w / 2; });
    const yBeadL2 = pos + 18, lKnot = yBeadL2 + 28, lEnd = lKnot + 44;
    // Right strand: bead, then charm + bead for each charm, knot, short tail.
    const ch = st.charms;
    let ry = 108, R = cube(RX, ry, beadR(0));
    ch.forEach((c, k) => { ry += 12 + CH / 2; R += `<g transform="rotate(90 ${RX} ${ry})"><svg x="${RX - CH / 2}" y="${ry - CH / 2}" width="${CH}" height="${CH}" viewBox="0 0 40 40">${CHARMS[c].svg}</svg></g>`; ry += CH / 2 + 14; R += cube(RX, ry, beadR(k + 1)); });
    if (!ch.length) { ry += 30; R += cube(RX, ry, beadR(1)); }
    const rKnot = ry + 28, rEnd = rKnot + 28, H = Math.max(lEnd, rEnd) + 12;
    const tStyle = `font-family:${FONTS.fredoka.family};font-weight:700;font-size:${FS}px`;
    const sw = 8, side = shade(out, .74);
    const letterSVG = shown.map((c, i) => {
      const by = letterYs[i] + FS * .35, t = esc(c);
      return `<g transform="rotate(90 ${LX} ${letterYs[i]})"><text x="${LX + 4}" y="${by - 2}" text-anchor="middle" style="${tStyle}" fill="${side}" stroke="${side}" stroke-width="${sw}" stroke-linejoin="round">${t}</text>
        <text x="${LX}" y="${by}" text-anchor="middle" style="${tStyle}" fill="${fill}" stroke="${out}" stroke-width="${sw}" stroke-linejoin="round" paint-order="stroke">${t}</text></g>`;
    }).reverse().join('');
    const ring = `<circle cx="76" cy="24" r="20" fill="none" stroke="#B9BEC4" stroke-width="8"/><circle cx="76" cy="24" r="20" fill="none" stroke="#FAFAFB" stroke-width="5"/><path d="M58 15a20 20 0 0 1 10-9" stroke="#8E949B" stroke-width="7" fill="none"/><path d="M58 15a20 20 0 0 1 10-9" stroke="#D8DBDF" stroke-width="4" fill="none"/>`;
    const cordSVG = `<svg class="hw" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true" style="position:absolute;left:0;top:0;overflow:visible">
      ${ring}
      ${strand('M70 78 C60 58 62 42 76 42 C90 42 92 58 84 78')}
      ${strand(`M70 92 C60 104 ${LX} 106 ${LX} 122 L${LX} ${lEnd}`)}
      ${strand(`M86 92 C108 100 ${RX} 104 ${RX} 118 L${RX} ${rEnd}`)}
      <ellipse cx="78" cy="84" rx="20" ry="17" fill="${cord}" stroke="${cordDk}" stroke-width="2.4"/>
      <path d="M60 78c10 7 26 7 36 0M60 90c10-6 26-6 36 0M78 68v32" stroke="${cordDk}" stroke-width="2.2" fill="none"/>
      ${knot(LX, lKnot)}${fray(LX, lEnd)}${knot(RX, rKnot)}${fray(RX, rEnd)}</svg>`;
    const beadSVG = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true" style="position:absolute;left:0;top:0;overflow:visible">${cube(LX, yBeadL1, beadL(0))}${cube(LX, yBeadL2, beadL(1))}${R}${letterSVG}</svg>`;
    // Tilt like it's hanging off a bottle, and fit the preview box.
    const deg = 26, th = deg * Math.PI / 180, bw = W * Math.cos(th) + H * Math.sin(th), bh = W * Math.sin(th) + H * Math.cos(th);
    const s = Math.min(1.1, 310 / bw, 292 / bh);
    return `<div style="position:relative;width:${Math.round(bw * s)}px;height:${Math.round(bh * s)}px">
      <div style="position:absolute;left:50%;top:50%;width:${W}px;height:${H}px;transform:translate(-50%,-50%) rotate(-${deg}deg) scale(${s.toFixed(3)})">${cordSVG}${beadSVG}</div></div>`;
  },
  // Charms toggle on and off; up to three.
  act(st, a, v) {
    if (a !== 'charm') return false;
    st.charms = st.charms.includes(v) ? st.charms.filter((c) => c !== v) : [...st.charms, v].slice(-3);
    return true;
  },
  chips: (st) => ({ bl: `${dorieeLetters(st).length || 0} letter beads · ${st.charms.length} charm${st.charms.length === 1 ? '' : 's'}` }),
  options: (st) => `
    ${swatches('fill', st.fill, 'Letter colour')}
    ${swatches('outline', st.outline, 'Letter outline')}
    <div><p class="group-title">Charms · <span>৳${PRICES.dorieeCharm} each · pick up to 3</span></p>
      <div class="grid3">${Object.entries(CHARMS).map(([k, c]) => `<button type="button" class="opt" data-act="charm" data-val="${k}" aria-pressed="${st.charms.includes(k)}"><svg width="30" height="30" viewBox="0 0 40 40" aria-hidden="true">${c.svg}</svg><small>${c.label}</small></button>`).join('')}</div></div>
    ${choice('beads', st.beads === 'match' ? 'two' : st.beads, [{ v: 'two', label: 'Pick colours' }, { v: 'rainbow', label: 'Rainbow' }], 'grid2', 'Square beads · Complimentary')}
    ${st.beads === 'rainbow' ? '' : `${swatches('beadA', st.beadA || 'orange', 'Beads by the name')}${swatches('beadB', st.beadB || 'yellow', 'Beads by the charms')}`}
    ${swatches('cord', st.cord, 'Cord colour')}`,
  lines(st) {
    // Clicky symbols in the name are beads too, at the letter price.
    const all = dorieeLetters(st), sym = all.filter((c) => SYMBOLS[c]).length, n = all.length - sym, charms = st.charms.length;
    return [['Doriee cord & complimentary square beads', PRICES.dorieeBase],
      ...(n ? [[`${n} letter bead${n === 1 ? '' : 's'} × ${tk(PRICES.dorieeLetter)}`, n * PRICES.dorieeLetter]] : []),
      ...(sym ? [[`${sym} symbol bead${sym === 1 ? '' : 's'} × ${tk(PRICES.dorieeLetter)}`, sym * PRICES.dorieeLetter]] : []),
      ...(charms ? [[`${charms} charm${charms === 1 ? '' : 's'} × ${tk(PRICES.dorieeCharm)}`, charms * PRICES.dorieeCharm]] : [])];
  },
  price: (st) => PRICES.dorieeBase + dorieeLetters(st).length * PRICES.dorieeLetter + st.charms.length * PRICES.dorieeCharm,
  label: (st) => `Doriee · ${dorieeLetters(st).join('')}`,
  spec: (st) => `${dorieeLetters(st).length} letters · ${N(st.fill)} letters, ${N(st.outline)} outline · ${N(st.cord)} cord · charms: ${st.charms.map((c) => CHARMS[c].label).join(', ') || 'none'} · ${st.beads === 'rainbow' ? 'rainbow beads' : st.beads === 'match' ? 'beads match outline' : `${N(st.beadA || 'orange')} beads by name, ${N(st.beadB || 'yellow')} by charms`}`,
  check: (st) => dorieeLetters(st).length ? (HAS_BN.test(st.name) ? 'Doriee letters are English only.' : '') : 'Type a name for the letter beads.',
  facts: [['Soft', 'paracord'], ['2–3 days', 'printing'], ['COD', 'bKash · Nagad']],
};

// Drawing pieces shared with flat-design.js, so the JPG matches the preview.
export const KIT = { F, C, N, SHAPES, PLATFORM_ICON, PLATFORM_SOLID, NFC_WAVES, LIGHT, fit, SYMBOLS, symsOf, plainName };
// ── portrait keychain: the customer sends a photo, we draw it as a flat, full-colour keychain ──
// Example pictures: [photo, finished keychain] for one person and for a group.
const PORTRAIT_EX = { 1: ['photos/portrait-before.jpg', 'photos/portrait-art.png', 96, 116], 2: ['photos/portrait-before-group.jpg', 'photos/portrait-art-group.png', 112, 103] };
const PORTRAIT_ART = PORTRAIT_EX[1][1];
const portraitMax = (st) => (st.people === 2 ? 4 : 1); // 1 person: one photo per keychain (add each to the bag on its own)
// 1 person: every photo is its own portrait keychain, so each photo costs the 1-person price.
// Multiple people: one group keychain drawn from up to 4 photos, one price.
const portraitN = (st) => (st.people === 2 ? 1 : Math.max(1, st.photos?.length || st.photoCount || 0));
const portraitBase = (st) => (st.people === 2 ? PRICES.portraitTwo : PRICES.portrait * portraitN(st));
// A brush-stroke arrow like the one in the shop's ad: a tapered swoosh that curves down into a big head.
const PORTRAIT_ARROW = `<svg width="54" height="30" viewBox="0 0 54 30" style="margin:0 -6px 0 0;overflow:visible"><path d="M2 13.5C12 11 24 11.5 34 12.5l0 5C24 16.5 12 16.5 3 18z" fill="#E8141B"/><path d="M32 3 53 15 32 27z" fill="#E8141B"/></svg>`;
const inkOn = (hex) => (/^#(?:1|2|3)/i.test(hex) ? '#FFFFFF' : '#121212');
const portraitWho = (st) => (st.people === 2 ? 'multiple people' : '1 person');
const portrait = {
  id: 'portrait', title: 'Portrait keychain', tile: '#FFD3B0', stageClass: 'tall port', baseColor: (st) => (st.people === 2 ? '#1C1C1C' : '#FFFFFF'),
  icon: '<circle cx="12" cy="8" r="4"/><path d="M4 21c.5-4.6 3.8-7 8-7s7.5 2.4 8 7"/><path d="M12 1.5v2"/>',
  h1: 'Your face, as a keychain', lede: 'Send us a photo and we draw it as a full-colour cartoon keychain. Just you, or a few of you together.',
  from: tk(PRICES.portrait),
  nameField: null,
  init: (name) => ({ name, people: 1, photos: [], pages: 2, details: '', backOn: false, backText: '', ...NFC_INIT }),
  photoMax: (st) => portraitMax(st),
  back: (st) => backFace(st, inkOn(st.people === 2 ? '#1C1C1C' : '#FFFFFF'), { w: 140, mid: true }),
  // Multiple people takes up to 4 photos: switching to it keeps only the first 4.
  onSet(st, key) { if (key === 'people') st.photos = st.photos.slice(0, portraitMax(st)); },
  // Live preview: an example photo and an arrow on the left stay still (stageExtra), and the finished
  // keychain on the right turns like the other keychains.
  preview: (st, thumb = false) => { const art = (PORTRAIT_EX[st.people] || PORTRAIT_EX[1])[1]; return thumb
    ? `<img src="${art}" alt="Example portrait keychain" width="150" height="187" style="display:block" draggable="false">`
    : `<img src="${art}" alt="Example portrait keychain, drawn from the photo" width="176" height="220" style="display:block;margin-top:8px" draggable="false">`; },
  pvStyle: 'padding-left:118px',
  stageExtra: (st) => { const [ex, , w0, h] = PORTRAIT_EX[st.people] || PORTRAIT_EX[1], photo = st.photos?.[0] || ex, w = st.photos?.[0] ? 96 : w0; return `<div class="pt-ex" aria-hidden="true" style="position:absolute;left:10px;top:50%;transform:translateY(-46%);z-index:2;display:flex;align-items:center;pointer-events:none">
      <img src="${photo}" alt="" width="${w}" height="${h}" style="display:block;object-fit:cover;border-radius:6px;box-shadow:0 6px 14px rgba(20,20,20,.18)">
      ${PORTRAIT_ARROW}
    </div>${st.nfc ? nfcPhone(st, 'portrait', 'nfc-phone side', 'right:14px;top:50%;margin-top:-60px') : ''}`; },
  chips: (st) => ({ br: st.photos.length ? `${st.photos.length} photo${st.photos.length === 1 ? '' : 's'} added` : 'Example' }),
  options: (st) => `
    ${choice('people', st.people, [{ v: 1, label: '1 person', sub: tk(PRICES.portrait) }, { v: 2, label: 'Multiple people', sub: tk(PRICES.portraitTwo) }], 'grid2', 'How many people')}
    <div>
      <div class="field-head" style="margin-bottom:8px"><span class="label">Your photo${st.people === 2 ? 's' : ''}</span>${st.people === 2 ? `<span class="small muted">${st.photos.length}/${portraitMax(st)}</span>` : ''}</div>
      <div class="grid4">
        ${st.photos.map((u, i) => `<span class="upthumb"><label class="upswap" aria-label="Change photo ${i + 1}"><img src="${u}" alt="Photo ${i + 1}"><span class="upchg">Change</span><input type="file" accept="image/*" data-replace="${i}" style="position:absolute;width:1px;height:1px;opacity:0"></label><button type="button" class="upx" data-act="rmphoto" data-val="${i}" aria-label="Remove photo ${i + 1}">✕</button></span>`).join('')}
        ${st.photos.length < portraitMax(st) ? `<label style="position:relative;aspect-ratio:3/4;border-radius:10px;border:2px dashed #CFCEC7;display:flex;flex-direction:column;align-items:center;justify-content:center;cursor:pointer;font-size:12px;font-weight:600">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#121212" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>Add
          <input type="file" accept="image/*"${st.people === 2 ? ' multiple' : ''} data-photos style="position:absolute;width:1px;height:1px;opacity:0"></label>` : ''}
        ${st.photos.length > 1 ? `<button type="button" class="opt" data-act="clearphotos" style="aspect-ratio:3/4;font-size:12px">Remove all</button>` : ''}
      </div>
      <p class="small muted" style="margin:8px 0 0">A clear, front-facing photo works best${st.people === 2 ? '. Everyone can be in one photo, or add a photo for each person' : ''}. ${st.people === 2 ? 'Your photos are sent to us with your order, and we draw you all together on one keychain.' : `One photo per keychain. Want more? Add this one to the bag, then upload the next photo. Want everyone on one keychain? Choose Multiple people.`}</p>
    </div>
    <label class="stack" style="gap:4px"><span class="label">Anything we should add? <span class="muted" style="font-weight:400">(optional)</span></span>
      <input class="input" data-bind="details" maxlength="60" value="${esc(st.details || '')}" placeholder="e.g. Argentina jersey, glasses, pink flowers on the dress" autocomplete="off"></label>
    ${nfcOpt(st)}
    ${backOpt(st)}`,
  lines: (st) => [[st.people === 2 ? 'Portrait keychain · multiple people' : `Portrait keychain · ${portraitN(st)} photo${portraitN(st) === 1 ? '' : 's'} × ${tk(PRICES.portrait)}`, portraitBase(st)], ...nfcLine(st), ...backLine(st)],
  price: (st) => portraitBase(st) + nfcPrice(st) + backPrice(st),
  label: (st) => (st.people === 2 ? 'Portrait keychain · multiple people' : `Portrait keychain${portraitN(st) > 1 ? ` × ${portraitN(st)}` : ''} · 1 person`),
  spec: (st) => { const n = st.photos?.length || st.photoCount || 0; return `${n ? `${n} photo${n === 1 ? '' : 's'} chosen` : 'photo to send on WhatsApp'}${(st.details || '').trim() ? ` · "${st.details.trim()}"` : ''}${st.nfc ? ' · ' + nfcSpec(st) : ''}${backSpec(st)}`; },
  check: (st) => nfcCheck(st) || backCheck(st),
  facts: [['Full colour', 'drawn from your photo'], ['1 or more', 'people'], ['COD', 'bKash · Nagad']],
};

// ── 9. CUSTOM DESIGN (fixed price, designed by the shop from the customer's idea) ──
// Examples of custom keychains the shop has made: [picture, width, height, keychain edge colour, label].
const CUSTOM_EX = [
  ['photos/custom-cat.png', 250, 84, '#121212', 'Name with a cat'],
  ['photos/custom-house.png', 250, 105, '#121212', 'Family name with a house'],
  ['photos/custom-car.png', 176, 179, '#FFFFFF', 'Message for a driver'],
];
const CUSTOM_MAX = 3; // reference pictures a customer can add
const customEx = (st) => CUSTOM_EX[st.ex] || CUSTOM_EX[0];
const custom = {
  id: 'custom', title: 'Custom design', tile: '#FFB3DE', stageClass: 'tall cust', baseColor: (st) => customEx(st)[3],
  icon: '<path d="M12 3l1.8 4.6L18.5 9l-4.7 1.4L12 15l-1.8-4.6L5.5 9l4.7-1.4z"/><path d="M18.5 15.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/>',
  h1: 'Your idea, made into a keychain', lede: `Tell us what you want: names, a message, a pet, a car, your colours. We design it and print it for a fixed ${tk(PRICES.custom)}.`,
  from: tk(PRICES.custom),
  nameField: null,
  init: (name) => ({ name, ex: 0, idea: '', photos: [], pages: CUSTOM_MAX, backOn: false, backText: '', ...NFC_INIT }),
  stageExtra: (st) => (st.nfc ? nfcPhone(st, 'custom', 'nfc-phone side', 'right:14px;top:50%;margin-top:-60px') : ''),
  photoMax: () => CUSTOM_MAX,
  back: (st) => backFace(st, inkOn(customEx(st)[3]), { w: Math.min(200, customEx(st)[1] * .8), mid: true }),
  preview: (st, thumb = false) => { const [src, w, h, , label] = customEx(st), k = thumb ? .8 : 1;
    return `<img src="${src}" alt="Example custom keychain: ${esc(label.toLowerCase())}" width="${Math.round(w * k)}" height="${Math.round(h * k)}" style="display:block" draggable="false">`; },
  chips: (st) => ({ br: st.photos.length ? `${st.photos.length} picture${st.photos.length === 1 ? '' : 's'} added` : 'Example we made' }),
  options: (st) => `
    <div><p class="group-title">Examples we made · <span>tap to see each one</span></p>
      <div class="grid3">${CUSTOM_EX.map(([src, , , , label], i) => `<button type="button" class="opt" aria-pressed="${i === st.ex}" data-set="ex" data-val="${i}" data-num style="padding:8px 6px;gap:6px"><img src="${src}" alt="" style="display:block;width:100%;height:46px;object-fit:contain"><small>${esc(label)}</small></button>`).join('')}</div>
    </div>
    <label class="stack" style="gap:4px"><span class="label">Describe your design</span>
      <textarea class="input" data-bind="idea" rows="4" maxlength="300" placeholder="e.g. My name Adiba in pink with a small white cat, and a heart at the end" autocomplete="off">${esc(st.idea || '')}</textarea></label>
    <div>
      <div class="field-head" style="margin-bottom:8px"><span class="label">Pictures to copy from <span class="muted" style="font-weight:400">(optional)</span></span><span class="small muted">${st.photos.length}/${CUSTOM_MAX}</span></div>
      <div class="grid4">
        ${st.photos.map((u, i) => `<span class="upthumb"><label class="upswap" aria-label="Change picture ${i + 1}"><img src="${u}" alt="Picture ${i + 1}"><span class="upchg">Change</span><input type="file" accept="image/*" data-replace="${i}" style="position:absolute;width:1px;height:1px;opacity:0"></label><button type="button" class="upx" data-act="rmphoto" data-val="${i}" aria-label="Remove picture ${i + 1}">✕</button></span>`).join('')}
        ${st.photos.length < CUSTOM_MAX ? `<label style="position:relative;aspect-ratio:3/4;border-radius:10px;border:2px dashed #CFCEC7;display:flex;flex-direction:column;align-items:center;justify-content:center;cursor:pointer;font-size:12px;font-weight:600">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#121212" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>Add
          <input type="file" accept="image/*" multiple data-photos style="position:absolute;width:1px;height:1px;opacity:0"></label>` : ''}
        ${st.photos.length ? `<button type="button" class="opt" data-act="clearphotos" style="aspect-ratio:3/4;font-size:12px">Remove all</button>` : ''}
      </div>
      <p class="small muted" style="margin:8px 0 0">A design you like, a logo, a pet, a car… Pictures are sent to us with your order. We message you a preview before printing.</p>
    </div>
    ${nfcOpt(st)}
    ${backOpt(st)}`,
  lines: (st) => [['Custom design keychain', PRICES.custom], ...nfcLine(st), ...backLine(st)],
  price: (st) => PRICES.custom + nfcPrice(st) + backPrice(st),
  label: () => 'Custom design keychain',
  spec: (st) => { const n = st.photos?.length || st.photoCount || 0, idea = (st.idea || '').trim().replace(/\s+/g, ' ');
    return [idea ? `"${idea}"` : '', n ? `${n} picture${n === 1 ? '' : 's'} added` : ''].filter(Boolean).join(' · ') + (st.nfc ? ' · ' + nfcSpec(st) : '') + backSpec(st) || 'idea to send on WhatsApp'; },
  check: (st) => ((st.idea || '').trim() || st.photos.length ? nfcCheck(st) || backCheck(st) : 'Tell us what to make: describe your design or add a picture.'),
  facts: [['Your idea', 'we design it'], [tk(PRICES.custom), 'fixed price'], ['COD', 'bKash · Nagad']],
};

// ── 10. JERSEY KEYCHAIN ───────────────────────────────────
// A football shirt seen from the back, with a name and number, in a country's colours. Plain colours,
// stripes and panels only: no badges or logos. body = shirt, alt = stripes or panels, trim = collar and
// cuffs (trim2 = a second cuff band), ink = name and number.
const KITS = {
  argentina: { label: 'Argentina', body: 'white', alt: 'sky', trim: 'black', ink: 'black', pat: 'stripes' },
  brazil: { label: 'Brazil', body: 'yellow', trim: 'green', ink: 'green' },
  portugal: { label: 'Portugal', body: 'red', alt: 'green', trim: 'green', ink: 'white', pat: 'diag' },
  spain: { label: 'Spain', body: 'red', alt: 'yellow', trim: 'yellow', ink: 'yellow', pat: 'shoulder' },
  france: { label: 'France', body: 'navy', trim: 'white', trim2: 'red', ink: 'white' },
  england: { label: 'England', body: 'white', trim: 'navy', ink: 'navy', hem: true },
  norway: { label: 'Norway', body: 'red', alt: 'navy', trim: 'navy', ink: 'white', pat: 'sleeves' },
  germany: { label: 'Germany', body: 'white', trim: 'black', ink: 'black' },
  italy: { label: 'Italy', body: 'blue', trim: 'white', ink: 'white' },
  netherlands: { label: 'Netherlands', body: 'orange', trim: 'black', ink: 'black' },
  belgium: { label: 'Belgium', body: 'red', trim: 'black', ink: 'yellow' },
  croatia: { label: 'Croatia', body: 'white', alt: 'red', trim: 'red', ink: 'navy', pat: 'checks' },
  bangladesh: { label: 'Bangladesh', body: 'green', trim: 'red', ink: 'white' },
  japan: { label: 'Japan', body: 'blue', trim: 'white', ink: 'white' },
  mexico: { label: 'Mexico', body: 'green', trim: 'white', ink: 'white' },
  usa: { label: 'USA', body: 'white', trim: 'navy', trim2: 'red', ink: 'navy' },
  uruguay: { label: 'Uruguay', body: 'sky', trim: 'black', ink: 'black' },
  colombia: { label: 'Colombia', body: 'yellow', trim: 'navy', ink: 'navy' },
  morocco: { label: 'Morocco', body: 'red', trim: 'green', ink: 'white' },
  saudi: { label: 'Saudi Arabia', body: 'white', trim: 'green', ink: 'green' },
  // Clubs: the same plain colours, stripes and panels, still no badges or logos.
  barcelona: { label: 'Barcelona', club: true, body: 'blue', alt: 'red', trim: 'red', ink: 'yellow', pat: 'stripes' },
  realmadrid: { label: 'Real Madrid', club: true, body: 'white', trim: 'oak', ink: 'black' },
  atletico: { label: 'Atlético Madrid', club: true, body: 'white', alt: 'red', trim: 'navy', ink: 'navy', pat: 'stripes' },
  bayern: { label: 'Bayern', club: true, body: 'red', trim: 'white', ink: 'white' },
  dortmund: { label: 'Dortmund', club: true, body: 'yellow', trim: 'black', ink: 'black' },
  leverkusen: { label: 'Leverkusen', club: true, body: 'black', trim: 'red', ink: 'white' },
  alhilal: { label: 'Al Hilal', club: true, body: 'blue', trim: 'white', ink: 'white' },
  alnassr: { label: 'Al Nassr', club: true, body: 'yellow', trim: 'navy', ink: 'navy' },
  inter: { label: 'Inter', club: true, body: 'blue', alt: 'black', trim: 'black', ink: 'white', pat: 'stripes' },
  acmilan: { label: 'AC Milan', club: true, body: 'red', alt: 'black', trim: 'black', ink: 'white', pat: 'stripes' },
  napoli: { label: 'Napoli', club: true, body: 'sky', trim: 'navy', ink: 'navy' },
  manutd: { label: 'Man United', club: true, body: 'red', trim: 'black', ink: 'white' },
  mancity: { label: 'Man City', club: true, body: 'sky', trim: 'navy', ink: 'navy' },
  liverpool: { label: 'Liverpool', club: true, body: 'red', trim: 'white', ink: 'white' },
  arsenal: { label: 'Arsenal', club: true, body: 'red', alt: 'white', trim: 'white', ink: 'white', pat: 'sleeves' },
  chelsea: { label: 'Chelsea', club: true, body: 'blue', trim: 'white', ink: 'white' },
  tottenham: { label: 'Tottenham', club: true, body: 'white', trim: 'navy', ink: 'navy' },
};
const KIT_KEYS = ['body', 'alt', 'trim', 'trim2', 'ink'];
const kitOf = (st) => KITS[st.kit] || KITS.argentina;
// Which list the team picker shows: the one the customer switched to, else the one their team is in.
const jerseyGroup = (st) => st.group || (kitOf(st).club ? 'club' : 'national');
// Has the customer changed any colour from the country's own?
const kitChanged = (st) => KIT_KEYS.some((k) => (st[k] || '') !== (kitOf(st)[k] || ''));
// Filament colours the jersey uses: 2 colours is the base price, 3 or 4 cost more. The Argentina jersey in its
// own colours (white, sky blue, black) is the exception and stays at the base price.
const jerseyColors = (st) => new Set([st.body, st.alt, st.trim, st.trim2, st.ink].filter(Boolean)).size;
const jerseyPrice = (st) => (jerseyColors(st) <= 2 || (st.kit === 'argentina' && !kitChanged(st)) ? PRICES.jersey : PRICES.jersey4);
const jerseyNum = (st) => String(st.num ?? '').replace(/\D/g, '').slice(0, 2);
const jerseyName = (st) => plainName(st.name).toUpperCase();
// Shapes traced from the shop's print file (MASUM-10-90mm.3mf: 88.6 × 90 mm), on a 200-wide grid with y going down.
// SHIRT is the base outline and HOLE the ring hole; STRIPES, SLEEVES, COLLAR and CUFFS are the coloured parts.
const JS = {
  SHIRT: 'M107.7 1.6L105.1 0.5L103.9 0.3L100.6 0L97.5 0.4L95.9 0.8L93 1.9L91.8 2.7L89.8 4.4L87.5 7.5L85.6 11.6L83.6 17.5L82.3 19.5L78.8 21.2L71.4 25.6L55.1 31.1L46.4 34.7L41.4 37.3L37.4 40L34.3 42.7L30.3 47.2L22.8 56.4L18 62.7L10.9 72.4L2.9 84L0.8 87L0.1 88.9L0 89.8L0.2 90.6L1.2 92L27.7 112.4L29 113.1L30.6 113.1L32 112.4L36.4 107.1L41.5 101.6L39.6 117L37.2 133.8L33.2 159.6L28.9 183.6L29 186.2L29.7 187.7L31.3 189.1L38.6 192.6L43.9 194.8L49.3 196.6L54.8 198.2L60.4 199.5L67 200.8L73.8 201.7L80.6 202.4L88.5 202.9L96.6 203.1L105.5 203.1L113.4 202.8L125.3 201.9L132.2 201L138 200L144.7 198.6L150.3 197.1L155.8 195.4L161.1 193.3L168.7 189.8L170.7 188.6L171.7 187.6L172.3 186.5L172.6 185.2L172.5 183.9L168.7 163.9L165 141.7L161.6 119.6L159.3 101.6L169.6 112.2L170.8 113L172 113L173.3 112.3L198.1 92.5L199.4 91.2L200 89.9L199.9 88.6L199.4 87.4L185.9 68.6L172.1 49.9L166.8 43L164.9 41.2L160.7 37.9L154.7 34.6L146.9 31.5L130 25.6L121.5 20.4L119.7 19.6L118.4 19.3L115.6 11.7L113.1 6.8L111.3 4.4L110.2 3.3Z',
  HOLE: 'M104.1 8.4L102.8 7.8L101.4 7.6L99.9 7.6L98.5 7.9L97.2 8.5L96 9.3L95.1 10.3L94.3 11.5L93.8 12.9L93.5 14.3L93.5 15.7L93.8 17.1L94.4 18.4L95.2 19.6L96.3 20.6L97.5 21.4L98.8 21.9L100.2 22.1L101.6 22.1L103 21.8L104.3 21.2L105.5 20.4L106.5 19.4L107.3 18.2L107.8 16.8L108.1 15.4L108 14L107.7 12.6L107.1 11.3L106.3 10.1L105.3 9.1Z',
  STRIPES: 'M34.8 42.2L38.7 39L44.3 35.7L50.6 32.9L62.4 28.6L60.9 199.6L52 197.5L46.6 195.7L41.2 193.7L36.9 191.8L31.3 189.1L29.7 187.7L29 186.2L28.9 183.6L33.2 159.6L37.2 133.8L40.6 109L41.5 101.6L41.3 101.9L42.1 99.5L41.7 84.5L40.9 73.5L39.4 62.4L37.4 52ZM160.2 102.4L159.3 101.6L161.6 119.6L163.2 130.4L168.7 163.9L172.5 183.9L172.5 185.8L171.7 187.6L169.8 189.2L161.1 193.3L155.8 195.4L150.3 197.1L140.3 199.6L138.8 28.7L150.9 33L157.8 36.2L162.9 39.5L166.3 42.5L164.3 50.1L162.8 57.2L160.7 70.2L159.6 83.2L159.2 99.5ZM113.4 202.8L115.1 202.7L113.9 35.6L87 35.6L86.3 202.8L88.5 202.9L101.6 203.1Z',
  SLEEVES: 'M162.3 59.8L164 51.4L166.3 42.5L172.1 49.9L178.4 58.3L199.4 87.4L199.9 88.6L200 89.9L199.4 91.2L198.1 92.5L173.3 112.3L172 113L170.8 113L169.6 112.2L160.2 102.4L159.2 99.5L159.2 96.9L159.4 86.5L160 77.4L161 68.3ZM32 112.4L30.6 113.1L29.8 113.2L29 113.1L27.7 112.4L1.2 92L0.2 90.6L0 89.8L0.1 88.9L0.8 87L2.9 84L10.9 72.4L18 62.7L27.8 50.2L34.8 42.2L37.5 52.7L39.5 63.1L40.7 71.5L41.5 80.6L41.9 89.7L42.1 99.5L41.3 101.9L36.4 107.1Z',
  COLLAR: 'M81.6 33.9L79.9 32.6L78.5 32L75.7 29.9L74.7 28.9L73.5 28.5L72.6 27.1L71.6 26L71.5 25.6L81.3 20L82.6 20.1L83.3 21L85.8 23.2L87.5 24.5L90.8 26.4L93.4 27.4L95.4 28L99.2 28.6L103.4 28.4L107.7 27.5L111.1 26L113.7 24.4L117.7 21.2L118.7 19.8L119.3 19.6L119.8 19.6L121.5 20.4L129.2 25.1L127.6 27.7L126.7 28.1L122.2 32L118.4 34.4L113.9 36.6L108.4 38.3L102.2 39L97.7 38.9L94.4 38.6L89.2 37.3L85.9 36Z',
  CUFFS: 'M32 112.4L30.6 113.1L29.8 113.2L29 113.1L27.7 112.4L1.2 92L0.4 91L0.1 90.2L0.1 88.9L0.8 87L4.3 81.9L36.9 106.4L36.9 106.6ZM171.4 113.1L170.3 112.7L169.6 112.2L163.6 106L163.7 105.5L195 81.2L199.4 87.4L200 89.3L199.8 90.5L199.4 91.2L198.1 92.5L173.3 112.3L172.5 112.8Z',
};
let jUid = 0;
// Name and number, in the same places as the print file: the name 66–86 down, the number 91–153.
const jerseyText = (st) => { const name = jerseyName(st), ns = Math.min(27, 100 / Math.max(name.length, 4) / .62);
  return { name, ns, ny: 85.6 - (27 - ns) * .25, num: jerseyNum(st), nameFont: `'Fredoka',${BN},sans-serif`, numFont: `'Oswald',sans-serif` }; };
// Flat print picture, like the name keychain's: shapes drawn as an image, then the name and number written on it
// with the page's own fonts (an SVG drawn as an image can't use web fonts). 90 mm tall, 3000 px on the long side.
export async function jerseyJPG(st) {
  const L = 3000, m = Math.round(L * .08), k = (L - 2 * m) / 204, W = Math.round(200 * k), H = Math.round(204 * k), t = jerseyText(st);
  await Promise.all([document.fonts.load(`700 40px ${t.nameFont}`, t.name || 'A'), document.fonts.load(`700 40px ${t.numFont}`, t.num || '1')]);
  const url = URL.createObjectURL(new Blob([jerseySVG(st, 200, false).replace(/width="200" height="\d+"/, `xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"`)], { type: 'image/svg+xml' }));
  try {
    const img = new Image(); img.src = url; await img.decode();
    const c = Object.assign(document.createElement('canvas'), { width: W + 2 * m, height: H + 2 * m }), g = c.getContext('2d');
    g.fillStyle = ['white', 'bone'].includes(st.body) ? '#D9D9D9' : '#FFFFFF'; g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, m, m, W, H);
    g.translate(m, m); g.scale(k, k); g.fillStyle = C(st.ink); g.textAlign = 'center';
    if (t.name) { g.font = `700 ${t.ns}px ${t.nameFont}`; g.fillText(t.name, 100, t.ny); }
    if (t.num) { g.font = `700 77px ${t.numFont}`; if ('letterSpacing' in g) g.letterSpacing = '-1px'; g.fillText(t.num, 100, 152.5); }
    const blob = await new Promise((done) => c.toBlob(done, 'image/jpeg', 1));
    if (!blob) throw new Error('Could not make the picture. Try again.');
    const colors = [...new Set([st.body, st.alt, st.trim, st.trim2, st.ink].filter(Boolean))].map(N);
    return { blob, w: 88.6, h: 90, colors, thin: false };
  } finally { URL.revokeObjectURL(url); }
}
function jerseySVG(st, size = 200, text = true) {
  const id = `js${(jUid++).toString(36)}`, body = C(st.body), alt = C(st.alt || st.body), trim = C(st.trim), ink = C(st.ink), pat = kitOf(st).pat;
  let art = '';
  if (pat === 'stripes') art = `<path fill="${alt}" d="${JS.STRIPES}"/>`;
  else if (pat === 'diag') art = `<path fill="${alt}" d="M0 118L185 204L0 204Z"/>`;
  else if (pat === 'sleeves') art = `<path fill="${alt}" d="${JS.SLEEVES}"/>`;
  else if (pat === 'shoulder') art = `<g stroke="${alt}" stroke-width="6" fill="none"><path d="M74 27L40 39"/><path d="M126 27L160 39"/></g>`;
  else if (pat === 'checks') art = `<defs><pattern id="${id}c" width="26" height="26" patternUnits="userSpaceOnUse" x="9" y="22"><rect width="13" height="13" fill="${alt}"/><rect x="13" y="13" width="13" height="13" fill="${alt}"/></pattern></defs><rect y="22" width="200" height="190" fill="url(#${id}c)"/>`;
  // A second cuff colour (France, USA) is the outer half of each cuff.
  const cuffs = `<path fill="${st.trim2 ? C(st.trim2) : trim}" d="${JS.CUFFS}"/>${st.trim2 ? `<g clip-path="url(#${id}k)" stroke="${trim}" stroke-width="9"><path d="M1.2 92L27.7 112.4"/><path d="M198.1 92.5L173.3 112.3"/></g>` : ''}`;
  const t = jerseyText(st);
  const words = text ? `<g fill="${ink}" text-anchor="middle">
      ${t.name ? `<text x="100" y="${t.ny}" font-size="${t.ns.toFixed(1)}" style="font-family:${t.nameFont};font-weight:700">${esc(t.name)}</text>` : ''}
      ${t.num ? `<text x="100" y="152.5" font-size="77" letter-spacing="-1" style="font-family:${t.numFont};font-weight:700">${esc(t.num)}</text>` : ''}</g>` : '';
  return `<svg width="${size}" height="${Math.round(size * 1.02)}" viewBox="0 0 200 204" aria-hidden="true" style="display:block;overflow:visible">
    <defs><clipPath id="${id}"><path d="${JS.SHIRT}${JS.HOLE}" clip-rule="evenodd"/></clipPath><clipPath id="${id}k"><path d="${JS.CUFFS}"/></clipPath><clipPath id="${id}h"><rect y="183" width="200" height="30"/></clipPath></defs>
    <g clip-path="url(#${id})"><rect width="200" height="204" fill="${body}"/>${art}${cuffs}
      <path fill="${trim}" d="${JS.COLLAR}"/>
      ${kitOf(st).hem ? `<path d="${JS.SHIRT}" clip-path="url(#${id}h)" fill="none" stroke="${trim}" stroke-width="14"/>` : ''}
      ${words}</g>
    <path d="${JS.SHIRT}${JS.HOLE}" fill="none" stroke="rgba(20,20,20,.22)" stroke-width="${size < 80 ? 3 : 1.2}"/></svg>`;
}
const jersey = {
  id: 'jersey', baseColor: (st) => C(st.body), thumbScale: .3, stageClass: 'tall fit-jersey', tiltX: 8, title: 'Jersey keychain', tile: '#7CCCF7',
  icon: '<path d="M8 3 3 6l2 4 2-1v12h10V9l2 1 2-4-5-3c-.5 1.5-2 2.5-4 2.5S8.5 4.5 8 3z"/>',
  h1: 'Your name on your team’s jersey', lede: 'Pick your country or club, then add your name and number. Printed in the team colours.',
  from: tk(charm(PRICES.jersey)),
  nameField: { label: 'Name on the jersey', max: 12, placeholder: 'Type a name' },
  init: (name) => ({ name, num: '10', kit: 'argentina', ...Object.fromEntries(KIT_KEYS.map((k) => [k, KITS.argentina[k] || ''])) }),
  preview(st) {
    return `<div class="tilt" style="position:relative;display:flex;flex-direction:column;align-items:center;margin-top:4px">
      <div style="margin-bottom:-38px;position:relative;z-index:3">${RING}</div>
      <div style="filter:${soft(C(st.body))}">${jerseySVG(st, 210)}</div></div>`;
  },
  onSet(st, key) { if (key === 'kit') for (const k of KIT_KEYS) st[k] = kitOf(st)[k] || ''; },
  // Digits only: the box is cleaned in place so typing keeps its focus.
  onBind(st, key) { if (key === 'num') { const n = jerseyNum(st); if (n !== st.num) { st.num = n; const el = typeof document !== 'undefined' && document.querySelector('[data-bind="num"]'); if (el) el.value = n; } } },
  chips: () => ({ bl: '≈ 5.5 × 5.5 cm' }),
  options: (st) => `
    <label class="stack" style="gap:4px"><span class="group-title" style="margin:0">Number</span>
      <input class="input" data-bind="num" inputmode="numeric" maxlength="2" value="${esc(jerseyNum(st))}" placeholder="10" autocomplete="off" style="max-width:120px"></label>
    <div class="stack" style="gap:10px"><p class="group-title" style="margin:0">Team</p>
      <div class="segpick" role="group" aria-label="National teams or clubs">${[['national', 'National teams'], ['club', 'Clubs']].map(([v, l]) => `<button type="button" data-set="group" data-val="${v}" aria-pressed="${jerseyGroup(st) === v}">${l}</button>`).join('')}</div>
      <div class="kitgrid">${Object.entries(KITS).filter(([, k]) => !!k.club === (jerseyGroup(st) === 'club')).map(([v, k]) => `<button type="button" class="opt kit" aria-pressed="${st.kit === v}" data-set="kit" data-val="${v}">${jerseySVG({ kit: v, ...k }, 46, false)}<small>${k.label}</small></button>`).join('')}</div></div>
    <p class="small muted" style="margin:-4px 0 0">2 colours ${tk(charm(PRICES.jersey))} · 3–4 colours ${tk(charm(PRICES.jersey4))} · Argentina ${tk(charm(PRICES.jersey))}. This one has ${jerseyColors(st)} colours.</p>
    ${swatches('body', st.body, 'Shirt')}
    ${st.alt ? swatches('alt', st.alt, kitOf(st).pat === 'stripes' ? 'Stripes' : 'Panels') : ''}
    ${swatches('trim', st.trim, 'Collar &amp; cuffs')}
    ${swatches('ink', st.ink, 'Name &amp; number')}`,
  lines: (st) => [[`Jersey keychain · ${jerseyColors(st)} colours`, jerseyPrice(st)]],
  price: (st) => jerseyPrice(st),
  label: (st) => `Jersey keychain · ${[jerseyName(st), jerseyNum(st)].filter(Boolean).join(' ')}`,
  spec: (st) => `${kitOf(st).label} jersey${kitChanged(st) ? ` (own colours: ${N(st.body)} shirt${st.alt ? ` · ${N(st.alt)} ${kitOf(st).pat === 'stripes' ? 'stripes' : 'panels'}` : ''} · ${N(st.trim)} trim · ${N(st.ink)} letters)` : ''}${jerseyNum(st) ? ` · number ${jerseyNum(st)}` : ''}`,
  check: (st) => (!jerseyName(st) && !jerseyNum(st) ? 'Type a name or a number for the jersey.' : ''),
  facts: [[String(Object.keys(KITS).length), 'teams'], ['2–3 days', 'printing'], ['COD', 'bKash · Nagad']],
};

export const PRODUCTS = { jersey, clicker, name: nameKey, plate, doriee, book, portrait, custom, bag, nfc };
// Every product's price goes through charm(), and the breakdown shows the cut as its own line.
for (const p of Object.values(PRODUCTS)) {
  const full = p.price.bind(p), parts = p.lines.bind(p);
  p.price = (st) => charm(full(st));
  p.lines = (st) => { const n = full(st), cut = n - charm(n); return cut ? [...parts(st), ['Special price', -cut]] : parts(st); };
}
// The backpack keyring stays in PRODUCTS so old orders and design links still open, but it isn't listed.
// Products listed in the shop. The rest (plate, doriee, book, nfc, bag) stay in PRODUCTS so their links and old bags still work.
export const ORDER = ['name', 'clicker', 'jersey', 'custom', 'portrait', 'doriee', 'book', 'plate', 'nfc', 'bag'];
// Product photo on each shop card.
export const CARD_IMG = { jersey: 'assets/cards/jersey.jpg', name: 'assets/cards/name.jpg', clicker: 'assets/cards/clicker.jpg', custom: 'assets/cards/custom.jpg?v=2', portrait: 'assets/cards/portrait.jpg', nfc: 'assets/cards/nfc.jpg', doriee: 'assets/cards/doriee.jpg', plate: 'assets/cards/plate.jpg', bag: 'assets/cards/bag.jpg', book: 'assets/cards/book.jpg' };
export { SHOP };
