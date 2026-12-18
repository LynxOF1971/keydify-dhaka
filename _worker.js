// Cloudflare Pages advanced-mode worker. GitHub Pages remains a static mirror.
const origins = new Set(['https://keydify.com', 'https://www.keydify.com', 'https://lynxof1971.github.io']);
const kinds = new Set(['visits', 'whatsapp', 'messenger']);
// Membership lookups go through here so visitors whose network blocks script.google.com still get checked.
// Same Apps Script link as MEMBERSHIP.check in config.js; set MEMBER_CHECK_URL in Cloudflare to override.
const MEMBER_CHECK = 'https://script.google.com/macros/s/AKfycbzlD4dtmHJKpao1pyaBtLN2uPC4wHCaRyPjezDqyihXkAz4Hd6s10BC9TJmTSx4x4ttBg/exec';
async function member(request, env, json) {
  if (request.method !== 'GET') return json({ error: 'Method not allowed' }, 405);
  const d = (new URL(request.url).searchParams.get('member') || '').replace(/[০-৯]/g, (c) => c.charCodeAt(0) - 0x09E6).replace(/\D/g, '').slice(-10);
  if (!/^1[3-9]\d{8}$/.test(d)) return json({ error: 'Invalid number' }, 400);
  try {
    const r = await fetch(`${env.MEMBER_CHECK_URL || MEMBER_CHECK}?member=0${d}`, { redirect: 'follow', cf: { cacheTtl: 0 } });
    const j = await r.json();
    if (typeof j?.member !== 'boolean') throw new Error('bad reply');
    return json({ member: j.member });
  } catch { return json({ error: 'Membership check unavailable' }, 502); }
}
// ── Memo (invoice) login: username + password ──
// The password is kept only as a salted PBKDF2 hash. To change it, make a new salt + hash (PBKDF2-SHA256,
// 100000 rounds) and publish. Wrong tries are counted in the D1 database (KEYDIFY_STATS): 5 per 15 minutes.
// The session-signing secret and the key the Apps Script expects live in D1 too; the worker makes them itself.
const MEMO_LOGIN = { user: 'lynx', salt: '08mkuvKJBit6VoBEMTBA5Q', hash: 'HqtZcqJpQoQBpNLdu8vKw3qIDWBNJ9UQydWoPoH2K_w' };
const enc = new TextEncoder();
const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const rand = (n) => b64url(crypto.getRandomValues(new Uint8Array(n)));
async function hmac(secret, text) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64url(await crypto.subtle.sign('HMAC', key, enc.encode(text)));
}
// Compares two strings in constant time (by their HMACs, so lengths don't leak either).
async function same(secret, a, b) {
  const [x, y] = await Promise.all([hmac(secret, 'cmp:' + a), hmac(secret, 'cmp:' + b)]);
  let d = 0; for (let i = 0; i < x.length; i++) d |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return d === 0;
}
async function passHash(pass, salt) {
  const key = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveBits']);
  return b64url(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: 100000 }, key, 256));
}
async function memoConf(db) {
  await db.batch([
    db.prepare('CREATE TABLE IF NOT EXISTS memo_conf (k TEXT PRIMARY KEY, v TEXT)'),
    db.prepare('CREATE TABLE IF NOT EXISTS memo_fails (ip TEXT, ts INTEGER)'),
    db.prepare('INSERT OR IGNORE INTO memo_conf (k, v) VALUES (?, ?)').bind('secret', rand(32)),
    db.prepare('INSERT OR IGNORE INTO memo_conf (k, v) VALUES (?, ?)').bind('scriptKey', rand(32)),
  ]);
  const { results } = await db.prepare('SELECT k, v FROM memo_conf').all();
  return Object.fromEntries(results.map((r) => [r.k, r.v]));
}
async function memoSession(secret, token) {
  const [body, sig] = String(token || '').split('.');
  if (!body || !sig || !(await same(secret, sig, await hmac(secret, 'session:' + body)))) return false;
  try { return JSON.parse(atob(body.replace(/-/g, '+').replace(/_/g, '/'))).exp > Date.now(); } catch { return false; }
}
async function callScript(env, key, payload) {
  const r = await fetch(env.MEMO_SCRIPT_URL || env.MEMBER_CHECK_URL || MEMBER_CHECK, { method: 'POST', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ ...payload, key }) });
  const t = await r.text();
  try { return JSON.parse(t); } catch { return { ok: false, notJson: true }; }
}
// Plain words for what went wrong on the Google side. (Not 502: Cloudflare replaces those replies with its own page.)
const scriptError = (r) => (r?.notJson
  ? "The Google script isn't updated yet: paste the new Code.gs, run authorizeMemo, then Deploy → Manage deployments → New version."
  : r?.ok === false ? 'The Google script refused this website. In Apps Script → Project Settings → Script properties, delete MEMO_KEY, then try again.'
  : 'Could not reach the Google script. Try again.');
