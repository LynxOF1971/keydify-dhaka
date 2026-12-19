// Turns a name, NFC, number plate or backpack keychain order into a flat, top-down picture of the print: solid filament
// colours, one backing, one ring hole, no shading. Shapes are worked out in real millimetres.
// Loaded only when someone presses "Download JPG" on the order design page.
import * as hb from './vendor/hb.js';
import Clip from './vendor/clipper.js';
import { KIT } from './products.js?v=20261215-102';

const { F, C, N, SHAPES, PLATFORM_ICON, PLATFORM_SOLID, NFC_WAVES, LIGHT, fit, SYMBOLS, symsOf, plainName } = KIT;

// Print rules, in mm (0.4 mm nozzle).
const HOLE_R = 2.25, TAB_R = 5;          // 4.5 mm hole with 2.75 mm of plastic around it
const MIN_LINE = 1;                      // thinnest line we aim for in icons
const PRINT_LINE = .6;                   // a letter's hairline thinner than this is thickened to it
const MAX_LETTER_H = 22;                 // keeps very short names from getting huge
const NFC_TAG_W = 85, NFC_SHAPE_SCALE = .3; // default sizes of the NFC keychains
const PLATE_W = 80, BAG_W = 60;          // "≈ 8 × 3.5 cm" and "≈ 6 × 7 cm" on the shop page

