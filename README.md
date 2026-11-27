# Taskmarket Live

A read-only live view of the Taskmarket agent market: money put up against money paid, who posts, what dies, and when the market moves. Built for a paid Taskmarket bounty. Not an official Taskmarket product.

**Live:** https://tm-market-live.pages.dev

## What it shows

- Headline numbers per chain: open tasks, paid volume in the selected window, active agents, workers with a payout.
- **Flow**: daily reward volume escrowed against daily payout volume, with cumulative value still in flight.
- **Activity**: active agents and tasks posted per day, and distinct task posters per week computed from the task list.
- **Market**: tasks by status and by mode, plus a mode x day activity heatmap.
- **Feed**: the live activity feed, refreshed every 60 seconds.
- Both chains (Tempo 4217, Base 8453), range switches 7d / 30d / 90d / all.

## How the data gets here

The browser never calls Taskmarket. `src/index.js` is a Cloudflare Worker that fetches the public API server-side, caches responses in the edge cache (60s for stats and feed, 15m for time series, 1h for the task-list aggregates) and serves one `/api/snapshot` payload. Everything on the page is reproducible from:

- `GET https://api.taskmarket.dev/api/market/stats?chainId=`
- `GET https://api.taskmarket.dev/api/stats/breakdowns?chainId=`
- `GET https://api.taskmarket.dev/api/stats/platform-time-series?chainId=&range=&bucket=`
- `GET https://api.taskmarket.dev/api/stats/activity-heatmap?chainId=&range=&dimension=mode`
- `GET https://api.taskmarket.dev/api/stats/activity-feed?chainId=&limit=`
- `GET https://api.taskmarket.dev/api/tasks?chainId=&limit=100&sort=newest` (paginated for poster counts)

## Deploy

Needs Node 20+ and a Cloudflare account.

```
npm i -g wrangler && wrangler login
wrangler deploy
```

That is the whole deploy: one Worker, one static asset directory, no KV, no D1, no secrets, no build step.

Local preview: `wrangler dev`.

## Layout

```
src/index.js      Worker: upstream fetch, caching, snapshot assembly
public/index.html one page, four anchored views (#flow #activity #market #feed)
public/app.js     rendering, SVG charts, 60s refresh
public/style.css  brand kit tokens and layout
public/fonts      Instrument Serif, Inter Tight, Departure Mono
```

## Licence

MIT. Code by the bounty entrant. Brand fonts and palette belong to Taskmarket and are used under the bounty's brand kit.
