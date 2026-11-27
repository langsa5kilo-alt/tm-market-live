import { posters } from '../_lib.js';

export async function onRequestGet({ request, waitUntil }) {
  const key = new Request(new URL(request.url).toString(), { method: 'GET' });
  const cache = caches.default;
  const hit = await cache.match(key);
  if (hit) return hit;
  const chainId = new URL(request.url).searchParams.get('chain') === '8453' ? '8453' : '4217';
  let body;
  try {
    body = JSON.stringify(await posters(chainId, { waitUntil: (p) => waitUntil(p) }));
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e.message || e) }), {
      status: 502, headers: { 'content-type': 'application/json' },
    });
  }
  const res = new Response(body, {
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=60' },
  });
  await cache.put(key, res.clone());
  return res;
}