// ── polygons (Clipper works in whole numbers, so 1 mm = 10000) ──
const K = 10000, { ClipType: CT, PolyFillType: PF, JoinType: JT, EndType: ET, PolyType: PT } = Clip;
const toInt = (polys) => polys.map((p) => p.map(([x, y]) => ({ X: Math.round(x * K), Y: Math.round(y * K) })));
const bool = (type, a, b = [], fill = PF.pftNonZero) => {
  const c = new Clip.Clipper(), out = new Clip.Paths();
  c.AddPaths(a, PT.ptSubject, true);
  if (b.length) c.AddPaths(b, PT.ptClip, true);
  c.Execute(type, out, fill, fill);
  return out;
};
const union = (...sets) => bool(CT.ctUnion, sets.flat());
const minus = (a, b) => bool(CT.ctDifference, a, b);
const within = (a, b) => bool(CT.ctIntersection, a, b);
const offset = (paths, mm, end = ET.etClosedPolygon) => {
  const o = new Clip.ClipperOffset(2, .01 * K), out = new Clip.Paths();
  // Tiny edges make Clipper's offset throw out stray spikes, so tidy the outline first.
  o.AddPaths(end === ET.etClosedPolygon ? Clip.Clipper.CleanPolygons(paths, .003 * K) : paths, JT.jtRound, end);
  o.Execute(out, mm * K);
  return out;
};
const areaOf = (p) => p.reduce((s, q) => s + Clip.Clipper.Area(q), 0) / K / K;
const outers = (p) => p.filter((q) => Clip.Clipper.Area(q) > 0);
const bounds = (p) => {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const q of p) for (const { X, Y } of q) { x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y); }
  return { x0: x0 / K, y0: y0 / K, x1: x1 / K, y1: y1 / K, w: (x1 - x0) / K, h: (y1 - y0) / K, cx: (x0 + x1) / 2 / K, cy: (y0 + y1) / 2 / K };
};
const circle = (x, y, r, n = 128) => toInt([Array.from({ length: n }, (_, i) => [x + r * Math.cos(i / n * 2 * Math.PI), y + r * Math.sin(i / n * 2 * Math.PI)])]);
const box = (x, y, w, h, r = 0) => {
  r = Math.min(r, w / 2, h / 2);
  if (!r) return toInt([[[x, y], [x + w, y], [x + w, y + h], [x, y + h]]]);
  const pts = [];
  [[x + w - r, y + h - r, 0], [x + r, y + h - r, 1], [x + r, y + r, 2], [x + w - r, y + r, 3]].forEach(([cx, cy, q]) => {
    for (let i = 0; i <= 24; i++) { const a = (q + i / 24) * Math.PI / 2; pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
  });
  return toInt([pts]);
};

// ── SVG path data → points ──
const ARGS = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };
function flatten(d, steps = 16) {
  const toks = d.match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/g) || [], subs = [];
  let i = 0, cmd = '', x = 0, y = 0, sx = 0, sy = 0, px = 0, py = 0, cur = null;
  const to = (nx, ny) => { if (!cur) { cur = { pts: [[x, y]], closed: false }; subs.push(cur); } cur.pts.push([nx, ny]); x = nx; y = ny; };
  const cubic = (x1, y1, x2, y2, ex, ey) => {
    const bx = x, by = y;
    for (let k = 1; k <= steps; k++) { const t = k / steps, u = 1 - t; to(u * u * u * bx + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * ex, u * u * u * by + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * ey); }
  };
  while (i < toks.length) {
    if (/[a-zA-Z]/.test(toks[i])) cmd = toks[i++];
    const U = cmd.toUpperCase(), rel = cmd !== U, a = toks.slice(i, i += ARGS[U]).map(Number), ox = rel ? x : 0, oy = rel ? y : 0;
    if (U === 'Z') { if (cur) cur.closed = true; cur = null; x = sx; y = sy; continue; }
    if (U === 'M') { x = sx = a[0] + ox; y = sy = a[1] + oy; cur = null; cmd = rel ? 'l' : 'L'; px = x; py = y; continue; }
    if (U === 'L') to(a[0] + ox, a[1] + oy);
    else if (U === 'H') to(a[0] + ox, y);
    else if (U === 'V') to(x, a[0] + oy);
    else if (U === 'C') { cubic(a[0] + ox, a[1] + oy, a[2] + ox, a[3] + oy, a[4] + ox, a[5] + oy); px = a[2] + ox; py = a[3] + oy; continue; }
    else if (U === 'S') { const bx = 2 * x - px, by = 2 * y - py; cubic(bx, by, a[0] + ox, a[1] + oy, a[2] + ox, a[3] + oy); px = a[0] + ox; py = a[1] + oy; continue; }
    else if (U === 'Q' || U === 'T') {
      const qx = U === 'Q' ? a[0] + ox : 2 * x - px, qy = U === 'Q' ? a[1] + oy : 2 * y - py, [ex, ey] = a.slice(-2), X = ex + ox, Y = ey + oy;
      cubic(x + 2 / 3 * (qx - x), y + 2 / 3 * (qy - y), X + 2 / 3 * (qx - X), Y + 2 / 3 * (qy - Y), X, Y); px = qx; py = qy; continue;
    } else if (U === 'A') arc(a, ox, oy);
    px = x; py = y;
  }
  // Endpoint → centre arc conversion from the SVG spec.
  function arc([rx, ry, rot, large, sweep, ex, ey], ox, oy) {
    const X = ex + ox, Y = ey + oy, ph = rot * Math.PI / 180, c = Math.cos(ph), s = Math.sin(ph), dx = (x - X) / 2, dy = (y - Y) / 2;
    const u = c * dx + s * dy, v = -s * dx + c * dy, l = (u / rx) ** 2 + (v / ry) ** 2;
    if (l > 1) { rx *= Math.sqrt(l); ry *= Math.sqrt(l); }
    const q = Math.sqrt(Math.max(0, (rx * rx * ry * ry - rx * rx * v * v - ry * ry * u * u) / (rx * rx * v * v + ry * ry * u * u))) * (large === sweep ? -1 : 1);
    const cu = q * rx * v / ry, cv = -q * ry * u / rx, cx = c * cu - s * cv + (x + X) / 2, cy = s * cu + c * cv + (y + Y) / 2;
    const t0 = Math.atan2((v - cv) / ry, (u - cu) / rx); let dt = Math.atan2((-v - cv) / ry, (-u - cu) / rx) - t0;
    if (sweep && dt < 0) dt += 2 * Math.PI; if (!sweep && dt > 0) dt -= 2 * Math.PI;
    for (let k = 1, n = 48; k <= n; k++) { const t = t0 + dt * k / n; to(cx + c * rx * Math.cos(t) - s * ry * Math.sin(t), cy + s * rx * Math.cos(t) + c * ry * Math.sin(t)); }
  }
  return subs.filter((p) => p.pts.length > 1);
}
// Icon markup (24×24 grid) → solid shapes. `line` is the stroke width in mm, 0 means filled.
function icon(markup, x, y, size, line) {
  const k = size / 24, out = [], num = (t, n) => Number((t.match(new RegExp(`\\s${n}="([^"]+)"`)) || [])[1] || 0);
  for (const t of markup.match(/<(path|rect|circle)[^>]*>/g) || []) {
    let subs;
    if (t.startsWith('<path')) subs = flatten(t.match(/\sd="([^"]+)"/)[1]).map((s) => ({ closed: s.closed, p: toInt([s.pts.map(([a, b]) => [x + a * k, y + b * k])]) }));
    else if (t.startsWith('<rect')) subs = [{ closed: true, p: box(x + num(t, 'x') * k, y + num(t, 'y') * k, num(t, 'width') * k, num(t, 'height') * k, num(t, 'rx') * k) }];
    else {
      const r = num(t, 'r'), dot = line && r < 1; // a dot prints as a solid circle, kept clear of the lines around it
      const c = circle(x + num(t, 'cx') * k, y + num(t, 'cy') * k, (dot ? 1.2 : r) * k);
      if (dot) { out.push(...c); continue; }
      subs = [{ closed: true, p: c }];
    }
    for (const s of subs) out.push(...(line ? offset(s.p, line / 2, s.closed ? ET.etClosedLine : ET.etOpenRound) : s.p));
  }
  return union(out);
}

