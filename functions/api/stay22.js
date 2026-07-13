const CACHE_TTL = 60_000;
const MAX_UPSTREAM_REQUESTS = 90;
const WINDOW_MS = 60_000;
const allowedParams = new Set(['address', 'lat', 'lng', 'radius', 'nelat', 'nelng', 'swlat', 'swlng', 'hotelids', 'type', 'checkin', 'checkout', 'adults', 'children', 'rooms', 'min', 'max', 'currency', 'minstarrating', 'minguestrating', 'minratingcount', 'pageSize', 'page', 'lang', 'provider', 'campaign', 'cluster', 'precision', 'cell']);
const cache = new Map();
const pending = new Map();
const timestamps = [];

function headers(request, env) {
  const origin = request.headers.get('Origin');
  const allowedOrigin = env.ALLOWED_ORIGIN || origin || '*';
  return { 'Access-Control-Allow-Origin': allowedOrigin, Vary: 'Origin', 'Content-Type': 'application/json', 'Cache-Control': 'private, max-age=60' };
}

function response(request, env, body, status = 200, extra = {}) {
  return new Response(JSON.stringify(body), { status, headers: { ...headers(request, env), ...extra } });
}

function buildUrl(url) {
  const upstream = new URL('https://api.stay22.com/v2/accommodations');
  for (const [key, value] of url.searchParams) if (allowedParams.has(key) && value) upstream.searchParams.append(key, value);
  upstream.searchParams.set('pageSize', String(Math.min(20, Math.max(1, Number(upstream.searchParams.get('pageSize') || 12)))));
  return upstream;
}

function canRequest() {
  const now = Date.now();
  while (timestamps[0] && timestamps[0] <= now - WINDOW_MS) timestamps.shift();
  if (timestamps.length >= MAX_UPSTREAM_REQUESTS) return false;
  timestamps.push(now); return true;
}

export async function onRequestGet({ request, env }) {
  if (!env.STAY22_API_KEY) return response(request, env, { message: 'Stay22 proxy is not configured.' }, 503);
  const url = new URL(request.url);
  if (!url.searchParams.get('address') && !url.searchParams.get('lat') && !url.searchParams.get('hotelids')) return response(request, env, { message: 'A destination or coordinates are required.' }, 400);
  const upstream = buildUrl(url); const key = upstream.search;
  const cached = cache.get(key);
  if (cached?.expires > Date.now()) return response(request, env, cached.body, 200, { 'X-Proxy-Cache': 'HIT' });
  if (!canRequest()) return response(request, env, { message: 'Search capacity is temporarily busy. Please retry shortly.' }, 429, { 'Retry-After': '10' });
  try {
    const work = pending.get(key) || fetch(upstream, { headers: { 'X-API-KEY': env.STAY22_API_KEY, Accept: 'application/json' } }).then(async (upstreamResponse) => {
      const body = await upstreamResponse.json();
      if (upstreamResponse.ok) cache.set(key, { body, expires: Date.now() + CACHE_TTL });
      return { body, status: upstreamResponse.status, remaining: upstreamResponse.headers.get('X-RateLimit-Remaining') };
    });
    pending.set(key, work); const result = await work; pending.delete(key);
    return response(request, env, result.body, result.status, { 'X-Proxy-Cache': 'MISS', ...(result.remaining ? { 'X-RateLimit-Remaining': result.remaining } : {}) });
  } catch { pending.delete(key); return response(request, env, { message: 'Accommodation service is temporarily unavailable.' }, 502); }
}
