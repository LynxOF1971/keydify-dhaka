import { SHOP, DELIVERY, MEMBERSHIP, REAL_PHOTOS, PRICES, BIG_ORDER, ADVANCE } from './config.js?v=20261215-104';
import { PRODUCTS, ORDER, CARD_IMG, UI, KIT, esc, tk, extrude, C, N, COLORS, jerseyJPG } from './products.js?v=20261215-104';

// ── storage (wrapped: private mode can throw) ──────────────
// Count whole letters, so a Bangla letter with its vowel sign counts once.
const SEG = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('bn', { granularity: 'grapheme' }) : null;
const glyphs = (t) => (SEG ? [...SEG.segment(t)].length : [...t].length);

const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
};

// Customer photos saved in the shop's Google Drive (portrait and custom design keychains).
const PHOTO_PIDS = ['portrait', 'custom', 'book'];
const DRIVE_ID = /^[\w-]{20,80}$/;
const drivePic = (id, w = 1200) => `https://drive.google.com/thumbnail?id=${encodeURIComponent(id)}&sz=w${w}`;

// ── shop info shown on the home page and in the bag ────────
const MATERIAL_HTML = `<section class="card tight info-card">
  <h2>✨ Material: Premium PLA+ Plastic</h2>
  <ul class="perks"><li>💧 Waterproof</li><li>💪 Solid &amp; durable — <span lang="bn">ভাঙবে না</span></li><li>🎨 Color long-lasting — <span lang="bn">রং উঠবে না</span></li></ul>
</section>`;
const PAYMENT_HTML = `<section class="card tight info-card" lang="bn">
  <p><b>💙 Product-এর মূল্য সম্পূর্ণ Cash on Delivery-তেই পরিশোধ করতে পারবেন।</b></p>
  <p>যেহেতু product-টি আপনার জন্য customised করে তৈরি করা হবে, তাই order confirm করতে <span id="advnote">অল্প কিছু টাকা advance করতে হবে (কত টাকা, তা Bag-এ দেখাবে)</span>। 🚚</p>
  <p>বাকি product-এর টাকা delivery পাওয়ার পর pay করবেন। ✅</p>
</section>`;

// ── app state ─────────────────────────────────────────────
let NAME = store.get('ly-name', 'Jisan');
const STATES = {};
const stateOf = (pid) => (STATES[pid] ||= PRODUCTS[pid].init(NAME));
const UNDO = {};
let undoField = null;
function rememberUndo(pid) {
  const history = UNDO[pid] ||= [];
  history.push({ state: JSON.parse(JSON.stringify(stateOf(pid))), name: NAME });
  if (history.length > 30) history.shift();
}
function undoCustomization(pid) {
  const prev = UNDO[pid]?.pop();
  if (!prev) return;
  STATES[pid] = prev.state;
  NAME = prev.name;
  store.set('ly-name', NAME);
  undoField = null;
  for (const id of ['home-name', 'pname']) {
    const input = document.getElementById(id);
    if (input) { input.value = NAME; updateCount(input); }
  }
  refresh(true);
  toast('Last change undone');
}
let homePid = 'name';
const ARROW_UNUSED = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7M8 7h9v9"/></svg>';
// Shop card: product photo, price tag, name. Used for the home picker (radio) and "Buy more" (link).
const shopCard = (id, attrs, tag = 'button') => { const q = PRODUCTS[id];
  return `<${tag} class="pcard${q.badge ? ' hot' : ''}" aria-label="${esc(q.title)}${q.badge ? `, ${esc(q.badge)}` : ''}, from ${esc(q.from)}" ${attrs}><img class="pthumb" src="${CARD_IMG[id] || ''}" alt="" loading="lazy" decoding="async" width="104" height="104">${q.badge ? `<span class="embers" aria-hidden="true">${'<i></i>'.repeat(7)}</span><span class="phot" aria-hidden="true">Best seller</span>` : ''}
    <b>${esc(q.title.replace(/ keychain$| keyring$| design$/, '').replace('Number plate', 'Plate'))}</b><span class="price">${esc(q.from.replace(/ \+ .*/, '+'))}</span></${tag}>`; };
let cart = store.get('ly-cart', []);
// Bags saved before a price change pick up today's prices.
cart.forEach((i) => { try { const n = PRODUCTS[i.pid]?.price({ ...PRODUCTS[i.pid].init(i.st?.name || ''), ...i.st }); if (Number.isFinite(n) && n > 0) i.unit = n; } catch {} });
// Portrait photos make the saved bag big. If the browser can't hold it, the bag is saved without them
// (they stay in this visit's memory), so the rest of the bag is never lost.
// Photos make the saved bag big. If it doesn't fit in the browser's storage, photos are left out of the saved
// copy one at a time, newest first, so the rest are still kept (the bag on screen keeps them all until a reload).
const saveCart = () => {
  if (!store.set('ly-cart', cart)) {
    const copy = cart.map((i) => ({ ...i, ...(i.pics ? { pics: [...i.pics] } : {}) }));
    for (let k = copy.length - 1; k >= 0; k--) {
      while (copy[k].pics?.length) { copy[k].pics.pop(); if (!copy[k].pics.length) delete copy[k].pics; if (store.set('ly-cart', copy)) { renderTopbar(); return; } }
    }
    store.set('ly-cart', copy);
  }
  renderTopbar();
};
// A portrait or custom design whose photos couldn't be kept asks for them in WhatsApp instead.
cart.forEach((i) => { if (PHOTO_PIDS.includes(i.pid) && i.pid !== 'book' && !i.pics?.length && !i.up?.some(Boolean) && i.st?.photoCount) { i.st.photoCount = 0; i.spec = PRODUCTS[i.pid].spec({ ...i.st, photos: [] }); } });
const cartCount = () => cart.reduce((a, i) => a + i.qty, 0);

const $app = document.getElementById('app');
const $top = document.getElementById('topbar');
const $toast = document.getElementById('toast');
let route = { name: 'home' };

const ICON = {
  back: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>',
  bag: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 8h14l-1.2 12.5H6.2z"/><path d="M9 10V6.5a3 3 0 0 1 6 0V10"/></svg>',
  clear: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  next: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>',
  logo: '<svg width="26" height="26" viewBox="0 0 28 28" aria-hidden="true"><circle cx="9" cy="14" r="6" fill="none" stroke="#121212" stroke-width="3"/><rect x="12" y="8" width="14" height="12" rx="4" fill="#FF5B1F"/></svg>',
  camera: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>',
  undo: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7v6h6"/><path d="M4.5 12a8 8 0 1 0 2-5.3L3 10"/></svg>',
  check: '<svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
};

// products.js shows short messages through this (e.g. when no more symbols fit).
UI.toast = (msg) => toast(msg);
function toast(msg) {
  $toast.textContent = msg;
  $toast.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => $toast.classList.remove('show'), 1800);
}

function trackMeta(event, params = {}) {
  if (typeof window.fbq === 'function') window.fbq('track', event, params);
}

function trackProductView(pid) {
  const p = PRODUCTS[pid];
  if (!p) return;
  trackMeta('ViewContent', {
    content_name: p.title,
    content_ids: [pid],
    content_type: 'product',
    currency: 'BDT',
    value: p.price(stateOf(pid)),
  });
}

// ── top bar ───────────────────────────────────────────────
function renderTopbar() {
  const n = cartCount();
  const bagBtn = `<a href="#/bag" class="icon-btn dark" aria-label="Bag, ${n} item${n === 1 ? '' : 's'}">${ICON.bag}${n ? `<span class="badge">${n}</span>` : ''}</a>`;
  if (route.name === 'home') {
    $top.innerHTML = `<a href="#/" class="brand" aria-label="${esc(SHOP.name)} home"><img src="brand/logo.png" alt="${esc(SHOP.name)}" width="80" height="44"></a>${bagBtn}`;
  } else {
    $top.innerHTML = `<a href="#/" class="icon-btn" aria-label="Back to home">${ICON.back}</a><a href="#/" class="brand" aria-label="${esc(SHOP.name)} home"><img src="brand/logo.png" alt="${esc(SHOP.name)}" width="80" height="44"></a>${route.name === 'bag' ? '<span style="width:44px"></span>' : bagBtn}`;
  }
}

// ── shared preview stage ──────────────────────────────────
function stageHTML(pid, st) {
  const p = PRODUCTS[pid], ch = p.chips ? p.chips(st) : {};
  const photos = REAL_PHOTOS?.[pid] || [];
  return `<span class="chip live">Live preview</span>
    ${photos.length ? `<button type="button" class="chip photo-btn" data-act="photos" data-val="${pid}"${p.seg ? ' style="top:56px"' : ''}>${ICON.camera}Real photo${photos.length > 1 ? 's' : ''}</button>` : ''}
    ${p.seg ? p.seg(st) : ''}
    <div class="floor" aria-hidden="true"></div>
    ${p.stageExtra ? p.stageExtra(st) : ''}
    <div class="pv"${p.pvStyle ? ` style="${p.pvStyle}"` : ''}><div class="rot" data-tx="${p.tiltX ?? 14}">${p.custom3d ? p.preview(st) : extrude(p.preview(st), p.baseColor?.(st), undefined, undefined, p.back?.(st))}</div></div>
    ${ch.bl ? `<span class="chip bl hint">${esc(ch.bl)}</span>` : ''}
    ${ch.br ? `<span class="chip br">${esc(ch.br)}</span>` : ''}
    ${ch.tap ? `<button type="button" class="chip bl" data-act="tap" style="border:0;min-height:40px;padding:0 14px;background:#121212;color:#fff;font-weight:600">${esc(ch.tap)}</button>` : ''}
    ${ch.nav ? `<div style="position:absolute;right:10px;bottom:10px;display:flex;gap:6px;z-index:4">
        <button type="button" class="icon-btn" data-act="prev" aria-label="Previous page" style="width:40px;height:40px">${ICON.back}</button>
        <button type="button" class="icon-btn" data-act="next" aria-label="Next page" style="width:40px;height:40px">${ICON.next}</button></div>` : ''}`;
}

