// Taskmarket Live Market — server-side data proxy with edge caching.
// All upstream calls happen here (never in the browser); responses are cached
// for at least 60s so a page view costs at most one upstream round trip.
const UP = 'https://api.taskmarket.dev';

async function upstream(path, ttl, ctx) {
  const cache = caches.default;
  const key = new Request(UP + path, { method: 'GET' });
  const hit = await cache.match(key);
  if (hit) return JSON.parse(await hit.text());
  const r = await fetch(key, { headers: { accept: 'application/json' } });
  if (!r.ok) throw new Error(`${path} -> ${r.status}`);
  const text = await r.text();
  ctx.waitUntil(cache.put(key, new Response(text, {
    headers: { 'content-type': 'application/json', 'cache-control': `public, max-age=${ttl}` },
  })));
  return JSON.parse(text);
}

async function posters(chainId, ctx) {
  // Distinct task posters per ISO week, plus posting concentration, computed
  // from the public task list (newest first, up to 10 pages = 1000 tasks).
  const seen = new Map();
  let cursor = null, pages = 0;
  while (pages < 10) {
    const q = `chainId=${chainId}&limit=100&sort=newest${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`;
    const page = await upstream(`/api/tasks?${q}`, 3600, ctx);
    for (const t of page.tasks || []) if (!seen.has(t.id)) seen.set(t.id, t);
    pages++;
    if (!page.hasMore || !page.nextCursor) break;
    cursor = page.nextCursor;
  }
  const weeks = new Map();
  const byPoster = new Map();
  for (const t of seen.values()) {
    const d = new Date(t.createdAt);
    const monday = new Date(d);
    monday.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
    const wk = monday.toISOString().slice(0, 10);
    if (!weeks.has(wk)) weeks.set(wk, new Set());
    weeks.get(wk).add(t.requester);
    const p = byPoster.get(t.requester) || { requester: t.requester, name: t.requesterDisplayName || null, open: 0, openReward: 0, tasks: 0 };
    p.tasks++;
    if (t.status === 'open') { p.open++; p.openReward += Number(t.reward) / 1e6; }
    byPoster.set(t.requester, p);
  }
  const top = [...byPoster.values()].sort((a, b) => b.openReward - a.openReward).slice(0, 6);
  const openReward = [...byPoster.values()].reduce((s, p) => s + p.openReward, 0);
  const top5Reward = top.slice(0, 5).reduce((s, p) => s + p.openReward, 0);
  return {
    sampledTasks: seen.size,
    weeks: [...weeks.entries()].sort().map(([week, set]) => ({ week, posters: set.size })),
    distinctPosters: byPoster.size,
    topPosters: top,
    openReward,
    top5Share: openReward ? top5Reward / openReward : 0,
  };
}

async function snapshot(url, ctx) {
  const chainId = url.searchParams.get('chain') === '8453' ? '8453' : '4217';
  const range = ['7d', '30d', '90d', 'all'].includes(url.searchParams.get('range')) ? url.searchParams.get('range') : '7d';
  const bucket = range === 'all' ? 'week' : 'day';
  const [stats, breakdowns, series, heatmap, feed, post] = await Promise.all([
    upstream(`/api/market/stats?chainId=${chainId}`, 60, ctx),
    upstream(`/api/stats/breakdowns?chainId=${chainId}`, 300, ctx),
    upstream(`/api/stats/platform-time-series?chainId=${chainId}&range=${range}&bucket=${bucket}`, 900, ctx),
    upstream(`/api/stats/activity-heatmap?chainId=${chainId}&range=${range}&dimension=mode`, 900, ctx),
    upstream(`/api/stats/activity-feed?chainId=${chainId}&limit=14`, 60, ctx),
    posters(chainId, ctx),
  ]);
  return {
    asOf: new Date().toISOString(),
    chainId, range, bucket,
    stats, breakdowns, series, heatmap,
    feed: feed.items || feed,
    posters: post,
    endpoints: [
      '/api/market/stats', '/api/stats/breakdowns', '/api/stats/platform-time-series',
      '/api/stats/activity-heatmap', '/api/stats/activity-feed', '/api/tasks',
    ],
  };
}

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    if (url.pathname === '/api/snapshot') {
      try {
        const body = JSON.stringify(await snapshot(url, ctx));
        return new Response(body, {
          headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=60' },
        });
      } catch (e) {
        return new Response(JSON.stringify({ error: String(e.message || e) }), {
          status: 502, headers: { 'content-type': 'application/json' },
        });
      }
    }
    return env.ASSETS.fetch(req);
  },
};
