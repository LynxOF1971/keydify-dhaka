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
    if (path !== '/api/stats' && path !== '/api/member') return env.ASSETS.fetch(request);
    const origin = request.headers.get('Origin') || '';
    const json = (value, status = 200) => new Response(JSON.stringify(value), { status, headers: headers(origin) });
    if (origin && !origins.has(origin)) return json({ error: 'Origin not allowed' }, 403);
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