// ── shared: options, price summary and bar for one product ──
const nameFieldHTML = (p, st, id) => {
  const nf = p.nameField, key = nf.key || 'name';
  return `<div class="stack" style="gap:6px">
      <div class="field-head"><label for="${id}">${esc(nf.label)}</label><span class="small muted" data-count>${glyphs(st[key])}/${nf.max}</span></div>
      <div class="big-input"><input id="${id}" data-bind="${key}" data-max="${nf.max}" maxlength="${nf.max * 3}" value="${esc(st[key])}" placeholder="${esc(nf.placeholder)}" autocomplete="off"${nf.upper ? ' autocapitalize="characters" style="text-transform:uppercase;letter-spacing:.06em"' : ''}></div>
    </div>`;
};
function paint(pid, all) {
  const p = PRODUCTS[pid], st = stateOf(pid);
  // Building the options also lists the colour pickers (UI.colors). Typing doesn't change them, so skip it then.
  let optionsHTML = '';
  if (all || !UI.colors.length) { UI.colors = []; optionsHTML = p.options(st); }
  document.getElementById('preview').innerHTML = stageHTML(pid, st);
  paintColors();
  if (all) {
    // On home the big name box covers every product except the plate, which needs its own number field.
    const extra = route.name === 'home' && p.nameField?.key ? nameFieldHTML(p, st, 'pname') : '';
    document.getElementById('options').innerHTML = `<h2>Customize your ${esc(p.id === 'clicker' ? p.title : p.title.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase()))}</h2>${extra}${optionsHTML}`;
  }
  const undoButton = document.querySelector('#undo-bar .undo-chip');
  if (undoButton) undoButton.disabled = !UNDO[pid]?.length;
  const lines = p.lines(st), price = p.price(st), err = st._tried ? p.check(st) : '', cut = cutNote(pid, st);
  document.getElementById('summary').innerHTML = lines.map(([l, v]) => `<div class="row${v < 0 ? ' saving' : ''}"><span class="muted">${esc(l)}</span><span>${v === 0 ? 'Free' : v < 0 ? `−${tk(-v)}` : tk(v)}</span></div>`).join('')
    + `<div class="row total"><span>Total</span><span>${tk(price)}</span></div>${cut ? `<p class="note" role="status" style="margin:4px 0 0">${esc(cut)}</p>` : ''}${err ? `<p class="error" role="alert">${esc(err)}</p>` : ''}`;
  document.getElementById('bar').innerHTML = `<div class="info"><p class="sub">${esc(p.title)}</p><p class="amount">${tk(price)}</p></div>
    <button type="button" class="cta" data-act="add">Add to bag</button>`;
}
// Clicky and Doriee hold up to 10 letters, but the name box on the start page takes 12. Say so when letters are left out.
const LETTER_LIMIT = { clicker: [PRICES.clickerMaxKeys, 'A Clicky fits', 'keys'], doriee: [PRICES.dorieeMaxLetters, 'A Doriee fits', 'letter beads'] };
function cutNote(pid, st) {
  const lim = LETTER_LIMIT[pid]; if (!lim) return '';
  const extra = glyphs(String(st.name || '').replace(/\s+/g, '')) - lim[0];
  return extra > 0 ? `${lim[1]} ${lim[0]} ${lim[2]}, so the last ${extra === 1 ? 'letter is' : `${extra} letters are`} left out. Shorten the name to choose which ones.` : '';
}
const curPid = () => route.name === 'home' ? homePid : route.pid;
const dockHTML = (p, top = '') => `<div class="dock" id="dock">${top}<div class="stage ${p.stageClass || ''}" id="preview"></div><div id="undo-bar" class="undo-bar"><div id="cbar" class="cbar"></div><button type="button" class="undo-chip" data-act="undo" aria-label="Undo last customization" title="Undo last customization" disabled>${ICON.undo}<span>Undo</span></button></div></div>`;

// Colour pickers live inside the preview box: a chip per colour, and tapping one shows a row of colours there.
const colorLabel = (t) => t.replace(/&amp;/g, '&').replace(/ colour/i, '');
function paintColors() {
  const bar = document.getElementById('cbar'); if (!bar) return;
  const list = UI.colors, open = list.find((c) => c.key === UI.pick);
  bar.closest('.undo-bar').classList.toggle('picking', !!open);
  bar.innerHTML = open
    ? `<div class="cpal" role="group" aria-label="${esc(colorLabel(open.title))}"><div class="cpal-head"><b>${esc(colorLabel(open.title))}: ${esc(N(open.cur))}</b><button type="button" class="cpal-done" data-act="cpick" data-val="${open.key}" aria-label="Close colours">✕</button></div><div class="cpal-grid">${COLORS.map((c) => { const ok = c.id === open.cur || !PRODUCTS[curPid()].colorAllowed || PRODUCTS[curPid()].colorAllowed(curState(), open.key, c.id);
      return ok ? `<button type="button" class="cpal-dot" data-set="${open.key}" data-val="${c.id}" aria-pressed="${c.id === open.cur}" aria-label="${esc(c.name)}" title="${esc(c.name)}" style="background:${c.hex}"></button>`
        : `<button type="button" class="cpal-dot off" data-act="colormax" aria-label="${esc(c.name)}: no more colours" title="Up to 5 colours" style="background:${c.hex}"></button>`; }).join('')}</div></div>`
    : list.map((c) => `<button type="button" class="cchip" data-act="cpick" data-val="${c.key}" aria-label="${esc(colorLabel(c.title))}: ${esc(N(c.cur))}. Tap to change"><span class="cdot" style="background:${C(c.cur)}"></span>${esc(colorLabel(c.title))}</button>`).join('');
  
}

// ── HOME ──────────────────────────────────────────────────
function renderHome() {
  const p = PRODUCTS[homePid];
  const nameBox = `<div class="dock-name" id="home-namebox">
        <div class="field-head"><label for="home-name">Your name</label><span class="small muted" data-count>${glyphs(NAME)}/12</span></div>
        <div class="big-input"><input id="home-name" data-bind="homeName" data-max="12" maxlength="36" value="${esc(NAME)}" placeholder="Type any name" autocomplete="off" enterkeyhint="done">
          <button type="button" class="clear" data-act="clearName" aria-label="Clear name">${ICON.clear}</button></div></div>`;
  $app.innerHTML = `
    <section class="pad" style="padding-top:2px"><h1 class="h1">Type a name. See it live.</h1></section>
    ${dockHTML(p, nameBox)}
    <section class="pad" style="margin-top:18px">
      <div class="products" role="radiogroup" aria-label="Product" id="products"></div>
    </section>
    <section class="card" id="options"></section>
    <section class="card tight" id="summary"></section>
    ${PAYMENT_HTML}
    <footer class="site"><span>© ${new Date().getFullYear()} ${esc(SHOP.name)} · ${esc(SHOP.city)}</span>
      <span style="display:flex;gap:14px"><a href="${esc(SHOP.facebook)}" target="_blank" rel="noopener">Facebook</a><a href="${esc(SHOP.instagram)}" target="_blank" rel="noopener">Instagram</a><a href="https://wa.me/${esc(SHOP.whatsapp)}" target="_blank" rel="noopener">WhatsApp</a></span></footer>
    <div class="bar" id="bar"></div>`;
  refreshHome(true);
  if (WANT_PRODUCTS) setTimeout(showProducts, 60);
}
// "Add another product" lands on the start page, scrolled to the product list.
let WANT_PRODUCTS = false;
function showProducts() {
  WANT_PRODUCTS = false;
  const el = document.getElementById('products'); if (!el) return;
  scrollTo({ top: el.getBoundingClientRect().top + scrollY - (document.getElementById('dock')?.offsetHeight || 0) - 80, behavior: 'smooth' });
}
function refreshHome(all) {
  const st = stateOf(homePid);
  if (homePid !== 'plate') st.name = NAME;
  document.getElementById('preview').className = `stage ${PRODUCTS[homePid].stageClass || ''}`;
  if (all) document.getElementById('products').innerHTML = ORDER.map((id) => shopCard(id, `role="radio" type="button" aria-checked="${id === homePid}" data-act="homeprod" data-val="${id}"`)).join('');
  paint(homePid, all);
}

// ── PRODUCT PAGE ──────────────────────────────────────────
function renderProduct(pid) {
  const p = PRODUCTS[pid], st = stateOf(pid), nf = p.nameField;
  if (pid !== 'plate') st.name = NAME;
  $app.innerHTML = `
    <section class="pad stack" style="padding-top:4px;gap:6px">
      ${p.badge ? `<span class="pill-badge">★ ${esc(p.badge)}</span>` : ''}
      <h1 class="h1" style="font-size:32px">${esc(p.h1)}</h1><p class="lede">${esc(p.lede)}</p>
    </section>
    ${dockHTML(p, nf ? `<div class="dock-name">${nameFieldHTML(p, st, 'pname')}</div>` : '')}
    ${moreProducts(pid)}
    <section class="card" id="options"></section>
    <section class="card tight" id="summary"></section>
    <div class="facts">${p.facts.map(([b, t]) => `<div><b>${esc(b)}</b>${esc(t)}</div>`).join('')}</div>
    <div class="bar" id="bar"></div>`;
  refreshProduct(true);
  // Show the current product's card in the row (scroll the row only, not the page).
  const cur = $app.querySelector('.pcard[aria-current]'), row = cur?.parentElement;
  if (cur && row) row.scrollLeft = cur.offsetLeft - row.offsetLeft - (row.clientWidth - cur.offsetWidth) / 2;
}
function refreshProduct(all) { paint(route.pid, all); }
// Product row right under the live preview, same as the home page: every product, this one marked.
// Shop-only buttons on the order design page (plain line icons, no emoji).
const SHOP_ICON = {
  edit: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/></svg>',
  receipt: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6M9 16h3"/></svg>',
  download: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>',
};
const iconBtn = 'display:flex;align-items:center;justify-content:center;gap:8px;';
const ICON_PLUS = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
function moreProducts(cur) {
  return `<section class="pad more" aria-label="Products">
    <div class="products">${ORDER.map((id) => shopCard(id, `href="#/p/${id}"${id === cur ? ' aria-current="page"' : ''}`, 'a')).join('')}</div></section>`;
}

function addToBag() {
  const pid = curPid(), p = PRODUCTS[pid], st = stateOf(pid);
  st._tried = true;
  const err = p.check(st);
  if (err) { paint(pid, false); toast(err); goToProblem(err); return; }
  trackMeta('AddToCart', {
    content_name: p.title,
    content_ids: [pid],
    content_type: 'product',
    currency: 'BDT',
    value: p.price(st),
  });
  const { photos, _tried, tapped, page, ...rest } = st;
  const saved = { ...rest, photos: [], view: pid === 'book' ? 'cover' : rest.view, photoCount: photos ? photos.length : 0 };
  cart.push({ uid: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), pid, st: saved, label: p.label(st), spec: p.spec(st), unit: p.price(st), qty: 1,
    ...(PHOTO_PIDS.includes(pid) && photos?.length ? { pics: photos.filter((u) => u.startsWith('data:image/jpeg')) } : {}) });
  saveCart();
  preUpload(cart[cart.length - 1]);
  st._tried = false;
  toast(cutNote(pid, st) ? `Added with ${p.label(st).split(' · ').pop()} only` : 'Added to bag');
  // A photo item starts fresh after it goes in the bag, so the next photo gets its own options.
  if (PHOTO_PIDS.includes(pid)) { const keep = pid === 'portrait' ? { people: st.people } : {}; Object.assign(st, p.init(st.name || ''), keep); }
  location.hash = '#/bag';
}

// Scroll to the box that needs filling in (an empty link, phone, name or back text) and put the cursor in it,
// so the customer doesn't have to hunt for it. Falls back to the price summary.
function goToProblem(err) {
  const boxes = [...document.querySelectorAll('#options input[data-bind], .name-field input, #pname, #home-name')];
  const el = (/phone number/i.test(err) && document.querySelector('[data-bind="phone"]'))
    || boxes.find((i) => !i.value.trim() && i.offsetParent) || document.getElementById('summary');
  const dock = document.querySelector('.dock')?.getBoundingClientRect().bottom || 64;
  const y = el.getBoundingClientRect().top + scrollY - dock - 24;
  scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
  if (el.tagName === 'INPUT') { el.focus({ preventScroll: true }); el.classList.add('need'); setTimeout(() => el.classList.remove('need'), 2400); }
}