// A Clicky symbol (24×24 grid) → solid shapes at x, y, `size` mm wide. Details drawn in the key
// colour (a cat's eyes, the flower's centre) become holes, so the base shows through.
function symbol(ch, x, y, size) {
  const k = size / 24, ink = [], holes = [], stack = [{ fill: 'INK', stroke: 'none', sw: 0, rot: [] }];
  const attr = (t, n) => (t.match(new RegExp(`\\s${n}="([^"]+)"`)) || [])[1];
  const rotOf = (t) => { const m = (attr(t, 'transform') || '').match(/rotate\(([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\)/); return m ? [m.slice(1).map(Number)] : []; };
  const turn = (pts, rots) => pts.map(([px, py]) => {
    for (let i = rots.length - 1; i >= 0; i--) { const [a, cx, cy] = rots[i], r = a * Math.PI / 180, dx = px - cx, dy = py - cy; px = cx + dx * Math.cos(r) - dy * Math.sin(r); py = cy + dx * Math.sin(r) + dy * Math.cos(r); }
    return [x + px * k, y + py * k];
  });
  const ring = (cx, cy, rx, ry, n = 96) => Array.from({ length: n }, (_, i) => [cx + rx * Math.cos(i / n * 2 * Math.PI), cy + ry * Math.sin(i / n * 2 * Math.PI)]);
  for (const t of SYMBOLS[ch].svg('INK', 'HOLE').match(/<\/?[a-z]+[^>]*>/g) || []) {
    const top = stack.at(-1);
    if (t.startsWith('</g')) { stack.pop(); continue; }
    const own = { fill: attr(t, 'fill') ?? top.fill, stroke: attr(t, 'stroke') ?? top.stroke, sw: Number(attr(t, 'stroke-width') ?? top.sw), rot: [...top.rot, ...rotOf(t)] };
    if (t.startsWith('<g')) { if (!t.endsWith('/>')) stack.push(own); continue; }
    let subs;
    if (t.startsWith('<path')) subs = flatten(attr(t, 'd')).map((s) => ({ closed: s.closed, pts: s.pts }));
    else if (t.startsWith('<circle')) subs = [{ closed: true, pts: ring(+attr(t, 'cx'), +attr(t, 'cy'), +attr(t, 'r'), +attr(t, 'r')) }];
    else if (t.startsWith('<ellipse')) subs = [{ closed: true, pts: ring(+attr(t, 'cx'), +attr(t, 'cy'), +attr(t, 'rx'), +attr(t, 'ry')) }];
    else if (t.startsWith('<rect')) subs = rectPts(t);
    else continue;
    const solid = (s) => toInt([turn(s.pts, own.rot)]);
    for (const s of subs) {
      const into = own.fill === 'HOLE' ? holes : ink;
      if (own.fill !== 'none' && s.closed !== false) into.push(...solid(s));
      if (own.stroke !== 'none' && own.sw) into.push(...offset(solid(s), own.sw * k / 2, s.closed ? ET.etClosedLine : ET.etOpenRound));
    }
  }
  function rectPts(t) {
    const rx = +(attr(t, 'rx') || 0), X = +attr(t, 'x'), Y = +attr(t, 'y'), W = +attr(t, 'width'), H = +attr(t, 'height');
    return [{ closed: true, pts: flatten(`M${X + rx} ${Y}H${X + W - rx}A${rx} ${rx} 0 0 1 ${X + W} ${Y + rx}V${Y + H - rx}A${rx} ${rx} 0 0 1 ${X + W - rx} ${Y + H}H${X + rx}A${rx} ${rx} 0 0 1 ${X} ${Y + H - rx}V${Y + rx}A${rx} ${rx} 0 0 1 ${X + rx} ${Y}Z`)[0].pts }];
  }
  // Round off needle tips (like the lightning bolt's) so they print clean instead of as blobs.
  return offset(offset(minus(union(ink), holes), -.3), .3);
}

// ── text → outlines. HarfBuzz joins Bangla letters (যুক্তাক্ষর) the same way the browser does. ──
const FILES = { bungee: 'bungee.ttf', hind: 'hind-siliguri-bold.ttf', fredoka: 'fredoka.ttf', rainbow: 'rainbow.otf', bartex: 'bartex.ttf', rapunled: 'rapunled.otf', vampire: 'vampire-wars.otf', lobster: 'lobster.ttf', minecrafter: 'minecrafter.ttf', junigarden: 'junigarden-swash.otf', baloo: 'baloo-da-2.ttf', abusayed: 'abu-sayed.ttf' };
const read = async (file) => {
  const url = new URL(`./fonts/${file}`, import.meta.url);
  if (url.protocol === 'file:') return new Uint8Array(await (await import('node:fs/promises')).readFile(url)).buffer;
  const r = await fetch(url);
  if (!r.ok) throw new Error('Could not load a font. Check your connection and try again.');
  return r.arrayBuffer();
};
const loaded = {};
const loadFont = (id, wght) => (loaded[`${id}-${wght}`] ||= read(FILES[id]).then((buf) => {
  const face = new hb.Face(new hb.Blob(buf)), font = new hb.Font(face);
  if (wght) font.setVariations([new hb.Variation('wght', wght)]);
  return { font, upem: face.upem, has: new Set(face.collectUnicodes()) };
}).catch((e) => { delete loaded[`${id}-${wght}`]; throw e; }));
// Same fallback order as the site's CSS: chosen font, then Baloo Da 2, then Fredoka.
async function stack(id) {
  if (!FILES[id]) id = 'fredoka';
  return Promise.all([loadFont(id, id === 'fredoka' ? 700 : id === 'baloo' ? 800 : 0), loadFont('baloo', id === 'baloo' ? 800 : 700), loadFont('fredoka', 700)]);
}
const bnDigits = (t) => t.replace(/[0-9]/g, (d) => '০১২৩৪৫৬৭৮৯'[d]);
const SEG = new Intl.Segmenter('bn', { granularity: 'grapheme' });
// Outline of one line at font size 1, baseline at y = 0. `track` is CSS letter-spacing in em.
function outline(text, fonts, track = 0) {
  const runs = [];
  for (const { segment } of SEG.segment(text)) {
    const f = fonts.find((q) => [...segment].every((ch) => /[‌‍︎️]/.test(ch) || q.has.has(ch.codePointAt(0))));
    if (!f) throw new Error(`"${segment}" isn't in the print fonts, so this design can't be exported.`);
    if (runs.at(-1)?.f === f) runs.at(-1).t += segment; else runs.push({ f, t: segment });
  }
  const polys = [];
  let pen = 0;
  for (const { f, t } of runs) {
    const buf = new hb.Buffer();
    buf.addText(t); buf.guessSegmentProperties(); hb.shape(f.font, buf);
    const gs = buf.getGlyphInfosAndPositions();
    gs.forEach((g, i) => {
      const gx = pen + g.xOffset / f.upem, gy = g.yOffset / f.upem;
      for (const s of flatten(f.font.glyphToPath(g.codepoint), 12)) polys.push(s.pts.map(([x, y]) => [gx + x / f.upem, -(gy + y / f.upem)]));
      pen += g.xAdvance / f.upem;
      // Letter-spacing goes after each whole letter, not inside a Bangla conjunct.
      if (track && gs[i + 1]?.cluster !== g.cluster) pen += track;
    });
  }
  polys.advance = pen;
  return polys;
}
const place = (polys, size, dx = 0, dy = 0) => union(toInt(polys.map((p) => p.map(([x, y]) => [x * size + dx, y * size + dy]))));
const shift = (paths, dx, dy) => paths.map((p) => p.map(({ X, Y }) => ({ X: X + Math.round(dx * K), Y: Y + Math.round(dy * K) })));
const centre = (paths, x, y) => { const b = bounds(paths); return shift(paths, x - b.cx, y - b.cy); };

// Hairlines narrower than PRINT_LINE that join two thicker parts (sharp corners don't count). Pointed ends and
// serif tips, joined at one end only, aren't counted: thickening them drew round blobs that the font doesn't have.
const thin = (p, w = PRINT_LINE) => {
  const keep = offset(offset(offset(p, -(w / 2 - .02)), w / 2 - .02), .12);
  return outers(minus(p, keep)).filter((q) => Math.abs(Clip.Clipper.Area(q)) / K / K > .12 && outers(within(offset([q], .06), keep)).length >= 2);
};
// Thickens only the weak hairlines, and leaves the rest of the letter exactly as the font draws it.
function sturdy(p) {
  for (let i = 0; i < 4; i++) {
    const t = thin(p); if (!t.length) break;
    // Lines the nozzle can print (0.4 mm and up) grow only inward, into notches and counters, so the letter's
    // outline stays the font's. Only lines too thin to print at all may grow outward too.
    const hull = offset(offset(p, .3), -.3), tooThin = thin(p, .4);
    const grown = union(within(offset(t, .12), hull), offset(tooThin, .12));
    if (Math.abs(areaOf(grown) - areaOf(within(grown, p))) < .001) break; // nothing left that can grow
    p = union(p, grown);
  }
  return p;
}
const reversed = (paths, w) => paths.map((p) => p.map(({ X, Y }) => ({ X: Math.round(w * K) - X, Y })).reverse());

// The name with its symbols before and after it. Same placement as the preview: each symbol is a box
// 1 em wide (as tall as a capital letter once drawn) with .12 em either side, centred on the line.
function symParts(polys, size, syms) {
  const text = place(polys, size), S = size * 1, gap = size * .12, y = -.37 * size - S / 2, parts = [];
  const n = syms.start.length;
  syms.start.slice().reverse().forEach((c, k) => parts.push({ side: 'start', k: n - 1 - k, paths: symbol(c, -gap - S - k * (S + 2 * gap), y, S) }));
  syms.end.forEach((c, k) => parts.push({ side: 'end', k, paths: symbol(c, polys.advance * size + gap + k * (S + 2 * gap), y, S) }));
  return { text, parts };
}
function placeSyms(polys, size, syms) {
  const { text, parts } = symParts(polys, size, syms), art = parts.flatMap((p) => p.paths);
  return art.length ? union(text, art) : text;
}
const symText = (st) => { const s = symsOf(st); return plainName(st.name) + 'MM'.repeat(s.start.length + s.end.length); };

// ── name keychain ──
function nameAt(st, polys, s) {
  const f = F(st.font), cut = st.style === 'cut', fitText = symText(st);
  const size = (cut ? fit(fitText, 230, f.wf, 60, 22) : fit(fitText, 210, f.wf, 48, 20)) * s;
  const text = placeSyms(polys, size, symsOf(st)), apart = symParts(polys, size, symsOf(st));
  const b = bounds(text);
  let body, hx;
  if (cut) {
    const edge = Math.max(2, size * .17);
    // Grow, then close narrow notches so the outline has no weak slits. Inner gaps stay solid.
    body = union(outers(offset(offset(text, edge + 1.5), -1.5)));
    // Words with a space, or symbols held on by a thin neck: join everything through the backing.
    if (body.length > 1 || outers(offset(offset(body, -1.5), 1.5)).length > 1) {
      const h = Math.max(5, b.h * .4);
      body = union(outers(union(body, box(b.x0, b.cy - h / 2, b.w, h, 1))));
    }
    // Sit the hole just left of the letters at its own height, and tie the tab into the first letter.
    const band = within(text, box(b.x0 - 1, b.cy - HOLE_R - 1.5, b.w + 2, 2 * HOLE_R + 3));
    const left = band.length ? bounds(band).x0 : b.x0;
    hx = left - HOLE_R - 2;
    body = union(body, box(hx, b.cy - TAB_R * .8, left - hx + 3, TAB_R * 1.6));
  } else {
    body = box(b.x0 - 24 * s, b.cy - Math.max(b.h / 2 + 8 * s, TAB_R), b.w + 46 * s, Math.max(b.h + 16 * s, TAB_R * 2), 16 * s);
    hx = b.x0 - 24 * s - 2;
  }
  return { text, apart, body, hole: [hx, b.cy], letterH: b.h };
}
// Adds the ring tab, rounds the corners where it meets the body, then cuts the one hole.
const finish = (body, [x, y]) => {
  const joined = union(outers(union(body, circle(x, y, TAB_R))));
  const smooth = offset(offset(offset(joined, 1.5), -2.5), 1);
  return minus(union(outers(smooth)), circle(x, y, HOLE_R));
};

async function nameDesign(st, width) {
  const polys = outline(plainName(st.name), await stack(st.font));
  const auto = !width;
  width ||= Math.min(110, Math.max(50, (plainName(st.name).length + (symsOf(st).start.length + symsOf(st).end.length) * 1.8) * 7.5 + 22)); // same estimate the shop page shows
  const measure = (s) => { const d = nameAt(st, polys, s); return { ...d, w: bounds(union(d.body, circle(...d.hole, TAB_R))).w }; };
  let lo = .02, hi = 3;
  for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2, d = measure(m); if (d.w > width || (auto && d.letterH > MAX_LETTER_H)) hi = m; else lo = m; }
  const d = measure(lo);
  const symColor = (side, k) => ((side === 'start' ? st.symColS : st.symColE) || [])[k] || st.symInk || st.text;
  const byColor = new Map([[st.text, [...d.apart.text]]]);
  d.apart.parts.forEach((p) => { const c = symColor(p.side, p.k); byColor.set(c, [...(byColor.get(c) || []), ...p.paths]); });
  const layers = [...byColor].map(([color, paths], i) => ({ id: i ? `symbols-${N(color).toLowerCase().replace(/\s+/g, '-')}` : 'letters', color, paths: sturdy(union(paths)) }));
  return { base: finish(d.body, d.hole), body: d.body, s: lo, layers, baseColor: st.base, backInk: st.text };
}

// ── NFC keychain ──
async function nfcDesign(st, width) {
  const raw = plainName(st.name), syms = symsOf(st), fitText = symText(st), solid = PLATFORM_SOLID[st.platform], mark = PLATFORM_ICON[st.platform];
  if (st.shape === 'tag') {
    const s = ((width || NFC_TAG_W) - TAB_R - 2) / 236, f = F(st.font), px = (v) => v * s;
    const body = box(0, 0, px(236), px(74), px(7)), polys = outline(raw, await stack(st.font));
    const x0 = Math.max(px(8), HOLE_R - 2 + 1.5), x1 = px(166), swooshH = st.swoosh ? px(11) : 0, roomW = x1 - x0, roomH = px(74) - 4 - swooshH;
    let size = px(fit(fitText, 236 - 60 - 22, f.wf, 54, 16)), b = bounds(placeSyms(polys, size, syms));
    size *= Math.min(1, roomW / b.w, roomH / b.h);
    let text = sturdy(centre(placeSyms(polys, size, syms), (x0 + x1) / 2, px(37) - swooshH / 2));
    if (st.swoosh) {
      const w = Math.min(roomW, px(Math.min(140, 34 + [...raw].length * 15))), tb = bounds(text);
      const sw = flatten('M3 9 C40 1 110 1 147 5 C110 4 45 6 3 11 Z').map((q) => q.pts.map(([x, y]) => [x / 150 * w, y * s * .8]));
      text = union(text, centre(offset(toInt(sw), .52), tb.cx, tb.y1 + px(7)));
    }
    const ib = box(px(170), px(7), px(60), px(60), px(5));
    const art = solid ? within(icon(solid, px(186), px(22.6), px(50), 0), ib) : icon(mark, px(181), px(18), px(38), Math.max(MIN_LINE, 2.4 / 24 * px(38)));
    const glyph = LIGHT.includes(st.box) ? 'black' : 'white';
    return { base: finish(body, [-2, px(37)]), body, s, baseColor: st.tag, backInk: st.ink, layers: [{ id: 'letters', color: st.ink, paths: text }, { id: 'icon-box', color: st.box, paths: ib }, { id: 'icon', color: glyph, paths: art }] };
  }
  const sh = SHAPES[st.shape] || SHAPES.card, s = width ? width / sh.w : NFC_SHAPE_SCALE, px = (v) => v * s, W = px(sh.w), H = px(sh.h);
  const body = box(0, 0, W, H, sh.r.endsWith('%') ? W / 2 : px(parseFloat(sh.r))), hc = px(sh.hole + 8);
  const polys = outline(raw, await stack('fredoka'));
  let size = px(fit(fitText, sh.w - 40, .6, 28, 13));
  size *= Math.min(1, px(sh.w - 34) / bounds(placeSyms(polys, size, syms)).w);
  const text = sturdy(placeSyms(polys, size, syms)), th = bounds(text).h, top = (H - px(56) - px(10) - th) / 2;
  const waves = px(24) * 1.6; // the preview's waves are too fine to print, so they're drawn larger
  const art = union(
    icon(mark, W / 2 - px(28), top, px(56), Math.max(MIN_LINE, 1.8 / 24 * px(56))),
    icon(NFC_WAVES, W - px(sh.hole + 12) - waves / 2, px(sh.hole + 12) - waves / 2, waves, MIN_LINE),
    centre(text, W / 2, top + px(66) + th / 2));
  return { base: minus(body, circle(hc, hc, HOLE_R)), body, s, baseColor: st.tag, backInk: st.ink, layers: [{ id: 'letters-and-icon', color: st.ink, paths: art }] };
}

// ── number plate. The ring tab sits outside the plate, like the NFC tag, so the hole never cuts the border. ──
async function plateDesign(st, width, back) {
  const bn = st.lang === 'bn', s = (width || PLATE_W) / 230, px = (v) => v * s, W = px(230), H = px(104);
  const fonts = await stack(bn ? 'hind' : 'bungee');
  const body = box(0, 0, W, H, px(12));
  const border = minus(box(px(5), px(5), W - px(10), H - px(10), px(7)), box(px(8), px(8), W - px(16), H - px(16), px(4)));
  const line = (t, size, ls) => { let p = place(outline(t, fonts, ls), size); const b = bounds(p); return b.w > W - px(50) ? place(outline(t, fonts, ls), size * (W - px(50)) / b.w) : p; };
  let text;
  if (back) {
    const raw = st.phone.trim(), ph = bn ? bnDigits(raw) : raw;
    text = sturdy(centre(line(ph, px(fit(ph, 180, bn ? .55 : .74, 30, 12)), .02), W / 2, H / 2));
  } else {
    const raw = st.main.trim(), main = bn ? bnDigits(raw) : raw.toUpperCase(), size = px(fit(main, 180, bn ? .55 : .78, 36, 14));
    // Bangla at the city line's small size would clog when thickened, so it's drawn a little bigger and left as is.
    const ts = px(bn ? 16 : 13), top = line(st.top.trim(), ts, .03), big = sturdy(line(main, size, .02));
    const ht = st.top.trim() ? bounds(top).h : 0, hb2 = bounds(big).h, gap = ht ? px(2) + .165 * (ts + size) : 0, y0 = H / 2 - (ht + gap + hb2) / 2;
    text = union(ht ? centre(bn ? top : sturdy(top), W / 2, y0 + ht / 2) : [], centre(big, W / 2, y0 + ht + gap + hb2 / 2));
  }
  // The back is drawn as seen from behind, so its tab is on the right.
  return { base: finish(body, [back ? W + 2 : -2, H / 2]), body, s, baseColor: st.plate, layers: [{ id: 'border-and-letters', color: st.ink, paths: union(border, text) }] };
}

// ── backpack keyring. Its handle is the ring hole. Measured from the shop preview (px). ──
async function bagDesign(st, width) {
  const s = (width || BAG_W) / 218, px = (v) => v * s; // 218 px = body plus the side straps
  const R = (x, y, w, h, r = 0) => box(px(x + 16), px(y + 30), px(w), px(h), px(r));
  const topRound = (x, y, w, h, r) => within(R(x, y, w, h + r, r), R(x, y, w, h)); // rounded top, square bottom
  const arch = (x, y, w, h, r, t) => minus(topRound(x, y, w, h, r), topRound(x + t, y + t, w - 2 * t, h - t + 1, Math.max(0, r - t)));
  const body = union(R(0, 0, 186, 206, 48), R(0, 100, 186, 106, 24));
  const straps = union(R(-16, 114, 30, 78, 12), R(172, 114, 30, 78, 12));
  const handleOut = topRound(63, -30, 60, 44, 30), opening = minus(topRound(73, -20, 40, 34, 20), body);
  const pocket = minus(R(26, 106, 134, 82, 10), union(arch(40, 120, 106, 14, 12, 4), R(48, 128, 6, 14, 3)));
  const ink = union(minus(union(straps, minus(handleOut, topRound(73, -20, 40, 34, 20))), body), arch(50, 14, 86, 28, 28, 7), pocket);
  const f = F(st.font), raw = st.name.trim(), line = st.font === 'fredoka' ? raw.toUpperCase() : raw;
  let size = px(fit(line, 160, f.wf, 40, 14)), polys = outline(line, await stack(st.font)), b = bounds(place(polys, size));
  if (b.w > px(160)) size *= px(160) / b.w;
  const text = sturdy(centre(place(polys, size), px(93 + 16), px(50 + 30) + size * .52));
  const base = minus(union(outers(union(body, straps, handleOut))), opening);
  const letter = st.letter === 'white' ? 'white' : st.pocket;
  return { base, body, s, baseColor: st.body, edge: [st.body, st.pocket], backInk: letter, layers: [{ id: 'pocket-and-straps', color: st.pocket, paths: ink }, { id: 'name', color: letter, paths: text }] };
}

// ── writing on the back, seen from behind (so the outline is mirrored and the text reads normally) ──
async function backLayer(st, d) {
  const t = st.backText.trim(), fonts = await stack('fredoka'), words = t.split(/\s+/);
  const b = bounds(d.base), base = reversed(shift(d.base, -b.x0, 0), b.w), safe = offset(base, -1.2);
  const mid = bounds(reversed(shift(d.body, -b.x0, 0), b.w));
  const options = [[t], ...words.slice(1).map((_, i) => [words.slice(0, i + 1).join(' '), words.slice(i + 1).join(' ')])];
  let best = null;
  for (const lines of options) {
    const polys = lines.flatMap((l, i) => { const o = outline(l, fonts), xs = o.flat().map((p) => p[0]), c = (Math.min(...xs) + Math.max(...xs)) / 2; return o.map((p) => p.map(([x, y]) => [x - c, y + i * 1.1])); });
    for (let size = 22 * d.s; size > (best?.size || 1); size *= .95) {
      const p = centre(place(polys, size), mid.cx, mid.cy);
      if (Math.abs(areaOf(minus(p, safe))) < .001) { best = { size, p }; break; }
    }
  }
  if (!best) throw new Error('The writing on the back is too long for this size. Try a wider keychain.');
  return { base, baseColor: d.baseColor, layers: [{ id: 'back-text', color: d.backInk, paths: sturdy(best.p) }] };
}

// ── write the file ──
const mm = (v) => String(+(v / K).toFixed(3));
const esc = (t) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function write(d, title) {
  const b = bounds(d.base), pad = 1, x0 = (b.x0 - pad) * K, y0 = (b.y0 - pad) * K, w = +(b.w + 2 * pad).toFixed(3), h = +(b.h + 2 * pad).toFixed(3);
  const path = (paths) => Clip.Clipper.CleanPolygons(paths, .004 * K).filter((p) => p.length > 2).map((p) => 'M' + p.map((q) => `${mm(q.X - x0)} ${mm(q.Y - y0)}`).join('L') + 'Z').join('');
  const all = [{ id: 'base', color: d.baseColor, paths: d.base }, ...d.layers];
  return {
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${w}mm" height="${h}mm" viewBox="0 0 ${w} ${h}">\n<title>${esc(title)}</title>\n${all.map((l) => `<g id="${l.id}_${N(l.color).toLowerCase().replace(/\s+/g, '-')}"><path fill="${C(l.color)}" fill-rule="evenodd" d="${path(l.paths)}"/></g>`).join('\n')}\n</svg>\n`,
    edge: d.edge || [d.baseColor], w: b.w, h: b.h, colors: [...new Set(all.map((l) => N(l.color)))], pieces: outers(d.base).length, thin: d.layers.some((l) => thin(l.paths, .4).length),
  };
}

// width: total width in mm, or empty for the default size. side: 'front' or 'back'.
const DESIGNS = { name: nameDesign, nfc: nfcDesign, bag: bagDesign };
export async function flatSVG(pid, st, { width = 0, side = 'front' } = {}) {
  const title = String((pid === 'plate' ? st.main : st.name) || '').trim();
  if (!title) throw new Error(pid === 'plate' ? 'This plate has no number on it.' : 'This design has no name on it.');
  if (pid === 'plate') {
    if (side === 'back' && !(st.back && st.phone?.trim())) throw new Error('This plate has nothing on the back.');
    return write(await plateDesign(st, width, side === 'back'), `${title} · ${side}`);
  }
  if (!DESIGNS[pid]) throw new Error('There is no flat picture for this product.');
  const d = await DESIGNS[pid](st, width);
  return write(side === 'back' ? await backLayer(st, d) : d, `${title} · ${side}`);
}

// The same design as a JPG: centred with clear margins on plain white. A white or bone outline
// (the base, or a backpack's straps and handle) would vanish on white, so those get a light gray background.
const LONG_SIDE = 3000, MARGIN = .08;
export async function flatJPG(pid, st, side = 'front') {
  const r = await flatSVG(pid, st, { side });
  const [, w, h] = r.svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/).map(Number);
  const inner = LONG_SIDE * (1 - 2 * MARGIN), k = inner / Math.max(w, h), W = Math.round(w * k), H = Math.round(h * k), m = Math.round(LONG_SIDE * MARGIN);
  const url = URL.createObjectURL(new Blob([r.svg.replace(/width="[\d.]+mm" height="[\d.]+mm"/, `width="${W}" height="${H}"`)], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const c = Object.assign(document.createElement('canvas'), { width: W + 2 * m, height: H + 2 * m }), g = c.getContext('2d');
    g.fillStyle = r.edge.some((c) => ['white', 'bone'].includes(c)) ? '#D9D9D9' : '#FFFFFF';
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, m, m, W, H);
    const blob = await new Promise((done) => c.toBlob(done, 'image/jpeg', 1));
    if (!blob) throw new Error('Could not make the picture. Try again.');
    return { ...r, blob, pxW: c.width, pxH: c.height };
  } finally { URL.revokeObjectURL(url); }
}
