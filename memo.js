// ── MEMO (invoice) page, opened from the "Memo" link in a WhatsApp order ──
// Only the shop can open it: username + password, then a 6-digit code emailed to the shop (see _worker.js).
// The first visit sets the username and password, after an emailed code.
// Every price is worked out again here from the items, so an edited link can't change what is charged.
import { SHOP, ADVANCE } from './config.js?v=20261215-22';
import { PRODUCTS, CARD_IMG, esc, tk } from './products.js?v=20261215-22';

const API = location.hostname.endsWith('keydify.com') ? '' : 'https://www.keydify.com';
const SESSION = 'kd-memo-session';
const session = () => { try { const s = JSON.parse(sessionStorage.getItem(SESSION) || 'null'); return s && s.exp > Date.now() ? s : null; } catch { return null; } };
const post = async (path, body) => {
  const r = await fetch(API + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Something went wrong. Try again.');
  return j;
};
const JPG_ITEMS = ['name', 'nfc', 'plate', 'bag'];
const AREA = { dhaka: 'Inside Dhaka', outside: 'Outside Dhaka' };

const CSS = `<style>
.memo-wrap{padding:8px 16px 40px;display:flex;flex-direction:column;gap:14px}
.memo-login{background:#fff;border-radius:22px;padding:26px 20px;display:flex;flex-direction:column;gap:12px;box-shadow:0 10px 30px rgba(20,20,20,.06);margin-top:16px}
.memo-login h1{font-size:26px;margin:0}
.memo-actions{display:grid;grid-template-columns:1fr 1fr;gap:10px}.memo-actions button{font-size:15px;white-space:nowrap}
.memo-paper{background:#fff;border-radius:22px;overflow:hidden;box-shadow:0 14px 40px rgba(20,20,20,.08)}
.memo-out a{word-break:break-all}
@media print{body *{visibility:hidden}.memo-paper,.memo-paper *{visibility:visible}.memo-paper{position:absolute;left:0;top:0;width:100%;box-shadow:none}}
</style>`;

export async function renderMemo($app, code, d) {
  let data;
  try { data = JSON.parse(d.unb64u(code)); } catch { data = null; }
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
    return { ...i, p: i.p, st, title: p.label(st), spec: p.spec(st), unit: p.price(st) };
  });
  const sub = rows.reduce((a, r) => a + r.unit * r.q, 0), count = rows.reduce((a, r) => a + r.q, 0);
  const t = d.calcTotals(count, sub, cust.area, isMember);
  const at = data.at && !Number.isNaN(Date.parse(data.at)) ? new Date(data.at) : new Date();
  const id = clean(data.id, 30);

  // Pictures: the customer's own photo when there is one, the flat print design for name / NFC / plate /
  // backpack keychains, and the product photo for the rest.
  const flat = await import('./flat-design.js?v=20261215-22').catch(() => null);
  await Promise.all(rows.map(async (r) => {
    const drive = d.PHOTO_PIDS.includes(r.p) && (r.s.photoIds || []).find((x) => d.DRIVE_ID.test(x));
    if (drive) { r.img = d.drivePic(drive, 400); r.pdfImg = `drive:${drive}`; return; }
    if (JPG_ITEMS.includes(r.p) && flat) { try { const j = await flat.flatJPG(r.p, r.st, 'front'); r.img = await dataUrl(j.blob); r.pdfImg = r.img; r.fit = 'contain'; return; } catch { /* falls back to the product photo */ } }
    r.img = CARD_IMG[r.p] || ''; r.pdfImg = await dataUrl(await (await fetch(r.img)).blob()).catch(() => '');
  }));
  const logo = await fetch('brand/logo.png').then((x) => x.blob()).then(dataUrl).catch(() => '');
  const info = { id, at, cust, rows, t, isMember, logo };

  $app.innerHTML = `${CSS}<section class="memo-wrap">
    <div class="memo-paper">${memoHTML(info, false)}</div>
    <div class="memo-actions">
      <button type="button" class="cta" data-memo="save">Save to Google Drive</button>
      <button type="button" class="opt" data-memo="print">Print / PDF</button>
    </div>
    <div class="memo-out small" role="status"></div>
    <button type="button" class="opt" data-memo="logout" style="justify-self:start">Log out of memo</button>
  </section>`;
  const out = $app.querySelector('.memo-out');
  $app.querySelector('[data-memo=print]').onclick = () => print();
  $app.querySelector('[data-memo=logout]').onclick = () => { sessionStorage.removeItem(SESSION); renderMemo($app, code, d); };
  $app.querySelector('[data-memo=save]').onclick = async (ev) => {
    const btn = ev.currentTarget, s = session();
    if (!s) return login($app, () => renderMemo($app, code, d));
    btn.disabled = true; btn.textContent = 'Saving…'; out.textContent = '';
    try {
      const html = `<!DOCTYPE html><html><head><meta charset="utf-8"></head><body style="margin:0">${memoHTML(info, true)}</body></html>`;
      const r = await post('/api/memo/save', { token: s.token, id, phone: cust.phone, html });
      out.innerHTML = `✅ Saved as <b>${esc(r.name || '')}</b> in <b>${esc(r.folder || 'Invoice')}</b>. <a href="${esc(r.url || '#')}" target="_blank" rel="noopener">Open in Drive</a>`;
      btn.textContent = 'Saved';
    } catch (e) {
      if (/log in/i.test(e.message)) sessionStorage.removeItem(SESSION);
      out.innerHTML = `<span class="error">${esc(e.message)}</span>`; btn.disabled = false; btn.textContent = 'Save to Google Drive';
    }
  };
}