// ── BAG + CHECKOUT ────────────────────────────────────────
let form = store.get('ly-customer', { name: '', phone: '', address: '', area: 'dhaka', pay: 'cod', trx: '', note: '' });
let formTried = false;
const freeFrom = (area) => (area === 'dhaka' ? DELIVERY.freeDhakaFrom : DELIVERY.freeOutsideFrom) || 0;
const totals = () => calcTotals(cartCount(), cart.reduce((a, i) => a + i.unit * i.qty, 0), form.area, memberState() === 'yes');
// The whole price calculation, also used by the memo (invoice) page.
const calcTotals = (count, sub, area, isMember) => {
  const need = isMember && MEMBERSHIP?.freeDeliveryFrom ? MEMBERSHIP.freeDeliveryFrom : freeFrom(area);
  const free = need > 0 && sub >= need;
  const charge = count === 0 ? 0 : area === 'dhaka' ? DELIVERY.dhaka : DELIVERY.outside, fee = free ? 0 : charge;
  // Members (phone found in the membership sheet) get a discount instead of the free card.
  const tiers = [...(MEMBERSHIP?.discounts || [])].sort((x, y) => y.from - x.from);
  const tier = isMember ? tiers.find((d) => sub >= d.from) : null;
  const pct = tier ? tier.percent : 0, full = Math.round(sub * pct / 100), max = MEMBERSHIP?.maxOff || 0;
  const capped = max > 0 && full > max, off = capped ? max : full;
  const next = isMember ? tiers.filter((d) => sub < d.from).pop() : null;
  const cardFrom = isMember ? 0 : MEMBERSHIP?.cardFrom || 0;
  const card = cardFrom > 0 && sub >= cardFrom;
  // The final total drops its last digit to 0 (1206 → 1200).
  const big = [...(BIG_ORDER || [])].sort((x, y) => y.from - x.from), bigTier = big.find((b) => sub >= b.from), bigOff = bigTier ? bigTier.off : 0;
  const bigNext = big.filter((b) => sub < b.from).pop() || null;
  const raw = sub - off - bigOff + fee, round = raw % 10;
  return { count, sub, free, charge, fee, need, short: need > 0 ? Math.max(0, need - sub) : 0, total: raw - round, advance: ADVANCE(raw - round, charge), round, bigOff, bigNext, bigShort: bigNext ? bigNext.from - sub : 0, saved: (free ? charge : 0) + off + bigOff + round,
    card, cardFrom, cardShort: cardFrom > 0 ? Math.max(0, cardFrom - sub) : 0,
    isMember, pct, off, capped, offLabel: capped ? `${pct}%, max ${tk(max)}` : `${pct}%`, next, nextShort: next ? next.from - sub : 0 };
};
// Membership lookup by mobile number. Only "yes"/"no" comes back, never member details.
const memberKey = (v) => { const d = String(v || '').replace(/[০-৯]/g, (c) => c.charCodeAt(0) - 0x09E6).replace(/\D/g, '').slice(-10); return /^1[3-9]\d{8}$/.test(d) ? d : ''; };
const memberCache = {};
const memberState = () => { const k = memberKey(form.phone); return k ? memberCache[k] || '' : ''; };
let memberTimer;
function checkMember() {
  const k = memberKey(form.phone);
  if (!k || !MEMBERSHIP?.check || memberCache[k] === 'yes' || memberCache[k] === 'no') return;
  clearTimeout(memberTimer);
  memberTimer = setTimeout(async () => {
    memberCache[k] = 'checking'; if (document.getElementById('totals')) refreshTotals();
    // Our own worker first (it reaches Google for visitors whose network blocks script.google.com),
    // then keydify.com's worker from the GitHub Pages mirror, then Apps Script directly.
    const urls = [`/api/member?member=0${k}`, ...(location.hostname === 'keydify.com' ? [] : [`https://keydify.com/api/member?member=0${k}`]), `${MEMBERSHIP.check}?member=0${k}`];
    memberCache[k] = 'error';
    for (const u of urls) {
      try {
        const r = await fetch(u, { cache: 'no-store', credentials: 'omit' });
        const j = r.ok ? await r.json() : null;
        if (typeof j?.member === 'boolean') { memberCache[k] = j.member ? 'yes' : 'no'; break; }
      } catch {}
    }
    if (document.getElementById('totals')) refreshTotals();
  }, 350);
}
const MEMBER_CARD = 'Membership invitation card';
const memberCardHTML = () => `<article class="item member-item">
  <div class="thumb member-thumb" aria-hidden="true"><img class="member-card" src="assets/cards/membership.jpg" alt="" width="96" height="53" loading="lazy" decoding="async"></div>
  <div class="meta"><p style="font-weight:600">🎁 ${MEMBER_CARD}</p><p class="spec">Free gift with orders of ${tk(MEMBERSHIP.cardFrom)} or more</p>
    <div class="row" style="align-items:center;margin-top:6px"><span class="muted small">1 card</span><b>Free</b></div></div>
</article>`;
// Payload for the design link: every item's settings, so the shop can open the exact preview.
const b64u = (s) => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = (s) => decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/'))));
// The design link also carries the order time and the customer's delivery details, so the shop's
// "Open memo" button on the design page can make the invoice (the memo itself needs the shop's login).
// Orders now go out with a short link (#/o/CODE): the details are saved on our server under the code.
// Old long #/v/ links in past chats still open.
const API_BASE = location.hostname.endsWith('keydify.com') ? '' : 'https://www.keydify.com';
const SHORT = /^[A-Za-z0-9]{10}$/;
const newCode = () => { const a = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'; return [...crypto.getRandomValues(new Uint8Array(10))].map((b) => a[b % a.length]).join(''); };
const orderData = (id, at) => ({
  id, at,
  items: cart.map((i) => { const { photos, ...s } = i.st; return { p: i.pid, s, q: i.qty }; }),
  c: { n: form.name.trim(), ph: form.phone.trim(), a: form.address.trim(), ar: form.area, no: form.note.trim() },
});
const shortLink = (code) => `${location.origin.includes('keydify.com') ? location.origin : 'https://www.keydify.com'}/#/o/${code}`;
// Saved without waiting, so WhatsApp still opens on the tap. Until the server says it's saved, the order
// waits in the bag's storage and is sent again on the next visit.
const PENDING = 'kd-order-pending';
function saveOrder(rec) {
  if (rec) { const all = store.get(PENDING, []).filter((r) => r.code !== rec.code); all.push(rec); store.set(PENDING, all.slice(-5)); }
  for (const r of store.get(PENDING, [])) {
    fetch(`${API_BASE}/api/order`, { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(r) })
      .then((res) => { if (res.ok) store.set(PENDING, store.get(PENDING, []).filter((x) => x.code !== r.code)); })
      .catch(() => {});
  }
}
setTimeout(() => saveOrder(), 1500);
const phoneOk = (v) => /^(?:\+?88)?01[3-9]\d{8}$/.test(v.replace(/[০-৯]/g, (c) => c.charCodeAt(0) - 0x09E6).replace(/[\s-]/g, ''));
function formErrors() {
  const e = {};
  if (!form.name.trim()) e.name = 'Please type your name.';
  if (!phoneOk(form.phone)) e.phone = 'Type an 11-digit mobile number, like 01712345678.';
  if (form.address.trim().length < 8) e.address = 'Please type your full address.';
  return e;
}

function renderBag() {
  if (!cart.length) {
    $app.innerHTML = `<section class="pad stack" style="padding-top:40px;align-items:center;text-align:center">
      <h1 class="h1" style="font-size:28px">Your bag is empty</h1><p class="lede">Type a name and make something.</p>
      <a class="cta" href="#/" style="margin-top:8px">Start designing</a></section>`;
    return;
  }
  const t = totals(), e = formTried ? formErrors() : {};
  const fld = (k, label, input) => `<label class="stack" style="gap:4px"><span class="label">${label}</span>${input}${e[k] ? `<span class="error">${e[k]}</span>` : ''}</label>`;
  $app.innerHTML = `
    <section class="pad stack" style="padding-top:4px">
      <h1 class="h1" style="font-size:28px">Your bag</h1>
      ${cart.map((i) => `<article class="item">
        <div class="thumb" inert>${i.pics?.[0] && i.pid !== 'book' ? `<img src="${i.pics[0]}" alt="" style="width:100%;height:100%;object-fit:cover">` : `<div class="mini" style="transform:scale(${PRODUCTS[i.pid].thumbScale || .42})">${PRODUCTS[i.pid].preview(i.st, true)}</div>`}</div>
        <div class="meta"><p style="font-weight:600">${esc(i.label)}</p><p class="spec">${esc(i.spec)}</p>
          <div class="row" style="align-items:center;margin-top:6px">
            <div class="qty" role="group" aria-label="Quantity"><button type="button" data-act="dec" data-val="${i.uid}" aria-label="Fewer">−</button><span>${i.qty}</span><button type="button" data-act="inc" data-val="${i.uid}" aria-label="More">+</button></div>
            <b>${tk(i.unit * i.qty)}</b></div>
          </div>
        <button type="button" class="remove" data-act="remove" data-val="${i.uid}" aria-label="Remove ${esc(i.label)} from bag"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/></svg></button>
      </article>`).join('')}
      <div id="membercard"></div>
      <button type="button" class="add-more" data-act="shop">${ICON_PLUS} Add another product</button>
      <div id="freenote"></div>
    </section>
    <form class="card" id="checkout" novalidate>
      <h2>Delivery details</h2>
      ${fld('name', 'Full name', `<input class="input" name="name" autocomplete="name" value="${esc(form.name)}">`)}
      ${fld('phone', 'Mobile number', `<input class="input" name="phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="01XXXXXXXXX" value="${esc(form.phone)}"><span id="memberline" class="small" aria-live="polite"></span>`)}
      ${fld('address', 'Full address', `<textarea class="input" name="address" rows="3" autocomplete="street-address" placeholder="House, road, area, thana, district">${esc(form.address)}</textarea>`)}
      <div><p class="group-title">Delivery area</p><div class="grid2">
        <button type="button" class="opt" data-act="area" data-val="dhaka" aria-pressed="${form.area === 'dhaka'}">Inside Dhaka<small>${tk(DELIVERY.dhaka)}${DELIVERY.freeDhakaFrom ? ` · free from ${tk(DELIVERY.freeDhakaFrom)}` : ''}</small></button>
        <button type="button" class="opt" data-act="area" data-val="outside" aria-pressed="${form.area === 'outside'}">Outside Dhaka<small>${tk(DELIVERY.outside)}${DELIVERY.freeOutsideFrom ? ` · free from ${tk(DELIVERY.freeOutsideFrom)}` : ''}</small></button></div></div>
      ${fld('note', 'Note for us <span class="muted" style="font-weight:400">(optional)</span>', `<input class="input" name="note" placeholder="Gift wrap, deadline…" value="${esc(form.note)}">`)}
    </form>
    <section class="card tight" id="totals"></section>
    ${PAYMENT_HTML}
    <p class="pad small muted" style="margin:10px 0 0">"Order on WhatsApp" opens WhatsApp with your order and design already typed. Just press send, and we'll chat to confirm before printing. Custom items can't be returned unless they arrive damaged.</p>
    <div class="bar" id="bar"></div>`;
  refreshTotals();
  checkMember();
}
function refreshTotals() {
  const t = totals();
  const where = form.area === 'dhaka' ? 'inside Dhaka' : 'outside Dhaka';
  const ms = memberState();
  document.getElementById('memberline').innerHTML = ms === 'checking' ? '<span class="muted">Checking membership…</span>'
    : ms === 'error' ? '<span class="error">Couldn\'t check membership. <button type="button" class="linkbtn" data-act="membercheck">Try again</button></span>'
    : ms === 'yes' ? `<span class="member-ok">★ KeyDify member${t.pct ? ` · ${t.pct}% off applied` : ''}</span>` : '';
  const both = !t.free && !t.card && t.need && t.cardShort > 0 && t.short === t.cardShort;
  const withPct = !t.free && t.need && t.next && t.short === t.nextShort;
  document.getElementById('freenote').innerHTML = t.free
    ? `<p class="note" style="margin:0">🎉 Free delivery ${where}.</p>`
    : t.need ? `<a class="note" href="#/" style="text-decoration:none;display:flex;justify-content:space-between;gap:10px"><span>Add <b>${tk(t.short)}</b> more for free delivery ${where}${both ? ' and a free membership invitation card 🎁' : ''}${withPct ? ` and your ${t.next.percent}% member discount ★` : ''}</span><b style="white-space:nowrap">+ Add</b></a>` : '';
  document.getElementById('membercard').innerHTML = t.card ? memberCardHTML() : '';
  if (t.next && !withPct) {
    document.getElementById('freenote').insertAdjacentHTML('beforeend', `<a class="note" href="#/" style="text-decoration:none;display:flex;justify-content:space-between;gap:10px;margin-top:8px"><span>★ Add <b>${tk(t.nextShort)}</b> more for your ${t.next.percent}% member discount</span><b style="white-space:nowrap">+ Add</b></a>`);
  }
  if (!t.card && t.cardShort > 0 && !both) {
    document.getElementById('freenote').insertAdjacentHTML('beforeend', `<a class="note" href="#/" style="text-decoration:none;display:flex;justify-content:space-between;gap:10px;margin-top:8px"><span>Add <b>${tk(t.cardShort)}</b> more to get a free membership invitation card 🎁</span><b style="white-space:nowrap">+ Add</b></a>`);
  }
  if (t.bigNext && !t.short) {
    document.getElementById('freenote').insertAdjacentHTML('beforeend', `<a class="note" href="#/" style="text-decoration:none;display:flex;justify-content:space-between;gap:10px;margin-top:8px"><span>Add <b>${tk(t.bigShort)}</b> more and get <b>${tk(t.bigNext.off)} off</b> your order</span><b style="white-space:nowrap">+ Add</b></a>`);
  }
  const adv = document.getElementById('advnote');
  if (adv && t.advance) adv.innerHTML = `শুধু <b>${tk(t.advance)}</b> advance করতে হবে`;
  document.getElementById('totals').innerHTML = `
    <div class="row"><span class="muted">Items (${t.count})</span><span>${tk(t.sub)}</span></div>
    ${t.card ? `<div class="row"><span class="muted">🎁 ${MEMBER_CARD}</span><span>Free</span></div>` : ''}
    <div class="row"><span class="muted">Delivery · ${form.area === 'dhaka' ? 'Inside Dhaka' : 'Outside Dhaka'}</span><span>${tk(t.charge)}</span></div>
    ${t.free && t.charge ? `<div class="row saving"><span>Free delivery${t.isMember && MEMBERSHIP?.freeDeliveryFrom ? ' (member)' : ''}</span><span>−${tk(t.charge)}</span></div>` : ''}
    ${t.off ? `<div class="row saving"><span>★ Member discount (${t.offLabel})</span><span>−${tk(t.off)}</span></div>` : ''}
    ${t.bigOff ? `<div class="row saving"><span>Loyal membership discount</span><span>−${tk(t.bigOff)}</span></div>` : ''}
    ${t.round ? `<div class="row saving"><span>Rounded off</span><span>−${tk(t.round)}</span></div>` : ''}
    <div class="row total"><span>Total</span><span>${tk(t.total)}</span></div>
    ${t.advance ? `<div class="row"><span class="muted">Advance to pay now</span><b>${tk(t.advance)}</b></div><div class="row"><span class="muted">Pay on delivery</span><span>${tk(t.total - t.advance)}</span></div>` : ''}
    ${t.saved ? `<p class="saved-note">🎉 You saved <b>${tk(t.saved)}</b> on this order</p>` : ''}`;
  document.getElementById('bar').innerHTML = `<div class="info"><p class="sub">Total</p><p class="amount">${tk(t.total)}</p></div>
    <button type="button" class="cta" data-act="place" style="flex:1;background:#25D366;font-size:15px">Order on WhatsApp</button>`;
}

// Customer photos: shrunk to a JPEG in the browser (long side 1000 px) so they fit in the bag and upload fast.
// Big phone camera photos (50–200 MP) can be too big for a phone's browser to open whole, so this tries three
// ways in turn, the last one opening the photo already shrunk, which needs far less memory.
const PHOTO_SIDE = 1000;
const isImage = (f) => f.type.startsWith('image/') || (!f.type && /\.(jpe?g|png|webp|gif|bmp|avif|heic|heif)$/i.test(f.name || ''));
async function shrinkPhoto(file, quiet = false) {
  const draw = (src, w, h) => {
    const k = Math.min(1, PHOTO_SIDE / Math.max(w, h));
    const c = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) });
    c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
    const url = c.toDataURL('image/jpeg', .78);
    c.width = c.height = 0; // gives the memory back at once on phones
    if (!url.startsWith('data:image/jpeg')) throw new Error('not drawn');
    return url;
  };
  const ways = [
    async () => { const b = await createImageBitmap(file); try { return draw(b, b.width, b.height); } finally { b.close?.(); } },
    async () => { const u = URL.createObjectURL(file); try { const im = new Image(); im.src = u; await im.decode(); return draw(im, im.naturalWidth, im.naturalHeight); } finally { URL.revokeObjectURL(u); } },
    async () => { const b = await createImageBitmap(file, { resizeWidth: PHOTO_SIDE, resizeQuality: 'high' }); try { return draw(b, b.width, b.height); } finally { b.close?.(); } },
  ];
  for (const way of ways) { try { return await way(); } catch { /* next way */ } }
  if (!quiet) toast(/\.hei[cf]$/i.test(file.name || '') || /hei[cf]/i.test(file.type)
    ? "This phone can't open HEIC photos. Pick a JPG, or take a screenshot of the photo and add that."
    : "That photo couldn't be opened. Try another one, or a screenshot of it.");
  return '';
}
// Several photos one after another, not all at once, so a phone doesn't run out of memory.
async function shrinkPhotos(files) {
  const out = [];
  let failed = 0;
  const slow = setTimeout(() => toast(files.length > 1 ? `Adding ${files.length} photos…` : 'Adding your photo…'), 700);
  for (const f of files) { const u = await shrinkPhoto(f, files.length > 1); if (u) out.push(u); else failed++; }
  clearTimeout(slow);
  if (failed && files.length > 1) toast(`${failed} of ${files.length} photos couldn't be opened. Try those again, or screenshots of them.`);
  return out;
}
// Saves one photo to the shop's Google Drive (through the order sheet's Apps Script) and returns { url, id }.
// Goes through the website's own /api/photo first (works on networks that block Google's script address),
// then straight to the Apps Script.
async function uploadPhoto(dataUrl, id, n) {
  if (!SHOP.orderSheet) return null;
  const body = JSON.stringify({ kind: 'photo', id, n, data: dataUrl.split(',')[1] });
  const api = location.hostname.endsWith('keydify.com') ? '/api/photo' : 'https://www.keydify.com/api/photo';
  const routes = [[api, { 'Content-Type': 'application/json' }], [SHOP.orderSheet, undefined]];
  for (const [url, headers] of routes) {
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 20000);
    try {
      const r = await fetch(url, { method: 'POST', headers, body, signal: ctl.signal });
      const j = await r.json();
      if (j && j.ok && typeof j.url === 'string' && j.url.startsWith('https://')) return { url: j.url, id: DRIVE_ID.test(j.id || '') ? j.id : '' };
    } catch { /* next way */ } finally { clearTimeout(timer); }
  }
  return null;
}
let placing = false;
// Photos start uploading as soon as their item goes in the bag, so they're usually done by the time the
// customer orders. Results are kept on the item (item.up) and saved with the bag.
const bagUploads = new Map();
// The Apps Script handles one request at a time and makes the rest wait (up to 10 s, then they fail), so photos
// go 2 at a time. Each finished photo is kept on the item right away, so an order can go with the ones done.
let upActive = 0;
const upQueue = [];
const upNext = () => { while (upActive < 2 && upQueue.length) upQueue.shift()(); };
const queued = (fn) => new Promise((res) => { upQueue.push(async () => { upActive++; try { res(await fn()); } catch { res(null); } finally { upActive--; upNext(); } }); upNext(); });
function preUpload(item) {
  if (!item?.pics?.length) return Promise.resolve(item?.up || []);
  if (item.up?.length === item.pics.length && item.up.every(Boolean)) return Promise.resolve(item.up);
  if (bagUploads.has(item.uid)) return bagUploads.get(item.uid);
  const tag = 'BAG-' + String(item.uid || '').slice(0, 10).toUpperCase();
  item.up = Array.from({ length: item.pics.length }, (_, k) => item.up?.[k] || null);
  const job = Promise.all(item.pics.map((u, k) => item.up[k] || queued(() => uploadPhoto(u, tag, k + 1)).then((r) => {
    if (r) item.up[k] = r;
    document.dispatchEvent(new Event('kd-upload'));
    return r;
  }))).then((r) => { bagUploads.delete(item.uid); if (cart.includes(item)) saveCart(); return r; });
  bagUploads.set(item.uid, job);
  return job;
}
const photosReady = (i) => (i.pics?.length ? i.up?.length === i.pics.length && i.up.every(Boolean) : true);
if (!/^#\/(v|m)\//.test(location.hash)) cart.forEach((i) => { preUpload(i); });
// The waiting screen while the customer's photos upload. It stays on this page: when the photos are in, a big
// button opens WhatsApp. Phones only hand a wa.me link to the WhatsApp app from a tap, so opening it by itself
// after the upload would land on WhatsApp's web page instead.
function sendingOverlay(n, doneCount) {
  const el = Object.assign(document.createElement('div'), { className: 'sending' });
  let skip; const skipped = new Promise((res) => { skip = res; });
  el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-live', 'polite');
  el.innerHTML = `<div class="w"><img class="logo" src="brand/logo.png" alt="Keydify Dhaka"><div class="ring"></div>
    <h1>Sending your photo${n > 1 ? 's' : ''}…</h1><p>Uploading ${n > 1 ? `${n} photos` : 'your photo'} so we can see ${n > 1 ? 'them' : 'it'}. Takes a few seconds.</p>
    <div class="sbar"><i></i></div><small data-prog>Please keep this page open.</small>
    <button type="button" class="opt wide skip-go" hidden>Send order now · send the rest in chat</button></div>`;
  document.body.append(el);
  // Progress, and after 10 seconds a way out: the order goes with the photos already uploaded.
  const prog = () => { const p = el.querySelector('[data-prog]'); if (p) p.textContent = `${doneCount()} of ${n} photo${n > 1 ? 's' : ''} uploaded · keep this page open`; };
  document.addEventListener('kd-upload', prog); prog();
  const t = setTimeout(() => { const b = el.querySelector('.skip-go'); if (b) b.hidden = false; }, 10000);
  el.querySelector('.skip-go').addEventListener('click', () => skip(true));
  return {
    skipped,
    ready(wa, ok, now) {
      clearTimeout(t); document.removeEventListener('kd-upload', prog);
      // Chose "Send order now": that tap opens WhatsApp straight away.
      if (now) { openWhatsApp({ preventDefault() {} }, wa, true); setTimeout(() => el.remove(), 1500); return; }
      el.querySelector('.w').innerHTML = `<img class="logo" src="brand/logo.png" alt="Keydify Dhaka"><div class="tick">✓</div>
        <h1>${ok ? `Photo${n > 1 ? 's' : ''} sent!` : 'Almost done'}</h1><p>${ok ? 'Now send your order on WhatsApp.' : "Some photos didn't upload. Send your order, then send those photos in the same chat."}</p>
        <a class="cta wide wa-go" href="${wa}" target="_blank" rel="noopener">Send order on WhatsApp</a>`;
      el.querySelector('.wa-go').addEventListener('click', (ev) => { openWhatsApp(ev, wa); setTimeout(() => el.remove(), 1500); });
    },
    remove: () => el.remove(),
  };
}
async function placeOrder() {
  if (placing) return;
  formTried = true;
  const errs = formErrors();
  if (Object.keys(errs).length) {
    renderBag();
    toast(Object.values(errs)[0]);
    document.querySelector('.error')?.closest('label')?.querySelector('input,textarea')?.focus();
    return;
  }
  const t = totals();
  const contactEvent = {
    content_name: 'WhatsApp order enquiry',
    content_ids: [...new Set(cart.map((item) => item.pid))],
    content_type: 'product',
    currency: 'BDT',
    value: t.total,
  };
  // This records an enquiry handoff, not a confirmed sale. A purchase is only
  // confirmed later in the WhatsApp conversation and is not tracked here.
  trackMeta('Contact', contactEvent);
  if (typeof window.fbq === 'function') window.fbq('trackCustom', 'WhatsAppClick', contactEvent);
  const d = new Date(), id = `KD-${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  const linkOfBook = (i) => { const k = withPics.indexOf(i); return k < 0 ? 0 : picLinks[k].filter(Boolean).length; };
  // Upload portrait, custom and photobook photos before WhatsApp opens, so their links go in the message.
  // A waiting screen covers the page meanwhile; then the customer taps to open WhatsApp.
  const withPics = cart.filter((i) => PHOTO_PIDS.includes(i.pid) && (i.pics?.length || i.up?.some(Boolean)));
  let overlay = null, skippedWait = false, picLinks = withPics.map((i) => i.up || []);
  if (withPics.some((i) => !photosReady(i))) {
    placing = true;
    const total = withPics.reduce((a, i) => a + (i.pics || []).length, 0);
    overlay = sendingOverlay(total, () => withPics.reduce((a, i) => a + (i.up || []).filter(Boolean).length, 0));
    const btn = document.querySelector('[data-act=place]'); if (btn) { btn.disabled = true; btn.textContent = 'Sending your photo…'; }
    // A photo that failed in the background gets one more try now. "Send order now" stops the wait.
    const all = Promise.all(withPics.map(async (i) => { const r = await preUpload(i); return r.every(Boolean) ? r : preUpload(i); }));
    skippedWait = await Promise.race([all.then(() => false), overlay.skipped]);
    picLinks = withPics.map((i) => (i.up || []).slice());
  }
  if (withPics.length) {
    // The design link carries the Drive ids, so the order page can show the customer's photo.
    withPics.forEach((i, k) => { const ids = picLinks[k].filter((r) => r?.id).map((r) => r.id); if (ids.length) i.st = { ...i.st, photoIds: ids }; });
    placing = false;
  }
  // Photobook photos that didn't upload (or never got kept) are asked for in the chat.
  const photos = cart.filter((i) => i.pid === 'book').reduce((a, i) => a + Math.max(0, (i.st.photoCount || 0) - linkOfBook(i)), 0);
  const linkOf = (i) => { const k = withPics.indexOf(i); return k < 0 ? [] : picLinks[k].filter(Boolean).map((r) => r.url); };
  // Photos still to come in the chat: every portrait without uploaded photos, and custom designs whose pictures didn't upload.
  const portraits = cart.filter((i) => i.pid === 'portrait' && !linkOf(i).length).length;
  const customPics = cart.filter((i) => i.pid === 'custom' && i.pics?.length && !linkOf(i).length).length;
  const code = newCode(), link = shortLink(code);
  saveOrder({ code, data: orderData(id, d.toISOString()) });
  const lines = [
    `New order ${id}`, '',
    ...cart.map((i, n) => `${n + 1}) ${i.label}\n   ${i.spec}\n   ${i.qty} × ${tk(i.unit)} = ${tk(i.unit * i.qty)}${linkOf(i).map((u, k) => `\n   📷 Photo ${k + 1}: ${u}`).join('')}`),
    ...(t.card ? ['', `🎁 FREE GIFT: This customer also gets a ${MEMBER_CARD} (order is ${tk(t.cardFrom)} or more).`] : []),
    ...(t.isMember ? ['', `★ MEMBER: This phone number is in the membership list. No new membership card needed.`] : []),
    '', `Items: ${tk(t.sub)}`, `Delivery (${form.area === 'dhaka' ? 'inside Dhaka' : 'outside Dhaka'}): ${tk(t.charge)}`,
    ...(t.free && t.charge ? [`Free delivery: −${tk(t.charge)}`] : []), ...(t.off ? [`Member discount (${t.offLabel}): −${tk(t.off)}`] : []),
    ...(t.bigOff ? [`Loyal membership discount: −${tk(t.bigOff)}`] : []), ...(t.round ? [`Rounded off: −${tk(t.round)}`] : []),
    `Total: ${tk(t.total)}`, ...(t.advance ? [`Advance: ${tk(t.advance)}`, `Pay on delivery: ${tk(t.total - t.advance)}`] : []), ...(t.saved ? [`Customer saved: ${tk(t.saved)}`] : []), '',
    `Name: ${form.name.trim()}`, `Phone: ${form.phone.trim()}`, `Address: ${form.address.trim()}`,
    ...(form.note.trim() ? [`Note: ${form.note.trim()}`] : []),
    '', `See my design (3D preview):`, link,
    ...(photos ? ['', `I will send ${photos} photo${photos === 1 ? '' : 's'} for the photobook in this chat.`] : []),
    ...(portraits ? ['', `I will send the photo${portraits > 1 ? 's' : ''} for the portrait keychain${portraits > 1 ? 's' : ''} in this chat.`] : []),
    ...(customPics ? ['', `I will send the pictures for my custom design in this chat.`] : []),
  ];
  const order = { id, text: lines.join('\n'), total: t.total, photos, portraits, customPics, at: d.toISOString() };
  logToSheet({
    id, name: form.name.trim(), phone: form.phone.trim(), address: form.address.trim(),
    area: form.area === 'dhaka' ? 'Inside Dhaka' : 'Outside Dhaka',
    items: [...cart.map((i) => `${i.qty} × ${i.label}`), ...(t.card ? [`1 × ${MEMBER_CARD} (free gift)`] : []),
      ...(t.isMember ? [`★ Member${t.off ? `: ${t.offLabel} discount −${t.off}` : ''}`] : [])].join('\n'),
    details: cart.map((i) => `${i.label}: ${i.spec}${linkOf(i).map((u, k) => ` · photo ${k + 1}: ${u}`).join('')}`).join('\n'),
    sub: t.sub, delivery: t.free ? 0 : t.fee, total: t.total, photos, note: form.note.trim(), link,
  });
  store.set('ly-last-order', order);
  cart = []; saveCart(); formTried = false;
  // Go straight to WhatsApp; the done page stays behind with a button to reopen it.
  const wa = waLink(order.text);
  if (overlay) { location.hash = '#/done'; placing = false; overlay.ready(wa, picLinks.every((l) => l.length && l.every(Boolean)), skippedWait); return; }
  // Photos were already uploaded from the bag (or there are none): open WhatsApp straight away, still within the tap.
  const w = window.open(wa, '_blank', 'noopener');
  location.hash = '#/done';
  if (!w) setTimeout(() => { location.href = wa; }, 50);
}
// Adds the order as a row in the shop's Google Sheet (if one is set in config.js).
// It runs in the background, so WhatsApp still opens straight away.
function logToSheet(row) {
  if (!SHOP.orderSheet) return;
  const body = JSON.stringify(row);
  try {
    // Beacon is designed to finish small POSTs while the page is navigating
    // away to WhatsApp. Fall back to keepalive fetch if the browser can't queue it.
    if (navigator.sendBeacon && navigator.sendBeacon(
      SHOP.orderSheet,
      new Blob([body], { type: 'text/plain;charset=UTF-8' }),
    )) return;
    fetch(SHOP.orderSheet, { method: 'POST', mode: 'no-cors', keepalive: true, headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body }).catch(() => {});
  } catch { /* the WhatsApp message still has the full order */ }
}
// Shop only (after the memo login): put a customer's order in the bag, with their delivery details,
// so the shop can add or remove items and send the order again.
function loadIntoBag(items, cust, orderId) {
  if (cart.length && !confirm(`Replace the ${cartCount()} item${cartCount() === 1 ? '' : 's'} in your bag with ${orderId || 'this order'}?`)) { history.back(); return; }
  cart = items.map(({ p: pid, s, q }) => {
    const p = PRODUCTS[pid], st = { ...p.init(s.name || ''), ...s, photos: [] };
    const ids = (s.photoIds || []).filter((x) => DRIVE_ID.test(x));
    return { uid: Date.now().toString(36) + Math.random().toString(36).slice(2, 8), pid, st, label: p.label(st), spec: p.spec(st), unit: p.price(st), qty: q,
      ...(ids.length ? { up: ids.map((id) => ({ id, url: `https://drive.google.com/file/d/${id}/view` })) } : {}) };
  });
  saveCart();
  form = { ...form, ...cust }; store.set('ly-customer', form); formTried = false;
  toast(`${orderId || 'Order'} is in the bag`);
  location.hash = '#/bag';
}
const waLink = (text) => `https://wa.me/${SHOP.whatsapp}?text=${encodeURIComponent(text)}`;
// On phones, a tap opens the WhatsApp app itself (whatsapp:// link); if nothing takes it within a moment
// (no app), the normal wa.me web link opens instead. Computers use the wa.me link as usual.
function openWhatsApp(ev, wa, direct) {
  if (!/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)) { if (direct) window.open(wa, '_blank', 'noopener'); return; }
  ev.preventDefault();
  location.href = wa.replace(/^https:\/\/wa\.me\/(\d+)\?text=/, 'whatsapp://send?phone=$1&text=');
  setTimeout(() => { if (!document.hidden) location.href = wa; }, 1600);
}