async function memo(request, env, json, path) {
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  if (!env.KEYDIFY_STATS) return json({ error: 'Memo login is not set up yet' }, 503);
  const db = env.KEYDIFY_STATS, now = Date.now(), conf = await memoConf(db), secret = conf.secret;
  const text = await request.text();
  if (text.length > 6000000) return json({ error: 'Request too large' }, 413);
  let b; try { b = JSON.parse(text); } catch { return json({ error: 'Invalid JSON' }, 400); }
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const locked = async () => ((await db.prepare('SELECT COUNT(*) AS n FROM memo_fails WHERE ip = ? AND ts > ?').bind(ip, now - 15 * 60000).first())?.n || 0) >= 5;
  const fail = () => db.prepare('INSERT INTO memo_fails (ip, ts) VALUES (?, ?)').bind(ip, now).run();
  const session = async () => { const exp = now + 12 * 3600000, body = b64url(enc.encode(JSON.stringify({ exp }))); return json({ token: body + '.' + (await hmac(secret, 'session:' + body)), exp }); };

  if (path === '/api/memo/login') {
    if (await locked()) return json({ error: 'Too many tries. Wait 15 minutes.' }, 429);
    const user = String(b.user || '').trim().toLowerCase(), pass = String(b.pass || '');
    const ok = (await same(secret, user, MEMO_LOGIN.user)) & (await same(secret, await passHash(pass, MEMO_LOGIN.salt), MEMO_LOGIN.hash));
    if (!ok) { await fail(); return json({ error: 'Wrong username or password' }, 401); }
    return session();
  }
  if (path === '/api/memo/save') {
    if (!(await memoSession(secret, b.token))) return json({ error: 'Logged out. Log in again.' }, 401);
    const phone = String(b.phone || '').replace(/\D/g, '').slice(-11), id = String(b.id || '').replace(/[^A-Za-z0-9-]/g, '').slice(0, 30);
    if (!/^01\d{9}$/.test(phone) || typeof b.html !== 'string' || !b.html) return json({ error: 'Invalid memo' }, 400);
    let r; try { r = await callScript(env, conf.scriptKey, { kind: 'invoice', phone, id, html: b.html }); } catch { r = null; }
    return r?.ok ? json({ url: r.url, name: r.name, folder: r.folder }) : json({ error: scriptError(r) }, 424);
  }
  // "Save to Google Sheet": one row per order in the shop's sheet. Plain text and numbers only.
  if (path === '/api/memo/sheet') {
    if (!(await memoSession(secret, b.token))) return json({ error: 'Logged out. Log in again.' }, 401);
    const r0 = b.row && typeof b.row === 'object' ? b.row : {};
    const str = (v, n) => String(v ?? '').slice(0, n), num = (v) => (Number.isFinite(Number(v)) ? Math.round(Number(v)) : 0);
    const row = {
      at: str(r0.at, 40), name: str(r0.name, 80), phone: String(r0.phone || '').replace(/\D/g, '').slice(-11), address: str(r0.address, 300),
      count: num(r0.count), price: num(r0.price), cat: str(r0.cat, 12).replace(/[^a-z]/g, ''), outside: r0.outside === true,
    };
    if (!/^01\d{9}$/.test(row.phone)) return json({ error: 'Add the customer’s phone number (01XXXXXXXXX) first.' }, 400);
    let r; try { r = await callScript(env, conf.scriptKey, { kind: 'invoice-row', ...row }); } catch { r = null; }
    return r?.ok ? json({ row: r.row, updated: !!r.updated, url: r.url, category: String(r.category || '').slice(0, 40), missingCategory: !!r.missingCategory })
      : json({ error: typeof r?.error === 'string' ? r.error.slice(0, 200) : scriptError(r) }, 424);
  }
  return json({ error: 'Not found' }, 404);
}
// Customer photos (portrait and custom keychains) go through here to the Apps Script, which saves them in
// the shop's Drive: some phone networks block script.google.com, so uploading straight there can fail.
async function photo(request, env, json) {
  // GET ?id=: a small copy of a customer photo from Drive, served from this site so the memo can put it
  // in a saved image (Drive's own picture links can't be drawn into one). Only Drive file IDs are accepted.
  if (request.method === 'GET') {
    const id = new URL(request.url).searchParams.get('id') || '';
    if (!/^[A-Za-z0-9_-]{20,80}$/.test(id)) return json({ error: 'Invalid photo' }, 400);
    try {
      const r = await fetch(`https://drive.google.com/thumbnail?id=${id}&sz=w400`, { redirect: 'follow' });
      const type = r.headers.get('Content-Type') || '';
      if (!r.ok || !type.startsWith('image/')) return json({ error: 'Photo not found' }, 404);
      return new Response(r.body, { headers: { 'Content-Type': type, 'Cache-Control': 'private, max-age=3600' } });
    } catch { return json({ error: 'Drive unavailable' }, 424); }
  }
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  const text = await request.text();
  if (text.length > 5000000) return json({ ok: false, error: 'Photo too large' }, 413);
  let b; try { b = JSON.parse(text); } catch { return json({ ok: false }, 400); }
  const data = String(b.data || '');
  if (!/^\/9j\/[A-Za-z0-9+/=]+$/.test(data)) return json({ ok: false, error: 'Not a JPEG' }, 400);
  try {
    const r = await fetch(env.MEMBER_CHECK_URL || MEMBER_CHECK, { method: 'POST', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ kind: 'photo', id: String(b.id || '').replace(/[^A-Za-z0-9-]/g, '').slice(0, 30), n: Math.max(1, Math.min(9, Number(b.n) || 1)), data }) });
    const j = JSON.parse(await r.text());
    return json(j && j.ok ? { ok: true, url: j.url, id: j.id } : { ok: false });
  } catch { return json({ ok: false, error: 'Drive unavailable' }, 424); }
}
// Short order links: the order's details are kept here under a random 10-letter code, so the WhatsApp
// message carries keydify.com/#/o/CODE instead of the whole order. Anyone with the link sees the design;
// the customer's name, phone and address come back only to the shop's memo login.
const ORDER_CODE = /^[A-Za-z0-9]{10}$/;
async function order(request, env, json, origin) {
  const db = env.KEYDIFY_STATS;
  if (!db) return json({ error: 'Not connected' }, 503);
  await db.prepare('CREATE TABLE IF NOT EXISTS orders (code TEXT PRIMARY KEY, data TEXT NOT NULL, ts INTEGER)').run();
  if (request.method === 'POST') {
    if (!origins.has(origin)) return json({ error: 'Origin not allowed' }, 403);
    const text = await request.text();
    if (text.length > 20000) return json({ error: 'Order too large' }, 413);
    let b; try { b = JSON.parse(text); } catch { return json({ error: 'Invalid JSON' }, 400); }
    if (!ORDER_CODE.test(b?.code || '') || !b.data || typeof b.data !== 'object' || !Array.isArray(b.data.items)) return json({ error: 'Invalid order' }, 400);
    // The first save wins, so a link can't be changed afterwards.
    await db.prepare('INSERT OR IGNORE INTO orders (code, data, ts) VALUES (?, ?, ?)').bind(b.code, JSON.stringify(b.data), Date.now()).run();
    return json({ ok: true });
  }
  if (request.method !== 'GET') return json({ error: 'Method not allowed' }, 405);
  const q = new URL(request.url).searchParams, code = q.get('c') || '';
  if (!ORDER_CODE.test(code)) return json({ error: 'Invalid link' }, 400);
  const row = await db.prepare('SELECT data FROM orders WHERE code = ?').bind(code).first();
  if (!row) return json({ error: 'Not found' }, 404);
  const data = JSON.parse(row.data);
  if (q.get('t') && (await memoSession((await memoConf(db)).secret, q.get('t')))) return json({ data });
  const { c, at, ...pub } = data;
  return json({ data: { ...pub, hasC: !!c } });
}
function headers(origin) {
  return { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Vary': 'Origin', ...(origins.has(origin) ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' } : {}) };
}
async function totals(db) {
  const { results } = await db.prepare('SELECT kind, total FROM counters').all();
  return Object.assign({ visits: 0, whatsapp: 0, messenger: 0 }, Object.fromEntries(results.map(row => [row.kind, row.total])));
}
export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    if (path !== '/api/stats' && path !== '/api/member' && path !== '/api/photo' && path !== '/api/order' && !path.startsWith('/api/memo/')) return env.ASSETS.fetch(request);
    const origin = request.headers.get('Origin') || '';
    const json = (value, status = 200) => new Response(JSON.stringify(value), { status, headers: headers(origin) });
    if (origin && !origins.has(origin)) return json({ error: 'Origin not allowed' }, 403);
    if (path === '/api/order') {
      if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: headers(origin) });
      try { return await order(request, env, json, origin); } catch { return json({ error: 'Orders temporarily unavailable' }, 503); }
    }
    if (path === '/api/photo') {
      if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: headers(origin) });
      if (request.method !== 'GET' && !origins.has(origin)) return json({ error: 'Origin not allowed' }, 403);
      return photo(request, env, json);
    }
    if (path.startsWith('/api/memo/')) {
      if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: headers(origin) });
      if (!origins.has(origin)) return json({ error: 'Origin not allowed' }, 403);
      return memo(request, env, json, path);
    }
    if (path === '/api/member') return request.method === 'OPTIONS' ? new Response(null, { status: 204, headers: headers(origin) }) : member(request, env, json);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: headers(origin) });
    if (!['GET', 'POST'].includes(request.method)) return json({ error: 'Method not allowed' }, 405);
    if (!env.KEYDIFY_STATS) return json({ error: 'Counters not connected yet' }, 503);
    try {
      if (request.method === 'POST') {
        if (!origins.has(origin) || !request.headers.get('Content-Type')?.startsWith('application/json')) return json({ error: 'Invalid request' }, 403);
        const text = await request.text();
        if (text.length > 160) return json({ error: 'Request too large' }, 413);
        let event; try { event = JSON.parse(text); } catch { return json({ error: 'Invalid JSON' }, 400); }
        if (!event || !kinds.has(event.kind) || !/^[a-f0-9-]{36}$/i.test(event.id || '') || Object.keys(event).some(key => !['id','kind'].includes(key))) return json({ error: 'Invalid event' }, 400);
        // An insertion trigger increments totals atomically; retries reuse the ID.
        await env.KEYDIFY_STATS.prepare('INSERT OR IGNORE INTO events (id, kind) VALUES (?, ?)').bind(event.id, event.kind).run();
      }
      return json(await totals(env.KEYDIFY_STATS));
    } catch { return json({ error: 'Counters temporarily unavailable' }, 503); }
  }
};
