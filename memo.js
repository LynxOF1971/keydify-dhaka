// ── MEMO (invoice) page, opened from the "Memo" link in a WhatsApp order ──
// Only the shop can open it: username + password (see _worker.js).
// Every price is worked out again here from the items, so an edited link can't change what is charged.
import { SHOP, ADVANCE, MEMO_POLICY } from './config.js?v=20261215-104';
import { PRODUCTS, CARD_IMG, esc, tk } from './products.js?v=20261215-104';

const API = location.hostname.endsWith('keydify.com') ? '' : 'https://www.keydify.com';
const SESSION = 'kd-memo-session';
const session = () => { try { const s = JSON.parse(sessionStorage.getItem(SESSION) || 'null'); return s && s.exp > Date.now() ? s : null; } catch { return null; } };
const post = async (path, body) => {
  const r = await fetch(API + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Something went wrong. Try again.');
  return j;
};
const AREA = { dhaka: 'Inside Dhaka', outside: 'Outside Dhaka' };

const CSS = `<style>
.memo-wrap{padding:8px 16px 40px;display:flex;flex-direction:column;gap:14px}
.memo-login{background:#fff;border-radius:22px;padding:26px 20px;display:flex;flex-direction:column;gap:12px;box-shadow:0 10px 30px rgba(20,20,20,.06);margin-top:16px}
.memo-login h1{font-size:26px;margin:0}
.memo-actions{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:10px}.memo-actions button{font-size:15px;min-width:0;white-space:normal;line-height:1.2;padding-left:8px;padding-right:8px}
.memo-paper{background:#fff;overflow:hidden;box-shadow:0 14px 40px rgba(20,20,20,.12);border-radius:4px;align-self:center}
.memo-out a{word-break:break-all}
@page{size:A4;margin:0}
@media print{body *{visibility:hidden}.memo-paper,.memo-paper *{visibility:visible}.memo-paper{position:absolute;left:0;top:0;box-shadow:none;width:auto!important;height:auto!important}.memo-paper .a4{transform:none!important}}
</style>`;

// ── Custom order (shop only): opens a customer's order in the bag, to change it and send it again ──
export async function openCustomOrder($app, code, d) {
  if (!session()) return login($app, () => openCustomOrder($app, code, d), 'Custom order', 'Shop only. Log in to open this order in the bag.');
  $app.innerHTML = `${CSS}<section class="memo-wrap"><p class="lede">Opening the order…</p></section>`;
  let data = null;
  const short = /^o-([A-Za-z0-9]{10})$/.exec(code);
  try {
    if (short) {
      const r = await fetch(`${API}/api/order?c=${short[1]}&t=${encodeURIComponent(session().token)}`);
      data = r.ok ? (await r.json()).data : null;
      if (data && !data.c) { sessionStorage.removeItem(SESSION); return openCustomOrder($app, code, d); }
    } else data = JSON.parse(d.unb64u(code));
  } catch { data = null; }
  const items = (Array.isArray(data?.items) ? data.items : []).filter((i) => i && Object.prototype.hasOwnProperty.call(PRODUCTS, i.p))
    .map((i) => ({ p: i.p, s: d.cleanState(i.p, i.s), q: Math.max(1, Math.min(50, Math.floor(Number(i.q)) || 1)) }));
  if (!items.length) {
    $app.innerHTML = `${CSS}<section class="memo-wrap"><div class="memo-login"><h1>This order link is broken</h1><p class="lede">Ask the customer to send the order again.</p></div></section>`;
    return;
  }
  const c = data.c && typeof data.c === 'object' ? data.c : {};
  const clean = (v, n = 200) => String(v || '').replace(/[<>"`]/g, '').slice(0, n).trim();
  d.loadIntoBag(items, { name: clean(c.n, 80), phone: clean(c.ph, 20), address: clean(c.a, 300), area: c.ar === 'outside' ? 'outside' : 'dhaka', note: clean(c.no, 200) }, clean(data.id, 30));
}

export async function renderMemo($app, code, d) {
  let data;
  // Short link (o-CODE): the order is on our server, and its customer details come only with the shop's login.
  const short = /^o-([A-Za-z0-9]{10})$/.exec(code);
  if (short) {
    if (!session()) return login($app, () => renderMemo($app, code, d));
    $app.innerHTML = `${CSS}<section class="memo-wrap"><p class="lede">Loading the order…</p></section>`;
    try {
      const r = await fetch(`${API}/api/order?c=${short[1]}&t=${encodeURIComponent(session().token)}`);
      data = r.ok ? (await r.json()).data : null;
      if (data && !data.c) { sessionStorage.removeItem(SESSION); return login($app, () => renderMemo($app, code, d)); }
    } catch { data = null; }
  } else try { data = JSON.parse(d.unb64u(code)); } catch { data = null; }
  const items = (Array.isArray(data?.items) ? data.items : []).filter((i) => i && Object.prototype.hasOwnProperty.call(PRODUCTS, i.p))
    .map((i) => ({ p: i.p, s: d.cleanState(i.p, i.s), q: Math.max(1, Math.min(50, Math.floor(Number(i.q)) || 1)) }));
  const c = data?.c && typeof data.c === 'object' ? data.c : {};
  const clean = (v, n = 200) => String(v || '').replace(/[<>"`]/g, '').slice(0, n).trim();
  const cust = { name: clean(c.n, 80), phone: clean(c.ph, 20), address: clean(c.a, 300), area: c.ar === 'outside' ? 'outside' : 'dhaka', note: clean(c.no, 200) };
  if (!items.length) {
    $app.innerHTML = `${CSS}<section class="memo-wrap"><div class="memo-login"><h1>This memo link is broken</h1><p class="lede">Ask the customer to send the order again.</p></div></section>`;
    return;
  }
  if (!session()) return login($app, () => renderMemo($app, code, d));

  $app.innerHTML = `${CSS}<section class="memo-wrap"><p class="lede">Making the memo…</p></section>`;
  // Member status is checked again by phone number, the same way the bag does.
  let isMember = false;
  const k = d.memberKey(cust.phone);
  if (k) { try { const r = await fetch(`${API}/api/member?member=0${k}`); const j = await r.json(); isMember = j.member === true; } catch { /* treated as not a member */ } }

  const rows = items.map((i) => {
    const p = PRODUCTS[i.p], st = { ...p.init(i.s.name || ''), ...i.s, photos: [] };
    return { ...i, p: i.p, st, title: p.label(st), spec: p.spec(st), unit: p.price(st), nfc: i.p === 'nfc' || !!st.nfc };
  });
  const sub = rows.reduce((a, r) => a + r.unit * r.q, 0), count = rows.reduce((a, r) => a + r.q, 0);
  const t = d.calcTotals(count, sub, cust.area, isMember);
  const at = data.at && !Number.isNaN(Date.parse(data.at)) ? new Date(data.at) : new Date();
  const id = clean(data.id, 30);

  // Pictures, the same as the bag shows: the customer's own photo for portrait and custom keychains, and
  // the item's live preview for everything else (the photobook shows its cover).
  const snap = await import('./snap.js?v=20261215-104').catch(() => null);
  await Promise.all(rows.map(async (r) => {
    const drive = ['portrait', 'custom'].includes(r.p) && (r.s.photoIds || []).find((x) => d.DRIVE_ID.test(x));
    if (drive) { r.img = d.drivePic(drive, 400); r.pdfImg = `drive:${drive}`; r.drive = drive; return; }
    if (snap) { try { r.img = r.pdfImg = await snap.itemSnap(r.p, r.st); return; } catch { /* falls back to the product photo */ } }
    r.img = CARD_IMG[r.p] || ''; r.pdfImg = await dataUrl(await (await fetch(r.img)).blob()).catch(() => '');
  }));
  const logo = await fetch('brand/logo.png').then((x) => x.blob()).then(dataUrl).catch(() => '');
  const info = { id, at, cust: { ...cust }, rows: rows.map((r) => ({ ...r })), t, isMember, logo, extra: 0, extraLabel: 'Extra discount', adv: null };
  // Edits (prices, quantities, items, customer, discount, advance) change this memo only, not the order link.
  const recalc = () => {
    const sub = info.rows.reduce((a, r) => a + r.unit * r.q, 0), count = info.rows.reduce((a, r) => a + r.q, 0);
    const t = d.calcTotals(count, sub, info.cust.area, info.isMember);
    const extra = Math.max(0, Math.min(info.extra, t.total));
    t.extra = extra; t.total -= extra; t.saved += extra;
    t.advance = info.adv != null ? Math.max(0, Math.min(info.adv, t.total)) : ADVANCE(t.total, t.charge);
    info.t = t;
  };
  recalc();
  // Shrinks the A4 sheet to fit the screen width.
  const fit = () => {
    const box = $app.querySelector('.memo-paper'), page = box?.querySelector('.a4'); if (!page) return;
    page.style.transform = ''; box.style.width = box.style.height = '';
    const k = Math.min(1, ($app.querySelector('.memo-wrap').clientWidth - 32) / page.offsetWidth);
    page.style.transformOrigin = '0 0'; page.style.transform = `scale(${k})`;
    box.style.width = page.offsetWidth * k + 'px'; box.style.height = page.offsetHeight * k + 'px';
  };
  const paint = () => { recalc(); $app.querySelector('.memo-paper').innerHTML = memoHTML(info, false); fit(); };
  window.addEventListener('resize', fit);

  $app.innerHTML = `${CSS}<section class="memo-wrap">
    <div class="memo-type" role="group" aria-label="Invoice type" style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
      <button type="button" class="opt" data-type="adv" aria-pressed="true">Advance invoice</button>
      <button type="button" class="opt" data-type="paid" aria-pressed="false">Full paid invoice</button></div>
    <label class="memo-adv" style="display:flex;align-items:center;gap:10px;background:#fff;border-radius:16px;padding:10px 14px">
      <span style="font-weight:700;white-space:nowrap">Advance amount ৳</span>
      <input class="input" data-adv inputmode="numeric" placeholder="${info.t.advance}" style="flex:1;min-width:0">
      <button type="button" class="opt" data-adv-auto style="white-space:nowrap;padding:8px 12px">Auto</button></label>
    <div class="memo-paper">${memoHTML(info, false)}</div>
    <button type="button" class="opt" data-memo="edit" style="display:flex;align-items:center;justify-content:center;gap:8px"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/></svg>Edit memo</button>
    <div class="memo-edit" hidden></div>
    <div class="memo-actions">
      <button type="button" class="cta" data-memo="save">Save to Google Drive</button>
      <button type="button" class="opt" data-memo="print">Print / PDF</button>
      <button type="button" class="opt" data-memo="img">Save as image</button>
      <button type="button" class="opt" data-memo="sheet">Save to Sheet</button>
    </div>
    <div class="memo-out small" role="status"></div>
    <button type="button" class="opt" data-memo="logout" style="justify-self:start">Log out of memo</button>
  </section>`;
  const out = $app.querySelector('.memo-out');
  fit();
  const ed = $app.querySelector('.memo-edit');
  const num = (v) => Math.max(0, Math.round(Number(String(v).replace(/[^\d.]/g, '')) || 0));
  const editForm = () => {
    const c = info.cust, inp = (k, v, ph = '', type = 'text') => `<input class="input" data-f="${k}" type="${type}" value="${esc(String(v ?? ''))}" placeholder="${ph}">`;
    ed.innerHTML = `<div class="memo-login" style="margin-top:0">
      <h2 style="margin:0;font-size:20px">Edit memo</h2>
      <span class="label">Customer</span>${inp('name', c.name, 'Name')}${inp('phone', c.phone, 'Phone')}${inp('address', c.address, 'Address')}
      <select class="input" data-f="area"><option value="dhaka"${c.area === 'dhaka' ? ' selected' : ''}>Inside Dhaka</option><option value="outside"${c.area === 'outside' ? ' selected' : ''}>Outside Dhaka</option></select>
      ${inp('note', c.note, 'Note')}
      <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" data-f="member"${info.isMember ? ' checked' : ''}> Member (free delivery + member discounts)</label>
      <span class="label">Items</span>
      ${info.rows.map((r, n) => `<div style="border:1px solid #ECEAE4;border-radius:14px;padding:10px;display:flex;flex-direction:column;gap:6px">
        <input class="input" data-r="${n}" data-k="title" value="${esc(r.title)}" placeholder="Item">
        <input class="input" data-r="${n}" data-k="spec" value="${esc(r.spec)}" placeholder="Details">
        <div style="display:grid;grid-template-columns:1fr 1fr auto;gap:6px;align-items:center">
          <label class="small">Qty <input class="input" data-r="${n}" data-k="q" inputmode="numeric" value="${r.q}"></label>
          <label class="small">Price each (৳) <input class="input" data-r="${n}" data-k="unit" inputmode="numeric" value="${r.unit}"></label>
          <button type="button" class="opt" data-del="${n}" aria-label="Remove item">✕</button></div>
        <label class="small" style="display:flex;gap:8px;align-items:center"><input type="checkbox" data-r="${n}" data-k="nfc"${r.nfc ? ' checked' : ''}> NFC chip</label></div>`).join('')}
      <button type="button" class="opt" data-memo="add">+ Add item</button>
      <span class="label">Extra discount</span>
      <div style="display:grid;grid-template-columns:2fr 1fr;gap:6px">${inp('extraLabel', info.extraLabel, 'Label')}${inp('extra', info.extra || '', '৳ 0')}</div>
      <div style="position:sticky;bottom:0;z-index:5;display:grid;grid-template-columns:1fr 1.4fr;gap:8px;margin:4px -20px -26px;padding:12px 20px calc(12px + env(safe-area-inset-bottom));background:#fff;border-top:1px solid #ECEAE4;border-radius:0 0 22px 22px;box-shadow:0 -8px 20px rgba(18,18,18,.06)">
        <label style="grid-column:1 / -1;display:flex;align-items:center;gap:10px"><span class="label" style="white-space:nowrap">Advance paid ৳</span>${inp('adv', info.adv ?? '', `${info.t.advance} (auto)`)}</label>
        <button type="button" class="opt" data-memo="reset">Undo all edits</button>
        <button type="button" class="cta" data-memo="done">Done</button></div></div>`;
  };
  ed.addEventListener('input', (ev) => {
    const el = ev.target, f = el.dataset.f, n = el.dataset.r;
    if (n != null) { const r = info.rows[n], k = el.dataset.k; r[k] = k === 'nfc' ? el.checked : k === 'q' ? Math.max(1, Math.min(999, num(el.value) || 1)) : k === 'unit' ? num(el.value) : el.value.slice(0, 200); }
    else if (f === 'member') info.isMember = el.checked;
    else if (f === 'area') info.cust.area = el.value === 'outside' ? 'outside' : 'dhaka';
    else if (f === 'extra') info.extra = num(el.value);
    else if (f === 'adv') { info.adv = el.value.trim() === '' ? null : num(el.value); const a = $app.querySelector('[data-adv]'); if (a) a.value = info.adv ?? ''; }
    else if (f === 'extraLabel') info.extraLabel = el.value.slice(0, 60) || 'Extra discount';
    else if (f) info.cust[f] = el.value.slice(0, f === 'address' ? 300 : 120);
    paint();
  });
  ed.addEventListener('change', (ev) => { if (ev.target.dataset.f === 'member' || ev.target.dataset.f === 'area') ed.dispatchEvent(new Event('input')); });
  ed.addEventListener('click', (ev) => {
    const b = ev.target.closest('button'); if (!b) return;
    if (b.dataset.del != null) { info.rows.splice(Number(b.dataset.del), 1); editForm(); paint(); }
    else if (b.dataset.memo === 'add') { info.rows.push({ title: 'New item', spec: '', q: 1, unit: 0, img: '', pdfImg: '' }); editForm(); paint(); }
    else if (b.dataset.memo === 'reset') {
      info.cust = { ...cust }; info.isMember = isMember; info.extra = 0; info.extraLabel = 'Extra discount'; info.adv = null;
      info.rows = rows.map((r) => ({ ...r })); editForm(); paint();
    } else if (b.dataset.memo === 'done') { ed.hidden = true; $app.querySelector('[data-memo=edit]').style.display = ''; }
  });
  // One tap switches between the advance invoice and the fully paid one.
  $app.querySelectorAll('[data-type]').forEach((b) => { b.onclick = () => {
    info.paid = b.dataset.type === 'paid';
    $app.querySelectorAll('[data-type]').forEach((x) => { const on = x === b; x.setAttribute('aria-pressed', on); x.style.background = on ? '#121212' : ''; x.style.color = on ? '#fff' : ''; });
    paint();
  }; });
  $app.querySelector('[data-type=adv]').style.cssText += ';background:#121212;color:#fff';
  // Advance amount: type any amount; empty or "Auto" uses the shop's advance rule.
  const advIn = $app.querySelector('[data-adv]'), advBox = $app.querySelector('.memo-adv');
  const syncAdv = () => { advIn.placeholder = String(info.t.advance); const f = ed.querySelector('[data-f=adv]'); if (f) f.value = info.adv ?? ''; };
  advIn.addEventListener('input', () => { info.adv = advIn.value.trim() === '' ? null : num(advIn.value); paint(); syncAdv(); });
  $app.querySelector('[data-adv-auto]').onclick = () => { advIn.value = ''; info.adv = null; paint(); syncAdv(); };
  $app.querySelectorAll('[data-type]').forEach((b) => b.addEventListener('click', () => { advBox.hidden = info.paid; advBox.style.display = info.paid ? 'none' : 'flex'; }));
  $app.querySelector('[data-memo=edit]').onclick = (ev) => { editForm(); ed.hidden = false; ev.currentTarget.style.display = 'none'; ed.scrollIntoView({ behavior: 'smooth' }); };
  $app.querySelector('[data-memo=print]').onclick = () => print();
  $app.querySelector('[data-memo=img]').onclick = async (ev) => {
    const btn = ev.currentTarget; btn.disabled = true; btn.textContent = 'Making the image…'; out.textContent = '';
    try {
      const blob = await memoImage(info), file = `${(id || 'invoice').replace(/[^\w-]+/g, '-')}-${(info.cust.phone || '').replace(/\D/g, '') || 'customer'}-${info.paid ? 'paid' : 'invoice'}.png`;
      const f = new File([blob], file, { type: 'image/png' });
      // Phones get the share menu (WhatsApp, Gallery…); computers download the file.
      if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [f] })) {
        try { await navigator.share({ files: [f], title: file }); out.textContent = '✓ Image ready.'; return; } catch (e) { if (e.name === 'AbortError') return; }
      }
      const url = URL.createObjectURL(blob), a = Object.assign(document.createElement('a'), { href: url, download: file });
      document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
      out.innerHTML = `✓ Saved <b>${esc(file)}</b>.`;
    } catch (e) {
      out.innerHTML = `<span class="error">${esc(e.message || 'Could not make the image. Use Print / PDF instead.')}</span>`;
    } finally { btn.disabled = false; btn.textContent = 'Save as image'; }
  };
  // One row in the shop's Google Sheet: what this memo shows, edits included. Saving again updates that row.
  $app.querySelector('[data-memo=sheet]').onclick = async (ev) => {
    const btn = ev.currentTarget, s = session();
    if (!s) return login($app, () => renderMemo($app, code, d));
    btn.disabled = true; btn.textContent = 'Saving…'; out.textContent = '';
    try {
      const t = info.t, by = {};
      // The sheet's category: the product the most money is spent on in this order.
      info.rows.forEach((r) => { by[r.p] = (by[r.p] || 0) + r.unit * r.q; });
      const row = {
        at: info.at.toISOString(), name: info.cust.name, phone: info.cust.phone, address: info.cust.address,
        count: info.rows.reduce((a, r) => a + r.q, 0), price: t.total - t.fee, outside: info.cust.area === 'outside',
        cat: Object.keys(by).sort((a, b) => by[b] - by[a])[0] || '',
      };
      const r = await post('/api/memo/sheet', { token: s.token, row });
      out.innerHTML = `✓ ${r.updated ? 'Updated' : 'Added'} row ${esc(String(r.row || ''))} in <b>Sheet1</b>.${r.missingCategory ? ' Pick its <b>category</b> in the sheet: this product isn’t in the dropdown yet.' : ''} <a href="${esc(r.url || '#')}" target="_blank" rel="noopener">Open the sheet</a>`;
      btn.textContent = 'Saved to Sheet';
    } catch (e) {
      if (/log in/i.test(e.message)) sessionStorage.removeItem(SESSION);
      out.innerHTML = `<span class="error">${esc(e.message)}</span>`; btn.textContent = 'Save to Sheet';
    } finally { btn.disabled = false; }
  };
  $app.querySelector('[data-memo=logout]').onclick = () => { sessionStorage.removeItem(SESSION); renderMemo($app, code, d); };
  $app.querySelector('[data-memo=save]').onclick = async (ev) => {
    const btn = ev.currentTarget, s = session();
    if (!s) return login($app, () => renderMemo($app, code, d));
    btn.disabled = true; btn.textContent = 'Saving…'; out.textContent = '';
    try {
      const html = `<!DOCTYPE html><html><head><meta charset="utf-8"></head><body style="margin:0">${memoHTML(info, true)}</body></html>`;
      const r = await post('/api/memo/save', { token: s.token, id, phone: info.cust.phone, html });
      out.innerHTML = `✓ Saved as <b>${esc(r.name || '')}</b> in <b>${esc(r.folder || 'Invoice')}</b>. <a href="${esc(r.url || '#')}" target="_blank" rel="noopener">Open in Drive</a>`;
      btn.textContent = 'Saved';
    } catch (e) {
      if (/log in/i.test(e.message)) sessionStorage.removeItem(SESSION);
      out.innerHTML = `<span class="error">${esc(e.message)}</span>`; btn.disabled = false; btn.textContent = 'Save to Google Drive';
    }
  };
}

// Log in with the shop's username and password.
// Runs done() once the shop is logged in, asking for the username and password first if needed.
export function shopOnly($app, done, title, lede) { if (session()) return done(); login($app, done, title, lede); }

function login($app, done, title = 'Keydify memo', lede = 'Shop only. Log in to see and save this invoice.') {
  const f = box($app, `<h1>${esc(title)}</h1><p class="small muted" style="margin:0">${esc(lede)}</p>
    <label class="stack" style="gap:4px"><span class="label">Username</span><input class="input" name="username" autocomplete="username" autocapitalize="none" required></label>
    <label class="stack" style="gap:4px"><span class="label">Password</span><input class="input" name="password" type="password" autocomplete="current-password" required></label>
    <button class="cta" type="submit">Log in</button>`);
  const err = f.querySelector('[data-err]');
  f.onsubmit = async (ev) => {
    ev.preventDefault(); err.textContent = '';
    const undo = busy(f.querySelector('[type=submit]'), 'Logging in…');
    try {
      const s = await post('/api/memo/login', { user: f.username.value, pass: f.password.value });
      sessionStorage.setItem(SESSION, JSON.stringify(s)); done();
    } catch (e) { err.textContent = e.message; undo(); }
  };
}
const box = ($app, html) => { $app.innerHTML = `${CSS}<section class="memo-wrap"><form class="memo-login" autocomplete="on">${html}<p class="error" data-err style="margin:0"></p></form></section>`; return $app.querySelector('form'); };
const busy = (btn, text) => { const old = btn.textContent; btn.disabled = true; btn.textContent = text; return () => { btn.disabled = false; btn.textContent = old; }; };

// The memo as a PNG: the same A4 HTML drawn through an SVG at twice the size. Every picture in it has to be
// inside the HTML (a data URL), so photos from Drive that can't be read fall back to the product photo.
async function memoImage(info) {
  const inline = async (src, p, drive) => {
    if (!src || src.startsWith('data:')) return src;
    try { const r = await fetch(drive ? `${API}/api/photo?id=${encodeURIComponent(drive)}` : src); if (!r.ok) throw 0; return await dataUrl(await r.blob()); }
    catch { return CARD_IMG[p] ? dataUrl(await (await fetch(CARD_IMG[p])).blob()).catch(() => '') : ''; }
  };
  const rows = await Promise.all(info.rows.map(async (r) => ({ ...r, img: await inline(r.img, r.p, r.drive) })));
  const holder = document.createElement('div');
  holder.style.cssText = 'position:fixed;left:-10000px;top:0';
  holder.innerHTML = memoHTML({ ...info, rows }, false);
  document.body.append(holder);
  const page = holder.firstElementChild, W = page.offsetWidth, H = page.offsetHeight;
  const xhtml = new XMLSerializer().serializeToString(page);
  holder.remove();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W * 2}" height="${H * 2}" viewBox="0 0 ${W} ${H}"><foreignObject width="${W}" height="${H}">${xhtml}</foreignObject></svg>`;
  // A data: URL, not a blob: one, so the browser lets the drawn canvas be saved.
  const url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  {
    const img = new Image(); img.src = url; await img.decode();
    const c = Object.assign(document.createElement('canvas'), { width: W * 2, height: H * 2 }), g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0);
    const blob = await new Promise((done) => c.toBlob(done, 'image/png'));
    if (!blob) throw new Error('Could not make the image. Use Print / PDF instead.');
    return blob;
  }
}
const dataUrl = (blob) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(blob); });