// ── DESIGN VIEW (opened from the link in the WhatsApp order) ──
// A design link comes from a customer's message, so it could be edited by hand. Only settings the product
// really has get through, with the same type as its own, and without characters that could break the page.
const FREE_TEXT = new Set(['name', 'text', 'link', 'backText', 'main', 'top', 'phone', 'details', 'idea']);
const cleanText = (v, free) => (free ? String(v).replace(/[<>"`]/g, '').slice(0, 300) : String(v).replace(/[<>"'`;(){}\\]/g, '').slice(0, 40));
function cleanState(pid, s) {
  const p = PRODUCTS[pid], src = s && typeof s === 'object' ? s : {};
  const base = p.init(typeof src.name === 'string' ? cleanText(src.name, true) : '');
  const want = {};
  for (const [k, v] of Object.entries(src)) {
    const type = k === 'sym' ? 'string' : typeof base[k];
    if (k === 'photoIds') want.photoIds = (Array.isArray(v) ? v : []).filter((x) => typeof x === 'string' && DRIVE_ID.test(x)).slice(0, 8);
    else if (k === 'photoCount') want.photoCount = Math.max(0, Math.min(8, Math.floor(Number(v)) || 0));
    else if (Array.isArray(base[k])) { if (Array.isArray(v)) want[k] = v.filter((x) => typeof x === 'string').slice(0, 12).map((x) => cleanText(x)); }
    else if (type === 'string' && typeof v === 'string') want[k] = cleanText(v, FREE_TEXT.has(k));
    else if (type === 'boolean' && typeof v === 'boolean') want[k] = v;
    else if (type === 'number' && Number.isFinite(v)) want[k] = Math.max(0, Math.min(20, Math.round(v)));
  }
  if (pid === 'book' && 'pages' in want) want.pages = Math.max(PRICES.bookBasePages, Math.min(PRICES.bookMaxPages, want.pages));
  if (pid === 'portrait' && 'people' in want) want.people = want.people === 2 ? 2 : 1;
  if (pid === 'custom' && 'ex' in want) want.ex = Math.min(2, want.ex);
  // Keep each setting only if the product can still draw itself with it (an unknown colour or icon falls back to the default).
  const draws = (t) => { try { p.preview({ ...t, photos: [] }); p.label(t); p.spec(t); return true; } catch { return false; } };
  let st = { ...base };
  for (const [k, v] of Object.entries(want)) { const t = { ...st, [k]: v }; if (draws(t)) st = t; }
  if (pid === 'book') st.page = Math.min(st.page, st.pages - 1);
  return st;
}
// Marks an item that has an NFC chip, so the shop sees it at a glance on the order design page.
// A gold stamp next to the item's name, so the shop sees it at a glance.
const NFC_STAMP = '<span class="nfc-stamp" role="img" aria-label="Has an NFC chip"><b>NFC</b><i>CHIP</i></span>';
// Short link: load the order from the server, then show it like a long link.
async function renderShort(code) {
  $app.innerHTML = `<section class="pad stack" style="padding-top:40px;align-items:center;text-align:center"><p class="lede">Loading the design…</p></section>`;
  let data = null;
  try { const r = await fetch(`${API_BASE}/api/order?c=${code}`); if (r.ok) data = (await r.json()).data; } catch { /* shown as broken */ }
  if (route.name === 'short' && route.code === code) renderView(null, data, `o-${code}`);
}
// "Download design files": shop only, so it asks for the memo login first.
async function renderFiles(code) {
  const memo = await import('./memo.js?v=20261215-104');
  memo.shopOnly($app, async () => {
    if (route.name !== 'files' || route.code !== code) return;
    const short = /^o-([A-Za-z0-9]{10})$/.exec(code);
    if (!short) return renderView(code, undefined, undefined, true);
    $app.innerHTML = `<section class="pad stack" style="padding-top:40px;align-items:center;text-align:center"><p class="lede">Loading the design…</p></section>`;
    let data = null;
    try { const r = await fetch(`${API_BASE}/api/order?c=${short[1]}`); if (r.ok) data = (await r.json()).data; } catch { /* shown as broken */ }
    if (route.name === 'files' && route.code === code) renderView(null, data, code, true);
  }, 'Design files', 'Shop only. Log in to download the print pictures.');
}
// files: the shop-only "Design files" page (after the memo login), the only place with the Download JPG buttons.
function renderView(code, preset, memoCode, files = false) {
  let data;
  if (preset !== undefined) data = preset;
  else try { data = JSON.parse(unb64u(code)); } catch { data = null; }
  const items = (Array.isArray(data?.items) ? data.items : []).filter((i) => i && Object.prototype.hasOwnProperty.call(PRODUCTS, i.p))
    .map((i) => ({ p: i.p, s: cleanState(i.p, i.s), q: Math.max(1, Math.min(50, Math.floor(Number(i.q)) || 1)) }));
  if (!items.length) {
    $app.innerHTML = `<section class="pad stack" style="padding-top:40px;align-items:center;text-align:center">
      <h1 class="h1" style="font-size:28px">This design link is broken</h1><p class="lede">Ask the customer to send the order again.</p>
      <a class="cta" href="#/" style="margin-top:8px">Go to the shop</a></section>`;
    return;
  }
  $app.innerHTML = `
    <section class="pad stack" style="padding-top:4px;gap:6px">
      ${files ? `<a href="#/${memoCode ? `o/${memoCode.slice(2)}` : `v/${code}`}" class="small" style="align-self:flex-start">← Back to the order design</a>` : ''}
      <h1 class="h1" style="font-size:28px">${files ? 'Design files' : 'Order design'}</h1>
      ${data.id ? `<p class="lede">Order <b>${esc(data.id)}</b> · ${items.length} item${items.length === 1 ? '' : 's'}</p>` : ''}
    </section>
    ${items.map((i, n) => {
      const p = PRODUCTS[i.p], st = { ...p.init(i.s.name || ''), ...i.s, photos: [] };
      return `<section class="stack" style="gap:8px;margin-top:18px">
        ${PHOTO_PIDS.includes(i.p) && i.p !== 'book' && i.s.photoIds?.length ? `<p class="small muted" style="margin:0 4px">${n + 1} · ${esc(p.title)}</p>` : `<div class="stage ${p.stageClass || ''}" inert><span class="chip live">${n + 1} · ${esc(p.title)}</span>${p.preview(st)}</div>`}
        <div class="card tight" style="margin-top:0"><div style="display:flex;align-items:center;justify-content:space-between;gap:12px"><p style="margin:0;font-weight:600">${esc(p.label(st))} × ${i.q || 1}</p>${i.p === 'nfc' || st.nfc ? NFC_STAMP : ''}</div><p class="small muted" style="margin:0">${esc(p.spec(st))}</p></div>
        ${PHOTO_PIDS.includes(i.p) && Array.isArray(i.s.photoIds) && i.s.photoIds.some((x) => DRIVE_ID.test(x)) ? `<div class="card tight" style="margin-top:0"><p style="margin:0 0 8px;font-weight:600">${i.p === 'book' ? 'Customer photos for the photobook pages' : i.p === 'custom' ? `Customer picture${i.s.photoIds.length > 1 ? 's' : ''} for the design` : `Customer photo${i.s.photoIds.length > 1 ? 's' : ''} to draw from`}</p>
          <div class="grid2">${i.s.photoIds.filter((x) => DRIVE_ID.test(x)).map((x, k) => `<a href="https://drive.google.com/file/d/${encodeURIComponent(x)}/view" target="_blank" rel="noopener" style="display:block;border-radius:12px;overflow:hidden;background:#E4E2DB"><img src="${drivePic(x)}" data-drive alt="Customer photo ${k + 1}" loading="lazy" referrerpolicy="no-referrer" style="display:block;width:100%;height:auto"></a>`).join('')}</div>
          <p class="small muted" style="margin:8px 0 0">Tap a photo to open the full size in Google Drive.</p></div>` : ''}
        ${files && JPG_ITEMS.includes(i.p) ? jpgCard(n, st, i.p) : ''}
      </section>`;
    }).join('')}
    ${!files && (data.c || data.hasC) ? `<section class="pad" style="margin-top:22px"><a class="cta wide" href="#/c/${memoCode || code}" style="${iconBtn}margin-bottom:10px">${SHOP_ICON.edit}Custom order · shop only</a></section><section class="pad"><a class="cta wide" href="#/m/${memoCode || code}" style="${iconBtn}background:#121212;color:#fff;border-color:#121212">${SHOP_ICON.receipt}Open memo (invoice) · shop only</a></section>` : ''}
    ${!files && items.some((i) => JPG_ITEMS.includes(i.p)) ? `<section class="pad" style="margin-top:${data.c || data.hasC ? 10 : 22}px"><a class="cta wide" href="#/d/${memoCode || code}" style="${iconBtn}background:#fff;color:#121212;border-color:#121212">${SHOP_ICON.download}Download design files · shop only</a></section>` : ''}
    <div style="height:24px"></div>`;
  $app.querySelectorAll('[data-jpg]').forEach((b) => b.addEventListener('click', () => saveJPG(b, items[+b.dataset.n], data.id)));
  // Drive needs a moment to make the preview of a just-uploaded photo, so a failed one is tried again.
  $app.querySelectorAll('img[data-drive]').forEach((im) => { let tries = 0;
    im.addEventListener('error', () => { if (tries++ < 6) setTimeout(() => { im.src = im.src.replace(/&r=\d+$/, '') + '&r=' + tries; }, 4000); }); });
}
// Flat print picture for name, NFC, number plate and backpack keychains (see flat-design.js).
const JPG_ITEMS = ['name', 'nfc', 'plate', 'bag', 'jersey'];
const hasBack = (pid, st) => pid === 'plate' ? st.back && (st.phone || '').trim() : st.backOn && (st.backText || '').trim();
const jpgCard = (n, st, pid) => `<div class="card jpg-card" style="margin-top:0">
    <button type="button" class="cta" data-jpg="front" data-n="${n}">Download JPG</button>
    ${hasBack(pid, st) ? `<button type="button" class="opt" data-jpg="back" data-n="${n}">Download back JPG</button>` : ''}
    <div data-jpg-out role="status"></div></div>`;
async function saveJPG(btn, item, orderId) {
  const out = btn.closest('.jpg-card').querySelector('[data-jpg-out]'), side = btn.dataset.jpg, label = btn.textContent;
  btn.disabled = true; btn.textContent = 'Making the picture…';
  try {
    const st = { ...PRODUCTS[item.p].init(item.s.name || ''), ...item.s };
    // The jersey draws its own picture (products.js); the rest come from flat-design.js.
    const r = item.p === 'jersey' ? await jerseyJPG(st) : await (await import('./flat-design.js?v=20261215-104')).flatJPG(item.p, st, side), url = URL.createObjectURL(r.blob);
    const file = [orderId, item.p, String((item.p === 'plate' ? st.main : st.name) || '').trim(), side === 'back' ? 'back' : ''].filter(Boolean).join('-').replace(/[\\/:*?"<>|\s]+/g, '-') + '.jpg';
    const a = Object.assign(document.createElement('a'), { href: url, download: file });
    document.body.append(a); a.click(); a.remove();
    out.innerHTML = `<img src="${url}" alt="${esc(`Flat print design, ${side}`)}">
      <p class="small muted" style="margin:8px 0 0">Drawn for ${r.w.toFixed(0)} × ${r.h.toFixed(0)} mm · ${esc(r.colors.join(', '))}${r.thin ? '<br><b>Some lines are very thin at this size. Check them before printing.</b>' : ''}</p>`;
  } catch (e) {
    out.innerHTML = `<p class="error" style="margin:0">${esc(e.message || 'Could not make the picture. Try again.')}</p>`;
  }
  btn.disabled = false; btn.textContent = label;
}

function renderDone() {
  const o = store.get('ly-last-order', null);
  if (!o) { location.hash = '#/'; return; }
  const wa = waLink(o.text);
  $app.innerHTML = `
    <section class="card" style="margin-top:24px;align-items:center;text-align:center;gap:14px;padding:32px 20px">
      <span style="width:68px;height:68px;border-radius:50%;background:var(--ok);display:flex;align-items:center;justify-content:center">${ICON.check}</span>
      <h1 class="h1" style="font-size:30px">Finish in WhatsApp</h1>
      <p class="lede">Order <b>${esc(o.id)}</b> · ${tk(o.total)}<br>Your order and design are typed in WhatsApp. Press <b>send</b> there, and we'll reply to confirm before printing.</p>
      ${o.photos ? `<p class="note" style="margin:0;text-align:left">In the same chat, send your <b>${o.photos} photobook photo${o.photos === 1 ? '' : 's'}</b>.</p>` : ''}
      ${o.portraits ? `<p class="note" style="margin:0;text-align:left">In the same chat, send the <b>photo for your portrait keychain</b> so we can draw it.</p>` : ''}
      ${o.customPics ? `<p class="note" style="margin:0;text-align:left">In the same chat, send the <b>pictures for your custom design</b>.</p>` : ''}
      <a class="cta wide" data-wa href="${wa}" target="_blank" rel="noopener" style="background:#25D366">WhatsApp didn't open? Tap here</a>
      <button type="button" class="cta wide ghost" data-act="shop">Shop more products</button>
    </section>
    <details class="card" style="gap:8px"><summary style="cursor:pointer;font-weight:600">See order details</summary><pre style="white-space:pre-wrap;font:inherit;font-size:14px;margin:8px 0 0">${esc(o.text)}</pre></details>`;
}

// ── router ───────────────────────────────────────────────
function parse() {
  const h = location.hash.replace(/^#\/?/, '');
  const m = h.match(/^p\/(\w+)/);
  if (m && PRODUCTS[m[1]]) return { name: 'product', pid: m[1] };
  if (h === 'bag') return { name: 'bag' };
  if (h === 'done') return { name: 'done' };
  const o = h.match(/^o\/([A-Za-z0-9]{10})$/);
  if (o) return { name: 'short', code: o[1] };
  const v = h.match(/^v\/([\w-]+)/);
  if (v) return { name: 'view', code: v[1] };
  const co = h.match(/^c\/([\w-]+)/);
  if (co) return { name: 'custom', code: co[1] };
  const dl = h.match(/^d\/([\w-]+)/);
  if (dl) return { name: 'files', code: dl[1] };
  const mm = h.match(/^m\/([\w-]+)/);
  if (mm) return { name: 'memo', code: mm[1] };
  return { name: 'home' };
}
function render() {
  route = parse();
  UI.pick = null;
  renderTopbar();
  if (route.name === 'home') renderHome();
  else if (route.name === 'product') renderProduct(route.pid);
  else if (route.name === 'bag') { renderBag(); checkUpdate(); }
  else if (route.name === 'view') renderView(route.code);
  else if (route.name === 'short') renderShort(route.code);
  else if (route.name === 'files') renderFiles(route.code);
  else if (route.name === 'custom') import('./memo.js?v=20261215-104').then((m) => m.openCustomOrder($app, route.code, { API_BASE, unb64u, cleanState, loadIntoBag }));
  else if (route.name === 'memo') import('./memo.js?v=20261215-104').then((m) => m.renderMemo($app, route.code, { API_BASE, unb64u, cleanState, calcTotals, PHOTO_PIDS, DRIVE_ID, drivePic, memberKey, MEMBER_CARD }));
  else renderDone();
  if (route.name === 'custom' || route.name === 'memo' || route.name === 'files') checkUpdate(true);
  if (route.name === 'home') trackProductView(homePid);
  else if (route.name === 'product') trackProductView(route.pid);
  document.title = route.name === 'product' ? `${PRODUCTS[route.pid].title} · ${SHOP.name}` : `${SHOP.name} · Custom 3D-printed keyrings`;
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', () => {
  render();
  trackMeta('PageView');
});

// ── events (one delegated handler per type) ──────────────
const curState = () => stateOf(curPid());
const refresh = (all) => route.name === 'home' ? refreshHome(all) : refreshProduct(all);

$app.addEventListener('click', (ev) => {
  const set = ev.target.closest('[data-set]');
  if (set) {
    const st = curState(), p = PRODUCTS[curPid()], before = st.name;
    rememberUndo(curPid()); undoField = null;
    st[set.dataset.set] = set.hasAttribute('data-num') ? Number(set.dataset.val) : set.dataset.val;
    p.onSet?.(st, set.dataset.set);
    if (st.name !== before && curPid() !== 'plate') {
      // The name was rewritten (English ↔ Bangla): update every name box to match.
      NAME = st.name; store.set('ly-name', NAME);
      for (const id of ['pname', 'home-name']) { const i = document.getElementById(id); if (i) { i.value = st.name; updateCount(i); } }
      toast('Name changed. Edit it if the spelling is off.');
    }
    if (set.classList.contains('cpick-opt') || set.classList.contains('cpal-dot')) UI.pick = null;
    refresh(true);
    return;
  }
  const act = ev.target.closest('[data-act]');
  if (!act) return;
  const a = act.dataset.act, v = act.dataset.val;
  const st = route.name === 'product' || route.name === 'home' ? curState() : null;
  if (a === 'undo') { undoCustomization(curPid()); return; }
  if (st && (a === 'charm' || a.startsWith('nsym'))) rememberUndo(curPid());
  if (st && PRODUCTS[curPid()].act?.(st, a, v)) { undoField = null; refresh(true); return; }
  if (a === 'shop') { WANT_PRODUCTS = true; if (route.name === 'home') showProducts(); else location.hash = '#/'; return; }
  if (a === 'homeprod') { homePid = v; UI.pick = null; refreshHome(true); trackProductView(v); }
  else if (a === 'cpick') { UI.pick = UI.pick === v ? null : v; paintColors(); }
  else if (a === 'colormax') toast('Up to 5 colours on one keychain. Pick a colour it already uses.');
  else if (a === 'clearName') { rememberUndo(curPid()); undoField = null; NAME = ''; store.set('ly-name', NAME); const i = document.getElementById('home-name'); i.value = ''; i.focus(); updateCount(i); refreshHome(false); }
  else if (a === 'add') addToBag();
  else if (a === 'tap') { st.tapped = !st.tapped; refresh(false); }
  else if (a === 'prev') { st.page = Math.max(0, st.page - 1); refresh(true); }
  else if (a === 'next') { st.page = Math.min(st.pages - 1, st.page + 1); refresh(true); }
  else if (a === 'page') { st.page = Number(v); st.view = 'inside'; refresh(true); }
  else if (a === 'clearphotos') { st.photos = []; refresh(true); }
  else if (a === 'rmphoto') { st.photos.splice(Number(v), 1); if ('page' in st) st.page = Math.max(0, Math.min(st.page, st.photos.length - 1)); refresh(true); }
  else if (a === 'symbol') {
    const keys = [...st.name.replace(/\s+/g, '')];
    if (keys.length >= 10) { toast('A Clicky fits up to 10 keys'); return; }
    rememberUndo(curPid()); undoField = null;
    st.name += v; NAME = st.name; store.set('ly-name', NAME);
    for (const id of ['pname', 'home-name']) { const i = document.getElementById(id); if (i) { i.value = st.name; updateCount(i); } }
    refresh(false);
  }
  else if (a === 'inc' || a === 'dec' || a === 'remove') {
    const it = cart.find((x) => x.uid === v); if (!it) return;
    if (a === 'remove') cart = cart.filter((x) => x !== it);
    else it.qty = Math.max(1, Math.min(50, it.qty + (a === 'inc' ? 1 : -1)));
    saveCart(); renderBag();
  }
  else if (a === 'area' || a === 'pay') { form[a] = v; store.set('ly-customer', form); renderBag(); }
  else if (a === 'place') placeOrder();
  else if (a === 'membercheck') checkMember();
  else if (a === 'photos') openPhotos(v, 0);
});

// Tapping the logo while already on the start page goes back to the top of it.
document.getElementById('topbar').addEventListener('click', (ev) => {
  if (ev.target.closest('a[href="#/"]') && route.name === 'home') { ev.preventDefault(); scrollTo({ top: 0, behavior: 'smooth' }); }
});

// pressable clicker keys (pointer feedback without re-rendering)
$app.addEventListener('pointerdown', (ev) => {
  const k = ev.target.closest('[data-press]'); if (!k) return;
  k.classList.add('down');
  setTimeout(() => k.classList.remove('down'), 160);
});

function updateCount(input) {
  const c = input.closest('section, .stack, label')?.querySelector('[data-count]');
  if (c) c.textContent = `${glyphs(input.value)}/${input.dataset.max || input.maxLength}`;
}
// ── no emoji in the design text boxes ──────────────────────
// Emoji can't be printed, so they're stopped as they're typed, picked from the emoji keyboard or
// pasted. Customers add pictures with the symbol buttons instead. Clicky stores its symbol keys
// in the name as characters, so the clean-up after typing keeps those.
const SEGS = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
const isEmoji = (g) => /\p{Extended_Pictographic}|\p{Regional_Indicator}|⃣/u.test(g);
const hasEmoji = (t) => /\p{Extended_Pictographic}|\p{Regional_Indicator}|⃣/u.test(t);
const noEmoji = (t, keepSymbols = false) => [...SEGS.segment(t)].map((s) => s.segment)
  .filter((g) => !isEmoji(g) || (keepSymbols && KIT.SYMBOLS[g.replace(/️/g, '')])).join('');
let emojiToastAt = 0;
function emojiToast() {
  if (performance.now() - emojiToastAt < 2500) return;
  emojiToastAt = performance.now();
  toast(['clicker', 'name'].includes(curPid()) ? "Emoji can't be printed. Use the symbol buttons instead." : "Emoji can't be printed on keychains.");
}
$app.addEventListener('beforeinput', (ev) => {
  const el = ev.target;
  if (!el.dataset?.bind) return;
  const text = ev.data ?? ev.dataTransfer?.getData('text/plain') ?? '';
  if (!hasEmoji(text) || !ev.cancelable) return; // what can't be stopped here is cleaned up on input
  ev.preventDefault();
  emojiToast();
  const clean = noEmoji(text);
  if (!clean) return;
  el.setRangeText(clean, el.selectionStart, el.selectionEnd, 'end');
  el.dispatchEvent(new Event('input', { bubbles: true }));
});
$app.addEventListener('input', (ev) => {
  const el = ev.target;
  if (el.closest('#checkout')) {
    form[el.name] = el.value; store.set('ly-customer', form);
    if (el.name === 'phone') { checkMember(); refreshTotals(); }
    return;
  }
  const key = el.dataset.bind; if (!key) return;
  if (hasEmoji(el.value)) {
    const clean = noEmoji(el.value, true);
    if (clean !== el.value) {
      const at = noEmoji(el.value.slice(0, el.selectionStart ?? el.value.length), true).length;
      el.value = clean; el.setSelectionRange?.(at, at); emojiToast();
    }
  }
  if (undoField !== el) { rememberUndo(curPid()); undoField = el; }
  updateCount(el);
  if (key === 'homeName') {
    NAME = el.value; store.set('ly-name', NAME);
    const hs = stateOf(homePid); if (homePid !== 'plate') hs.name = NAME;
    refreshHome(PRODUCTS[homePid].onBind?.(hs, 'name') === true); return;
  }
  const st = curState();
  st[key] = el.value;
  const changed = PRODUCTS[curPid()].onBind?.(st, key) === true;
  if (key === 'backText') { ROT.y = 180; ROT.released = performance.now(); } // turn it round so they see the back while typing
  if (key === 'name') { NAME = el.value; store.set('ly-name', NAME); }
  refresh(changed && !el.closest('#options'));
});
$app.addEventListener('change', (ev) => {
  const el = ev.target;
  if (el.dataset.toggle) { rememberUndo(curPid()); undoField = null; const st = curState(); st[el.dataset.toggle] = el.checked; PRODUCTS[curPid()]?.onSet?.(st, el.dataset.toggle); refresh(true); }
  // Tapping a picture's "Change" swaps that one picture for a new one.
  if (el.dataset.replace != null) {
    const st = curState(), i = Number(el.dataset.replace), f = [...(el.files || [])].find(isImage);
    if (f && st.photos?.[i] != null) shrinkPhotos([f]).then(([u]) => u).then((u) => { if (u) { rememberUndo(curPid()); st.photos[i] = u; refresh(true); } });
    return;
  }
  if (el.hasAttribute('data-photos') && PRODUCTS[curPid()].photoMax) {
    const st = curState(), max = PRODUCTS[curPid()].photoMax(st), files = [...(el.files || [])].filter(isImage).slice(0, max - st.photos.length);
    if (!files.length && el.files?.length) toast('That file isn’t a photo. Pick a JPG or PNG.');
    shrinkPhotos(files).then((urls) => { st.photos = st.photos.concat(urls.filter(Boolean)).slice(0, max); refresh(true); });
    return;
  }
  if (el.hasAttribute('data-photos')) {
    const st = curState();
    const files = [...(el.files || [])].filter(isImage).slice(0, Math.max(0, st.pages - st.photos.length));
    if (!files.length && el.files?.length) toast('That file isn’t a photo. Pick a JPG or PNG.');
    shrinkPhotos(files).then((urls) => {
      st.photos = st.photos.concat(urls.filter(Boolean)).slice(0, st.pages);
      st.view = 'inside'; st.page = Math.max(0, st.photos.length - 1);
      refresh(true);
    });
  }
});
$app.addEventListener('click', (ev) => { const a = ev.target.closest?.('a[data-wa]'); if (a) openWhatsApp(ev, a.href); });
$app.addEventListener('focusout', (ev) => { if (ev.target?.dataset?.bind) undoField = null; });

// ── REAL PHOTOS (full-screen viewer) ─────────────────────
const $lb = document.createElement('div');
$lb.className = 'lightbox'; $lb.hidden = true;
$lb.setAttribute('role', 'dialog'); $lb.setAttribute('aria-modal', 'true'); $lb.setAttribute('aria-label', 'Real photos');
document.body.appendChild($lb);
let lb = { pid: null, i: 0, opener: null };
function openPhotos(pid, i) {
  const list = REAL_PHOTOS[pid] || []; if (!list.length) return;
  lb = { pid, i: (i + list.length) % list.length, opener: lb.opener || document.activeElement };
  const many = list.length > 1;
  $lb.innerHTML = `<div class="lb-top"><span>${esc(PRODUCTS[pid].title)} · real photo${many ? ` ${lb.i + 1} of ${list.length}` : ''}</span>
      <button type="button" class="icon-btn" data-lb="close" aria-label="Close photos">${ICON.clear}</button></div>
    <img src="${esc(list[lb.i])}" alt="Real photo of a ${esc(PRODUCTS[pid].title.toLowerCase())} we printed">
    ${many ? `<div class="lb-nav"><button type="button" class="icon-btn" data-lb="prev" aria-label="Previous photo">${ICON.back}</button><button type="button" class="icon-btn" data-lb="next" aria-label="Next photo">${ICON.next}</button></div>` : ''}`;
  $lb.hidden = false; document.body.style.overflow = 'hidden';
  $lb.querySelector('[data-lb=close]').focus();
}
function closePhotos() {
  $lb.hidden = true; $lb.innerHTML = ''; document.body.style.overflow = '';
  lb.opener?.focus?.(); lb = { pid: null, i: 0, opener: null };
}
$lb.addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-lb]');
  if (b) { const a = b.dataset.lb; if (a === 'close') closePhotos(); else openPhotos(lb.pid, lb.i + (a === 'next' ? 1 : -1)); }
  else if (ev.target === $lb) closePhotos();
});
document.addEventListener('keydown', (ev) => {
  if ($lb.hidden) return;
  if (ev.key === 'Escape') closePhotos();
  if (ev.key === 'ArrowRight') openPhotos(lb.pid, lb.i + 1);
  if (ev.key === 'ArrowLeft') openPhotos(lb.pid, lb.i - 1);
});

// ── 3D: drag to turn the preview; it sways gently when left alone ──
const ROT = { x: 14, y: 0, drag: null, released: 0 };
const calm = matchMedia('(prefers-reduced-motion: reduce)');
$app.addEventListener('pointerdown', (ev) => {
  if (!ev.target.closest('.stage') || ev.target.closest('button:not([data-press]), a, input, .seg')) return;
  ROT.drag = { px: ev.clientX, py: ev.clientY, x: ROT.x, y: ROT.y };
});
window.addEventListener('pointermove', (ev) => {
  if (!ROT.drag) return;
  ROT.y = ROT.drag.y + (ev.clientX - ROT.drag.px) * .6;
  ROT.x = Math.max(-35, Math.min(65, ROT.drag.x - (ev.clientY - ROT.drag.py) * .4));
});
const letGo = () => { if (!ROT.drag) return; ROT.drag = null; ROT.released = performance.now(); ROT.y = ((ROT.y + 180) % 360 + 360) % 360 - 180; };
window.addEventListener('pointerup', letGo);
window.addEventListener('pointercancel', letGo);
// Only animate the preview while it is on screen.
let stageSeen = true;
const stageIO = new IntersectionObserver((es) => { stageSeen = es.some((e) => e.isIntersecting); });
let watched = null, lastT = '';
(function spin(t) {
  const st = document.getElementById('preview');
  if (st !== watched) { stageIO.disconnect(); if (st) stageIO.observe(st); watched = st; stageSeen = true; }
  const el = stageSeen && st && st.querySelector('.rot');
  if (el) {
    const tx = Number(el.dataset.tx) || 14;
    if (!ROT.drag && t - ROT.released > 1800) {
      const ty = calm.matches ? 0 : Math.sin(t / 1500) * 28, txx = tx + (calm.matches ? 0 : Math.sin(t / 2100) * 5);
      ROT.y += (ty - ROT.y) * .05; ROT.x += (txx - ROT.x) * .05;
    }
    const tf = `rotateX(${ROT.x.toFixed(1)}deg) rotateY(${ROT.y.toFixed(1)}deg)`;
    if (tf !== lastT || el.style.transform !== tf) { el.style.transform = tf; lastT = tf; }
  }
  requestAnimationFrame(spin);
})(0);

render();
// Shadow under the docked preview once it sticks below the top bar.
// The top bar slides away while scrolling down (more room for the page) and comes back on scrolling up.
let lastY = window.scrollY, ticking = false;
window.addEventListener('scroll', () => {
  if (ticking) return; ticking = true;
  requestAnimationFrame(() => {
    ticking = false;
    const y = window.scrollY, dy = y - lastY;
    if (Math.abs(dy) > 6) { document.body.classList.toggle('top-hidden', dy > 0 && y > 80); lastY = y; }
    if (y <= 0) document.body.classList.remove('top-hidden');
    const d = document.getElementById('dock');
    if (d) d.classList.toggle('stuck', y > 0 && d.getBoundingClientRect().top <= (document.body.classList.contains('top-hidden') ? 0.5 : 64.5));
  });
}, { passive: true });
// Card effects (the best seller's moving border and embers) run only while the cards are on screen.
const cardIO = new IntersectionObserver((es) => es.forEach((e) => e.target.classList.toggle('live', e.isIntersecting)));
const watchCards = () => document.querySelectorAll('.products:not([data-io])').forEach((el) => { el.dataset.io = '1'; cardIO.observe(el); });
new MutationObserver(watchCards).observe($app, { childList: true, subtree: true });
watchCards();

// An old tab (opened before an update) reloads itself when the customer comes back to it, so it never sends
// an order with old code. The bag and the delivery form are saved, so nothing is lost.
// opening: a memo or custom-order link was just opened (nothing edited yet), so it may reload too. While a memo
// is open it doesn't, so its edits aren't lost. It reloads at most once for each new version, so it can't loop.
async function checkUpdate(opening = false) {
  const MY_VER = new URL(import.meta.url).searchParams.get('v');
  if (!MY_VER || placing || document.querySelector('.sending') || (route?.name === 'memo' && !opening)) return;
  try {
    const html = await (await fetch(`${location.pathname}?u=${Date.now()}`, { cache: 'no-store' })).text();
    const live = /app\.js\?v=([\w-]+)/.exec(html)?.[1];
    if (!live || live === MY_VER || placing || sessionStorage.getItem('kd-reloaded') === live) return;
    sessionStorage.setItem('kd-reloaded', live);
    location.reload();
  } catch { /* offline: try again later */ }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkUpdate(); });
setInterval(checkUpdate, 10 * 60 * 1000);
