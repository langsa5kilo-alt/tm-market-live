import { snapshot } from '../_lib.js';

// The whole snapshot is cached at the edge for 60s, so a busy page costs one
// upstream round trip per minute and repeat views answer from cache.
export async function onRequestGet({ request, waitUntil }) {
  const key = new Request(new URL(request.url).toString(), { method: 'GET' });
  const cache = caches.default;
  const hit = await cache.match(key);
  if (hit) return hit;
  let body;
  try {
    body = JSON.stringify(await snapshot(request, waitUntil));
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