// Log in: username + password, then the code emailed to the shop. The very first time (no password yet)
// and after "Forgot password", the emailed code comes first and then the shop picks a username and password.
async function login($app, done) {
  $app.innerHTML = `${CSS}<section class="memo-wrap"><div class="memo-login"><p class="lede">Loading…</p></div></section>`;
  let setup = true;
  try { setup = (await post('/api/memo/status', {})).setup; } catch (e) { $app.querySelector('.memo-login').innerHTML = `<h1>Keydify memo</h1><p class="error">${esc(e.message)}</p>`; return; }
  return setup ? passwordStep($app, done) : setStep($app, done, false);
}
const box = ($app, html) => { $app.innerHTML = `${CSS}<section class="memo-wrap"><form class="memo-login" autocomplete="on">${html}<p class="error" data-err style="margin:0"></p></form></section>`; return $app.querySelector('form'); };
const busy = (btn, text) => { const old = btn.textContent; btn.disabled = true; btn.textContent = text; return () => { btn.disabled = false; btn.textContent = old; }; };
function passwordStep($app, done) {
  const f = box($app, `<h1>Keydify memo</h1><p class="small muted" style="margin:0">Shop only. Log in to see and save this invoice.</p>
    <label class="stack" style="gap:4px"><span class="label">Username</span><input class="input" name="username" autocomplete="username" autocapitalize="none" required></label>
    <label class="stack" style="gap:4px"><span class="label">Password</span><input class="input" name="password" type="password" autocomplete="current-password" required></label>
    <button class="cta" type="submit">Send code to email</button>
    <button class="opt" type="button" data-forgot>Forgot password?</button>`);
  const err = f.querySelector('[data-err]');
  f.querySelector('[data-forgot]').onclick = () => setStep($app, done, true);
  f.onsubmit = async (ev) => {
    ev.preventDefault(); err.textContent = '';
    const undo = busy(f.querySelector('[type=submit]'), 'Sending code…');
    try { const { challenge } = await post('/api/memo/login', { user: f.username.value, pass: f.password.value }); codeStep($app, done, challenge, false); }
    catch (e) { err.textContent = e.message; undo(); }
  };
}
// First-time setup or a password reset: the emailed code proves it's the shop.
function setStep($app, done, reset) {
  const f = box($app, `<h1>${reset ? 'Reset password' : 'Set up the memo'}</h1>
    <p class="small muted" style="margin:0">${reset ? 'We email a code to the shop. With it you can pick a new username and password.' : 'No password yet. We email a code to the shop, then you pick the username and password for memo links.'}</p>
    <button class="cta" type="submit">Send code to email</button>${reset ? '<button class="opt" type="button" data-back>Back to log in</button>' : ''}`);
  const err = f.querySelector('[data-err]');
  f.querySelector('[data-back]')?.addEventListener('click', () => passwordStep($app, done));
  f.onsubmit = async (ev) => {
    ev.preventDefault(); err.textContent = '';
    const undo = busy(f.querySelector('[type=submit]'), 'Sending code…');
    try { const { challenge } = await post('/api/memo/login', { reset: true }); codeStep($app, done, challenge, true); }
    catch (e) { err.textContent = e.message; undo(); }
  };
}
function codeStep($app, done, challenge, setting) {
  const f = box($app, `<h1>Check your email</h1><p class="small muted" style="margin:0">We sent a 6-digit code to the shop's Gmail. It works for 5 minutes.</p>
    <label class="stack" style="gap:4px"><span class="label">Code</span><input class="input" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" required></label>
    ${setting ? `<label class="stack" style="gap:4px"><span class="label">New username</span><input class="input" name="username" autocomplete="username" autocapitalize="none" minlength="3" maxlength="30" required></label>
    <label class="stack" style="gap:4px"><span class="label">New password <span class="muted" style="font-weight:400">(8 or more characters)</span></span><input class="input" name="password" type="password" autocomplete="new-password" minlength="8" required></label>
    <label class="stack" style="gap:4px"><span class="label">Type the password again</span><input class="input" name="password2" type="password" autocomplete="new-password" minlength="8" required></label>` : ''}
    <button class="cta" type="submit">${setting ? 'Save and open memo' : 'Open memo'}</button>`);
  const err = f.querySelector('[data-err]');
  f.code.focus();
  f.onsubmit = async (ev) => {
    ev.preventDefault(); err.textContent = '';
    if (setting && f.password.value !== f.password2.value) { err.textContent = "The two passwords don't match."; return; }
    const undo = busy(f.querySelector('[type=submit]'), 'Checking…');
    try {
      const s = await post('/api/memo/verify', { challenge, code: f.code.value, ...(setting ? { user: f.username.value, pass: f.password.value } : {}) });
      sessionStorage.setItem(SESSION, JSON.stringify(s)); done();
    } catch (e) { err.textContent = e.message; undo(); if (/expired/i.test(e.message)) setTimeout(() => login($app, done), 1500); }
  };
}

