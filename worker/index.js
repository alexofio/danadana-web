// danadana-web Worker (danadana.co.tz).
// Runs first for every request: http:// → https://, www → apex, then HSTS on every answer. Routes:
//   /danadana/*  → the Bluetrain Portal through the PORTAL service binding (player API). Same origin for the browser:
//                  no CORS, and the portal host is never exposed. The portal routes by host: danadana.co.tz requests
//                  reach only the Danadana player API (bluetrain-portal worker/lib/danadana/site.js).
//   everything else → the game's own files in public/.
const APEX = 'danadana.co.tz';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const live = url.hostname.endsWith(APEX);
    if (live && (url.protocol === 'http:' || url.hostname !== APEX)) {
      url.protocol = 'https:'; url.port = ''; url.hostname = APEX;
      return Response.redirect(url.toString(), request.method === 'GET' || request.method === 'HEAD' ? 301 : 308);
    }
    const res = await route(request, env, url);
    if (!live) return res;
    const out = new Response(res.body, res);
    out.headers.set('Strict-Transport-Security', 'max-age=31536000');
    return out;
  },
};

async function route(request, env, url) {
  if (url.pathname.startsWith('/danadana/')) {
    if (!env.PORTAL) return Response.json({ error: 'The Danadana API is not connected yet.', code: 'unavailable' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
    const fwd = new URL(url); fwd.hostname = APEX; fwd.protocol = 'https:'; fwd.port = '';
    return env.PORTAL.fetch(new Request(fwd.toString(), request));
  }
  return env.ASSETS.fetch(request);
}