// The memo itself. Tables and inline styles only, so the same HTML looks right on screen and in the
// PDF Google Drive makes from it. The PDF uses "Tk" and English, which its fonts can always show.
// The memo on an A4 page (210 × 297 mm): the original memo look, sized for A4. On screen it's scaled to fit;
// it prints on one A4 page. Tables and inline styles only, so the same HTML also becomes the Drive PDF.
// Member and NFC tags: one style, so they line up the same everywhere.
const TAG = 'display:inline-block;vertical-align:middle;margin:-2px 0 0 8px;padding:3px 10px;border-radius:20px;background:#FFE9A8;color:#7A5A00;font-family:Helvetica,Arial,sans-serif;font-size:10.5px;font-weight:800;letter-spacing:.5px;line-height:1.4;white-space:nowrap';
const WA = '+' + SHOP.whatsapp.replace(/^(\d{2})(\d{2})(\d{4})(\d+)$/, '$1 $2-$3 $4');
function memoHTML({ id, at, cust, rows, t, isMember, logo, extraLabel, paid }, pdf) {
  const m = (n) => (pdf ? 'Tk ' + Number(n).toLocaleString('en-IN') : tk(n));
  const ink = '#121212', muted = '#6B6A66', line = '#ECEAE4', green = '#121212', red = '#121212', lime = '#F1FADF', font = "font-family:'Helvetica Neue',Arial,sans-serif";
  const date = at.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Dhaka' });
  const sumRow = (label, val, color = ink, bold = false) => `<tr><td style="padding:3px 0;color:${color === ink ? muted : color};font-size:13px">${label}</td><td style="padding:3px 0;text-align:right;color:${color};font-size:13px;${bold ? 'font-weight:700' : ''}">${val}</td></tr>`;
  // Fully paid invoice: the whole total is paid and nothing is due.
  const got = paid ? t.total : t.advance, due = t.total - got;
  return `<div class="a4" style="${font};color:${ink};background:#fff;width:210mm;min-height:297mm;box-sizing:border-box;display:flex;flex-direction:column">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:${ink};color:#fff"><tr>
    <td style="padding:22px 36px">${logo ? `<img src="${logo}" alt="${esc(SHOP.name)}" width="120" style="display:block">` : `<b style="font-size:22px">${esc(SHOP.name)}</b>`}
      <div style="font-size:11px;opacity:.65;margin-top:8px;line-height:1.6">Custom 3D-printed keyrings · ${esc(SHOP.city)}<br>WhatsApp ${WA} · www.keydify.com</div></td>
    <td style="padding:22px 36px;text-align:right"><div style="font-size:12px;letter-spacing:4px;opacity:.7">${paid ? 'INVOICE · PAID IN FULL' : 'MEMO / INVOICE'}</div>
      <div style="font-size:24px;font-weight:700;margin-top:6px">${esc(id || '—')}</div><div style="font-size:13px;opacity:.7;margin-top:3px">${esc(date)}</div></td></tr></table>
  <table width="100%" cellpadding="0" cellspacing="0" style="border-bottom:1px solid ${line}"><tr>
    <td style="padding:12px 36px;vertical-align:top"><div style="font-size:11px;letter-spacing:2px;color:${muted}">BILL TO</div>
      <div style="font-size:19px;font-weight:700;margin-top:5px">${esc(cust.name || '—')}${isMember ? ` <span style="${TAG}">★ MEMBER</span>` : ''}</div>
      <div style="font-size:14px;margin-top:3px">${esc(cust.phone)}</div>
      <div style="font-size:14px;color:${muted};margin-top:3px">${esc(cust.address)}</div></td>
    <td style="padding:12px 36px;vertical-align:top;text-align:right"><div style="font-size:11px;letter-spacing:2px;color:${muted}">DELIVERY</div>
      <div style="font-size:14px;font-weight:600;margin-top:5px">${AREA[cust.area]}</div>
      ${cust.note ? `<div style="font-size:13px;color:${muted};margin-top:5px">Note: ${esc(cust.note)}</div>` : ''}</td></tr></table>
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:0 36px">
    <tr><td colspan="2" style="padding:12px 0 6px;font-size:11px;letter-spacing:2px;color:${muted}">ITEM</td><td style="padding:12px 0 6px;font-size:11px;letter-spacing:2px;color:${muted};text-align:right">AMOUNT</td></tr>
    ${rows.map((r) => `<tr>
      <td style="padding:9px 14px 9px 0;border-top:1px solid ${line};width:73px;vertical-align:top">${(pdf ? r.pdfImg : r.img) ? `<img src="${pdf ? r.pdfImg : r.img}" alt="" width="73" height="56" style="display:block;width:73px;height:56px;object-fit:cover;border-radius:12px;background:#E7E6E0">` : ''}</td>
      <td style="padding:9px 0;border-top:1px solid ${line};vertical-align:top"><div style="font-size:15px;font-weight:700">${esc(r.title)}${r.nfc ? ` <span style="${TAG}">NFC CHIP</span>` : ''}</div>
        ${r.spec ? `<div style="font-size:12.5px;color:${muted};margin-top:4px">${esc(r.spec)}</div>` : ''}
        <div style="font-size:12.5px;color:${muted};margin-top:4px">${r.q} × ${m(r.unit)}</div></td>
      <td style="padding:9px 0;border-top:1px solid ${line};vertical-align:top;text-align:right;font-size:15px;font-weight:700;white-space:nowrap">${m(r.unit * r.q)}</td></tr>`).join('')}
  </table>
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:10px 36px 0"><tr><td width="45%" style="vertical-align:top;border-top:1px solid ${ink};padding-top:10px"><div style="padding-right:22px">${t.saved ? `<div style="font-size:11px;letter-spacing:2px;color:${green};font-weight:700;margin:3px 0 6px">YOUR SAVINGS</div><div style="background:${lime};color:${green};border:1px solid #D7F2A4;border-radius:14px;padding:10px 14px">
        <table width="100%" cellpadding="0" cellspacing="0" style="font-size:12px;color:${green}">
          <tr><td style="padding:1px 0">Price without discounts</td><td style="text-align:right;text-decoration:line-through">${m(t.total + t.saved)}</td></tr>
          ${t.free && t.charge ? `<tr><td style="padding:1px 0">Free delivery</td><td style="text-align:right">${m(t.charge)}</td></tr>` : ''}
          ${t.off ? `<tr><td style="padding:1px 0">Member discount</td><td style="text-align:right">${m(t.off)}</td></tr>` : ''}
          ${t.bigOff ? `<tr><td style="padding:1px 0">Loyal membership discount</td><td style="text-align:right">${m(t.bigOff)}</td></tr>` : ''}
          ${t.round ? `<tr><td style="padding:1px 0">Rounded off</td><td style="text-align:right">${m(t.round)}</td></tr>` : ''}
          ${t.extra ? `<tr><td style="padding:1px 0">${esc(extraLabel || 'Extra discount')}</td><td style="text-align:right">${m(t.extra)}</td></tr>` : ''}
          <tr><td colspan="2" style="padding:8px 0 0;border-top:1px solid rgba(18,18,18,.2)">
            <div style="font-size:11px;letter-spacing:2px;font-weight:700">YOU SAVED</div>
            <div style="margin-top:2px;white-space:nowrap"><span style="font-size:28px;font-weight:800;line-height:1.1">${m(t.saved)}</span>
              <span style="display:inline-block;vertical-align:middle;margin:-4px 0 0 8px;padding:3px 10px;border-radius:20px;background:#121212;color:#fff;font-size:12px;font-weight:800">${Math.round(t.saved * 100 / (t.total + t.saved))}% OFF</span></div></td></tr>
        </table></div>` : ''}</div></td><td style="border-top:1px solid ${ink};padding-top:10px;vertical-align:top">
    <table width="100%" cellpadding="0" cellspacing="0">
      ${sumRow(`Items subtotal (${t.count} item${t.count === 1 ? '' : 's'})`, m(t.sub), ink, true)}
      ${sumRow(`Delivery charge · ${AREA[cust.area]}`, m(t.charge))}
      ${t.free && t.charge ? sumRow(`Free delivery${isMember ? ' (member)' : ''}`, '−' + m(t.charge), green) : sumRow(`Free delivery${t.need ? ` (orders from ${m(t.need)})` : ''}`, 'Not applied', muted)}
      ${t.off ? sumRow(`Member discount (${pdf ? t.offLabel.replace(/৳/g, 'Tk ') : t.offLabel})`, '−' + m(t.off), green) : sumRow('Member discount', isMember ? 'Not applied' : 'Members only', muted)}
      ${t.bigOff ? sumRow('Loyal membership discount', '−' + m(t.bigOff), green) : sumRow('Loyal membership discount', 'Not applied', muted)}
      ${t.round ? sumRow('Rounded off', '−' + m(t.round), green) : ''}
      ${t.extra ? sumRow(esc(extraLabel || 'Extra discount'), '−' + m(t.extra), green) : ''}
      ${t.card ? sumRow('Membership invitation card', 'Free gift', green) : ''}
      <tr><td style="padding:10px 0 2px;font-size:16px;font-weight:800;border-top:1px solid ${line}">Total</td><td style="padding:10px 0 2px;text-align:right;font-size:26px;font-weight:800;border-top:1px solid ${line}">${m(t.total)}</td></tr>
    </table></td></tr></table>
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:14px 36px 0"><tr>
    <td width="50%" style="padding-right:7px"><div style="border:1px solid #D7F2A4;background:${lime};border-radius:14px;padding:10px 16px"><div style="font-size:11px;letter-spacing:2px;color:${green};font-weight:700">${paid ? 'PAID IN FULL' : 'ADVANCE · PAID'}</div><div style="font-size:22px;font-weight:800;margin-top:2px;color:${green}">${m(got)}</div></div></td>
    <td width="50%" style="padding-left:7px"><div style="border:1px solid ${red};border-radius:14px;padding:10px 16px"><div style="font-size:11px;letter-spacing:2px;color:${red};font-weight:700">${paid ? 'DUE' : 'DUE · ON DELIVERY'}</div><div style="font-size:22px;font-weight:800;margin-top:2px;color:${red}">${m(due)}</div></div></td>
  </tr></table>
  <div style="margin:12px 36px 0;background:#F6F5F0;border-radius:14px;padding:10px 16px;font-size:13px;line-height:1.5">
    ${paid ? (pdf ? `Full payment of <b>${m(got)}</b> received. Nothing is due on delivery. Thank you!`
      : `<span lang="bn">♥&#xFE0E; সম্পূর্ণ <b>${m(got)}</b> payment পেয়েছি। Delivery-তে কিছু pay করতে হবে না। ধন্যবাদ! ✓</span>`)
    : pdf
    ? `Advance of <b>${m(t.advance)}</b> received to confirm this customised order. The remaining <b>${m(due)}</b> is paid in cash on delivery.`
    : `<span lang="bn">♥&#xFE0E; এই customised order confirm করতে <b>${m(t.advance)}</b> advance পেয়েছি। বাকি <b>${m(due)}</b> delivery পাওয়ার পর Cash on Delivery-তে pay করবেন। ✓</span>`}
  </div>
  <div style="flex:1;min-height:18px"></div>
  <div style="margin:0 36px;border:1px solid ${line};border-radius:16px;padding:10px 16px">
    <div style="font-size:11px;letter-spacing:2px;color:${ink};font-weight:700;margin-bottom:6px">RETURN &amp; REFUND POLICY</div>
    <ol style="margin:0;padding-left:18px;font-size:10.5px;color:${muted};line-height:1.4">${MEMO_POLICY.map((x) => `<li style="margin:1px 0">${esc(x)}</li>`).join('')}</ol>
  </div>
  <table width="100%" cellpadding="0" cellspacing="0" style="margin-top:12px;background:${ink};color:#fff"><tr>
    <td style="padding:14px 36px;font-size:11px;line-height:1.6"><b style="font-size:12px">${esc(SHOP.name)}</b> · <span style="opacity:.7">${esc(SHOP.city)}</span><br><span style="opacity:.7">Thank you for your order!</span></td>
    <td style="padding:14px 36px;font-size:11px;line-height:1.6;text-align:right;opacity:.85">WhatsApp ${WA}<br>www.keydify.com · fb.com/keydify.dhaka · @keydify.dhaka</td></tr></table>
</div>`;
}