const dataUrl = (blob) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(blob); });

// The memo itself. Tables and inline styles only, so the same HTML looks right on screen and in the
// PDF Google Drive makes from it. The PDF uses "Tk" and English, which its fonts can always show.
function memoHTML({ id, at, cust, rows, t, isMember, logo }, pdf) {
  const m = (n) => (pdf ? 'Tk ' + Number(n).toLocaleString('en-IN') : tk(n));
  const ink = '#121212', muted = '#6B6A66', line = '#ECEAE4', green = '#1F7A4D', red = '#C0392B', font = "font-family:'Helvetica Neue',Arial,sans-serif";
  const date = at.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Dhaka' });
  const sumRow = (label, val, color = ink, bold = false) => `<tr><td style="padding:5px 0;color:${color === ink ? muted : color};font-size:13px">${label}</td><td style="padding:5px 0;text-align:right;color:${color};font-size:13px;${bold ? 'font-weight:700' : ''}">${val}</td></tr>`;
  const due = t.total - t.advance;
  return `<div style="${font};color:${ink};background:#fff">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:${ink};color:#fff"><tr>
    <td style="padding:22px 22px">${logo ? `<img src="${logo}" alt="${esc(SHOP.name)}" width="86" style="display:block">` : `<b>${esc(SHOP.name)}</b>`}</td>
    <td style="padding:22px 22px;text-align:right"><div style="font-size:11px;letter-spacing:3px;opacity:.7">MEMO / INVOICE</div>
      <div style="font-size:18px;font-weight:700;margin-top:4px">${esc(id || '—')}</div><div style="font-size:12px;opacity:.7;margin-top:2px">${esc(date)}</div></td></tr></table>
  <table width="100%" cellpadding="0" cellspacing="0" style="border-bottom:1px solid ${line}"><tr>
    <td style="padding:18px 22px;vertical-align:top"><div style="font-size:10px;letter-spacing:2px;color:${muted}">BILL TO</div>
      <div style="font-size:16px;font-weight:700;margin-top:4px">${esc(cust.name || '—')}${isMember ? ` <span style="font-size:10px;font-weight:700;background:#FFE9A8;color:#7A5A00;border-radius:20px;padding:2px 8px;vertical-align:middle">★ MEMBER</span>` : ''}</div>
      <div style="font-size:13px;margin-top:2px">${esc(cust.phone)}</div>
      <div style="font-size:13px;color:${muted};margin-top:2px">${esc(cust.address)}</div></td>
    <td style="padding:18px 22px;vertical-align:top;text-align:right"><div style="font-size:10px;letter-spacing:2px;color:${muted}">DELIVERY</div>
      <div style="font-size:13px;font-weight:600;margin-top:4px">${AREA[cust.area]}</div>
      ${cust.note ? `<div style="font-size:12px;color:${muted};margin-top:4px">Note: ${esc(cust.note)}</div>` : ''}</td></tr></table>
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:0 22px">
    <tr><td colspan="2" style="padding:14px 0 6px;font-size:10px;letter-spacing:2px;color:${muted}">ITEM</td><td style="padding:14px 0 6px;font-size:10px;letter-spacing:2px;color:${muted};text-align:right">AMOUNT</td></tr>
    ${rows.map((r) => `<tr>
      <td style="padding:10px 12px 10px 0;border-top:1px solid ${line};width:64px;vertical-align:top">${(pdf ? r.pdfImg : r.img) ? `<img src="${pdf ? r.pdfImg : r.img}" alt="" width="64" height="64" style="display:block;width:64px;height:64px;object-fit:${r.fit || 'cover'};border-radius:12px;background:#F2F1EC">` : ''}</td>
      <td style="padding:10px 0;border-top:1px solid ${line};vertical-align:top"><div style="font-size:14px;font-weight:700">${esc(r.title)}</div>
        <div style="font-size:12px;color:${muted};margin-top:3px">${esc(r.spec)}</div>
        <div style="font-size:12px;color:${muted};margin-top:3px">${r.q} × ${m(r.unit)}</div></td>
      <td style="padding:10px 0;border-top:1px solid ${line};vertical-align:top;text-align:right;font-size:14px;font-weight:700;white-space:nowrap">${m(r.unit * r.q)}</td></tr>`).join('')}
  </table>
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:8px 22px 0"><tr><td style="border-top:2px solid ${ink};padding-top:8px">
    <table width="100%" cellpadding="0" cellspacing="0">
      ${sumRow(`Items (${t.count})`, m(t.sub))}
      ${t.card ? sumRow('Membership invitation card', 'Free', green) : ''}
      ${sumRow(`Delivery · ${AREA[cust.area]}`, m(t.charge))}
      ${t.free && t.charge ? sumRow(`Free delivery${isMember ? ' (member)' : ''}`, '−' + m(t.charge), green) : ''}
      ${t.off ? sumRow(`Member discount (${pdf ? t.offLabel.replace(/৳/g, 'Tk ') : t.offLabel})`, '−' + m(t.off), green) : ''}
      ${t.bigOff ? sumRow('Loyal membership discount', '−' + m(t.bigOff), green) : ''}
      ${t.round ? sumRow('Rounded off', '−' + m(t.round), green) : ''}
      <tr><td style="padding:10px 0 4px;font-size:16px;font-weight:800;border-top:1px solid ${line}">Total</td><td style="padding:10px 0 4px;text-align:right;font-size:20px;font-weight:800;border-top:1px solid ${line}">${m(t.total)}</td></tr>
      ${t.saved ? `<tr><td colspan="2" style="padding:6px 0 0"><div style="background:#E8F5EE;color:${green};border-radius:12px;padding:9px 12px;font-size:13px;font-weight:700;text-align:center">Total saved: ${m(t.saved)}</div></td></tr>` : ''}
    </table></td></tr></table>
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:14px 22px 0"><tr>
    <td width="50%" style="padding-right:5px"><div style="border:1.5px solid ${green};border-radius:14px;padding:11px 12px"><div style="font-size:10px;letter-spacing:2px;color:${green};font-weight:700">ADVANCE · PAID</div><div style="font-size:19px;font-weight:800;margin-top:3px;color:${green}">${m(t.advance)}</div></div></td>
    <td width="50%" style="padding-left:5px"><div style="border:1.5px solid ${red};border-radius:14px;padding:11px 12px"><div style="font-size:10px;letter-spacing:2px;color:${red};font-weight:700">DUE · ON DELIVERY</div><div style="font-size:19px;font-weight:800;margin-top:3px;color:${red}">${m(due)}</div></div></td>
  </tr></table>
  <div style="margin:14px 22px 0;background:#F6F5F0;border-radius:14px;padding:12px 14px;font-size:13px;line-height:1.55">
    ${pdf
    ? `Advance of <b>${m(t.advance)}</b> received to confirm this customised order. The remaining <b>${m(due)}</b> is paid in cash on delivery.`
    : `<span lang="bn">💙 এই customised order confirm করতে <b>${m(t.advance)}</b> advance পেয়েছি। বাকি <b>${m(due)}</b> delivery পাওয়ার পর Cash on Delivery-তে pay করবেন। ✅</span>`}
  </div>
  <div style="padding:16px 22px 22px;font-size:11px;color:${muted};text-align:center">Thank you for ordering from ${esc(SHOP.name)} · Custom items can't be returned unless they arrive damaged.</div>
</div>`;
}
