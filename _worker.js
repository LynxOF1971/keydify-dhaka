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
// ── Memo (invoice) login ──
// Every login needs a 6-digit code emailed to the shop (keydify@gmail.com, sent by the Apps Script).
// The first time, nobody has a password yet: after the email code, the shop picks a username and password.
// "Forgot password" works the same way. The password is stored as a salted PBKDF2 hash in the D1 database
// (KEYDIFY_STATS), along with the session-signing secret and the key the Apps Script expects, which the
// worker makes itself the first time. Tries are counted there too.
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
    db.prepare('CREATE TABLE IF NOT EXISTS memo_codes (id TEXT PRIMARY KEY, hash TEXT, exp INTEGER, tries INTEGER)'),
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
  return r.json();
}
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
  const hasUser = !!(conf.user && conf.pass);
  const sendCode = async (kind) => {
    const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, '0'), id = kind + ':' + crypto.randomUUID();
    await db.batch([
      db.prepare('DELETE FROM memo_codes WHERE exp < ?').bind(now),
      db.prepare('INSERT INTO memo_codes (id, hash, exp, tries) VALUES (?, ?, ?, 0)').bind(id, await hmac(secret, id + ':' + code), now + 5 * 60000),
    ]);
    try { const r = await callScript(env, conf.scriptKey, { kind: 'memo-code', code, reason: kind }); if (!r?.ok) throw new Error(); }
    catch { return json({ error: 'Could not send the email code. Check the Apps Script setup and try again.' }, 502); }
    return json({ challenge: id });
  };
  const session = async () => { const exp = now + 12 * 3600000, body = b64url(enc.encode(JSON.stringify({ exp }))); return json({ token: body + '.' + (await hmac(secret, 'session:' + body)), exp }); };

  if (path === '/api/memo/status') return json({ setup: hasUser });
  if (path === '/api/memo/login') {
    if (await locked()) return json({ error: 'Too many tries. Wait 15 minutes.' }, 429);
    // First time, or "forgot password": no password check, the email code is the proof.
    if (b.reset || !hasUser) return sendCode('set');
    const ok = (await same(secret, String(b.user || '').trim().toLowerCase(), conf.user)) & (await same(secret, await passHash(String(b.pass || ''), conf.salt), conf.pass));
    if (!ok) { await fail(); return json({ error: 'Wrong username or password' }, 401); }
    return sendCode('login');
  }
  if (path === '/api/memo/verify') {
    if (await locked()) return json({ error: 'Too many tries. Wait 15 minutes.' }, 429);
    const id = String(b.challenge || ''), row = await db.prepare('SELECT hash, exp, tries FROM memo_codes WHERE id = ?').bind(id).first();
    if (!row || row.exp < now || row.tries >= 5) return json({ error: 'This code expired. Start again.' }, 401);
    if (!(await same(secret, row.hash, await hmac(secret, id + ':' + String(b.code || '').trim())))) {
      await db.prepare('UPDATE memo_codes SET tries = tries + 1 WHERE id = ?').bind(id).run(); await fail();
      return json({ error: 'Wrong code' }, 401);
    }
    if (id.startsWith('set:')) {
      const user = String(b.user || '').trim().toLowerCase(), pass = String(b.pass || '');
      if (!/^[a-z0-9._-]{3,30}$/.test(user)) return json({ error: 'Username: 3 to 30 letters or numbers' }, 400);
      if (pass.length < 8 || pass.length > 100) return json({ error: 'Password: at least 8 characters' }, 400);
      const salt = rand(16);
      await db.batch([
        db.prepare('INSERT OR REPLACE INTO memo_conf (k, v) VALUES (?, ?)').bind('user', user),
        db.prepare('INSERT OR REPLACE INTO memo_conf (k, v) VALUES (?, ?)').bind('salt', salt),
        db.prepare('INSERT OR REPLACE INTO memo_conf (k, v) VALUES (?, ?)').bind('pass', await passHash(pass, salt)),
      ]);
    }
    await db.prepare('DELETE FROM memo_codes WHERE id = ?').bind(id).run();
    return session();
  }
  if (path === '/api/memo/save') {
    if (!(await memoSession(secret, b.token))) return json({ error: 'Logged out. Log in again.' }, 401);
    const phone = String(b.phone || '').replace(/\D/g, '').slice(-11), id = String(b.id || '').replace(/[^A-Za-z0-9-]/g, '').slice(0, 30);
    if (!/^01\d{9}$/.test(phone) || typeof b.html !== 'string' || !b.html) return json({ error: 'Invalid memo' }, 400);
    try { const r = await callScript(env, conf.scriptKey, { kind: 'invoice', phone, id, html: b.html }); if (!r?.ok) throw new Error(); return json({ url: r.url, name: r.name, folder: r.folder }); }
    catch { return json({ error: 'Could not save to Google Drive. Try again.' }, 502); }
  }
  return json({ error: 'Not found' }, 404);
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
    if (path !== '/api/stats' && path !== '/api/member' && !path.startsWith('/api/memo/')) return env.ASSETS.fetch(request);
    const origin = request.headers.get('Origin') || '';
    const json = (value, status = 200) => new Response(JSON.stringify(value), { status, headers: headers(origin) });
    if (origin && !origins.has(origin)) return json({ error: 'Origin not allowed' }, 403);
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
