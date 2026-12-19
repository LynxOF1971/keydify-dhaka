// A picture of an item exactly as the bag shows it: the same preview HTML, the site's CSS and the fonts it
// uses, drawn through an SVG into a PNG. The memo uses these so its items match the bag, on screen, in the
// saved image and in the Drive PDF.
import { PRODUCTS } from './products.js?v=20261215-103';

const dataUrl = (blob) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(blob); });
const fetchData = (u) => fetch(u).then((r) => { if (!r.ok) throw new Error(r.status); return r.blob(); }).then(dataUrl);

// Every @font-face the site has (Google Fonts and the shop's own fonts), each with its family and file
// addresses. Only faces whose family is used get their files read and put inside the picture.
let facesP;
const faces = () => (facesP ||= (async () => {
  const sheets = [];
  const g = document.querySelector('link[href*="fonts.googleapis.com"]');
  if (g) sheets.push(fetch(g.href).then((r) => r.text()).then((css) => ({ css, base: g.href })).catch(() => null));
  const own = new URL('./styles.css', import.meta.url).href;
  sheets.push(fetch(own).then((r) => r.text()).then((css) => ({ css, base: own })).catch(() => null));
  const out = { faces: [], rest: '' };
  for (const sh of await Promise.all(sheets)) {
    if (!sh) continue;
    // Google splits each font into alphabets; keep Latin and Bangla only.
    const re = /(\/\*\s*([\w-]+)\s*\*\/\s*)?@font-face\s*{([^}]*)}/g;
    for (const m of sh.css.matchAll(re)) {
      if (m[2] && !['latin', 'bengali'].includes(m[2])) continue;
      const fam = (m[3].match(/font-family:\s*['"]?([^;'"]+)/) || [])[1];
      if (fam) out.faces.push({ fam, body: m[3], base: sh.base });
    }
    if (sh.base === own) out.rest = sh.css.replace(/@font-face\s*{[^}]*}/g, '');
  }
  return out;
})());
const fontCache = {};
async function fontCSS(html) {
  const { faces: list } = await faces();
  const used = list.filter((f) => html.includes(f.fam));
  const rules = await Promise.all(used.map(async (f) => {
    let body = f.body;
    for (const [, u] of body.matchAll(/url\(['"]?([^'")]+)['"]?\)/g)) {
      const abs = new URL(u, f.base).href;
      try { body = body.replace(u, await (fontCache[abs] ||= fetchData(abs))); } catch { return ''; }
    }
    return `@font-face{${body}}`;
  }));
  return rules.join('');
}

// The bag's thumbnail box: 104 × 80, the stage colour, the preview shrunk by the product's thumbScale.
export async function itemSnap(pid, st, scale = 3) {
  const p = PRODUCTS[pid]; if (!p) return '';
  const W = 104, H = 80;
  const inner = `<div style="width:${W}px;height:${H}px;background:#E7E6E0;display:flex;align-items:center;justify-content:center;overflow:hidden">
    <div class="mini" style="transform:scale(${p.thumbScale || .42});transform-origin:center;flex:none;display:flex;align-items:center;justify-content:center">${p.preview(st, true)}</div></div>`;
  const { rest } = await faces();
  const css = (await fontCSS(inner)) + rest;
  const holder = document.createElement('div');
  holder.innerHTML = `<div class="snap-root" style="width:${W}px;height:${H}px"><style>${css}</style>${inner}</div>`;
  // Pictures inside the preview (rare) must be data URLs too.
  await Promise.all([...holder.querySelectorAll('img')].map(async (im) => { if (!im.src.startsWith('data:')) im.src = await fetchData(im.src).catch(() => ''); }));
  const xhtml = new XMLSerializer().serializeToString(holder.firstElementChild);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W * scale}" height="${H * scale}" viewBox="0 0 ${W} ${H}"><foreignObject width="${W}" height="${H}">${xhtml}</foreignObject></svg>`;
  const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  await img.decode();
  // Fonts inside an SVG picture load a moment after it decodes; draw after a short wait.
  await new Promise((r) => setTimeout(r, 60));
  const c = Object.assign(document.createElement('canvas'), { width: W * scale, height: H * scale });
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/png');
}
