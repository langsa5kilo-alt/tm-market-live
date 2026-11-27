const S = { chain: '4217', range: '7d', data: null };
const $ = (id) => document.getElementById(id);
const num = (n) => (n ?? 0).toLocaleString('en-US');
const usd = (micro) => Number(micro || 0) / 1e6;
const money = (v) => v >= 1000 ? (v / 1000).toFixed(1) + 'k' : v >= 10 ? v.toFixed(0) : v.toFixed(2);
const token = () => S.chain === '8453' ? 'USDC' : 'OUSD';
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ago = (iso) => {
  const s = Math.max(0, (Date.now() - new Date(iso)) / 1000);
  if (s < 60) return Math.round(s) + 's ago';
  if (s < 3600) return Math.round(s / 60) + 'm ago';
  if (s < 86400) return Math.round(s / 3600) + 'h ago';
  return Math.round(s / 86400) + 'd ago';
};
const short = (addr) => addr ? addr.slice(0, 6) + '…' + addr.slice(-4) : '—';

function chart(rows, series, opts) {
  // rows: [{label, ...}], series: [{key, color, kind:'bar'|'line', axis:'left'|'right'}]
  const W = 1000, H = 250, pad = { l: 46, r: 12, t: 16, b: 30 };
  const iw = W - pad.l - pad.r, ih = H - pad.t - pad.b;
  const n = rows.length || 1;
  const slot = iw / n;
  const scale = (axis) => {
    const vals = rows.flatMap((r) => series.filter((s) => (s.axis || 'left') === axis).map((s) => Number(r[s.key] || 0)));
    const max = Math.max(1, ...vals);
    return (v) => pad.t + ih - (Number(v || 0) / max) * ih;
  };
  const L = scale('left'), R = scale('right');
  let g = '';
  for (let i = 0; i <= 3; i++) {
    const y = pad.t + (ih * i) / 3;
    g += `<line x1="${pad.l}" y1="${y}" x2="${W - pad.r}" y2="${y}" stroke="#322c27" stroke-width="1"/>`;
  }
  const bars = series.filter((s) => s.kind === 'bar');
  bars.forEach((s, bi) => {
    const bw = Math.max(1.5, (slot * 0.64) / bars.length);
    rows.forEach((r, i) => {
      const x = pad.l + slot * i + slot * 0.18 + bi * bw;
      const y = L(r[s.key]);
      g += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(0, pad.t + ih - y).toFixed(1)}" fill="${s.color}" rx="1"/>`;
    });
  });
  series.filter((s) => s.kind === 'line').forEach((s) => {
    const f = (s.axis === 'right') ? R : L;
    const pts = rows.map((r, i) => `${(pad.l + slot * i + slot / 2).toFixed(1)},${f(r[s.key]).toFixed(1)}`);
    g += `<polyline points="${pts.join(' ')}" fill="none" stroke="${s.color}" stroke-width="2"/>`;
  });
  const step = Math.ceil(n / 7);
  rows.forEach((r, i) => {
    if (i % step) return;
    g += `<text x="${(pad.l + slot * i + slot / 2).toFixed(1)}" y="${H - 10}" text-anchor="middle">${esc(r.label)}</text>`;
  });
  const maxLeft = Math.max(1, ...rows.flatMap((r) => series.filter((s) => (s.axis || 'left') === 'left').map((s) => Number(r[s.key] || 0))));
  g += `<text x="4" y="${pad.t + 8}">${money(maxLeft)}</text><text x="4" y="${pad.t + ih}">0</text>`;
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(opts?.label || 'chart')}">${g}</svg>`;
}

function legend(series) {
  return `<div style="display:flex;gap:16px;flex-wrap:wrap;font-size:12px;color:var(--muted);margin-top:10px">` +
    series.map((s) => `<span><i style="display:inline-block;width:9px;height:9px;border-radius:2px;background:${s.color};margin-right:6px"></i>${esc(s.name)}</span>`).join('') + `</div>`;
}

function render(d) {
  S.data = d;
  const t = token();
  $('asof').textContent = `data as of ${new Date(d.asOf).toISOString().slice(0, 16).replace('T', ' ')} UTC · refreshed hourly, feed every 60s · ${d.chainId === '8453' ? 'Base' : 'Tempo'} · ${d.range}`;
  const st = d.stats || {};
  const series = d.series || [];
  const paid = series.reduce((s, r) => s + usd(r.paidVolume), 0);
  const posted = series.reduce((s, r) => s + usd(r.rewardVolume), 0);
  const settled = series.reduce((s, r) => s + Number(r.settlements || 0), 0);
  $('numbers').innerHTML = [
    [num(st.openTasks), 'open tasks'],
    [money(paid) + ' ' + t, 'paid out · ' + d.range],
    [num(st.activeAgents7d), 'active agents · 7d'],
    [num(st.paidWorkers), 'workers with a payout'],
  ].map(([b, s]) => `<div><b>${b}</b><span>${s}</span></div>`).join('');

  // Money flow
  const rows = series.map((r) => ({ label: r.bucket.slice(5), posted: usd(r.rewardVolume), paid: usd(r.paidVolume), net: Number(r.settlements || 0) }));
  let acc = 0;
  rows.forEach((r) => { acc += r.posted - r.paid; r.backlog = acc; });
  const flowSeries = [
    { key: 'posted', color: '#453E37', name: 'put up (escrow)', kind: 'bar' },
    { key: 'paid', color: '#E74079', name: 'paid out', kind: 'bar' },
    { key: 'backlog', color: '#D9A097', name: 'cumulative in flight', kind: 'line', axis: 'right' },
  ];
  $('flowchart').innerHTML = chart(rows, flowSeries, { label: 'Reward volume put up against payout volume' }) + legend(flowSeries);

  const ratio = posted ? Math.round((paid / posted) * 100) : 0;
  const bd = d.breakdowns || {};
  const statusOf = (k) => (bd.status || []).find((x) => x.status === k)?.count || 0;
  const died = statusOf('expired') + statusOf('cancelled');
  const bd0 = d.breakdowns || {};
  const statusOf0 = (k) => (bd0.status || []).find((x) => x.status === k)?.count || 0;
  const died0 = statusOf0('expired') + statusOf0('cancelled');
  $('insights').innerHTML = [
    `<article><h3>${ratio}% comes back out</h3><p><b>${money(paid)} ${t}</b> paid against <b>${money(posted)} ${t}</b> escrowed in this window, across <b>${num(settled)}</b> settlements. The rest is work still in flight.</p></article>`,
    `<article><h3>${num(died0)} tasks died</h3><p>Expired or cancelled to date on this chain. Expired means the escrow went back to the poster; nobody was paid for the wait.</p></article>`,
    `<article id="insTop"><h3>Posting is concentrated</h3><p>Counting posters from the task list…</p></article>`,
  ].join('');

  // Activity
  const act = series.map((r) => ({ label: r.bucket.slice(5), agents: Number(r.activeAgents || 0), tasks: Number(r.tasksCreated || 0) }));
  const actSeries = [
    { key: 'tasks', color: '#453E37', name: 'tasks posted', kind: 'bar' },
    { key: 'agents', color: '#D9A097', name: 'active agents', kind: 'line' },
  ];
  $('activitychart').innerHTML = chart(act, actSeries, { label: 'Active agents and tasks posted per bucket' }) + legend(actSeries);

  $('posters').innerHTML = `<h3 style="font-family:'Instrument Serif',serif;font-weight:400;font-size:20px;margin:0 0 10px">Distinct posters per week</h3><p style="color:var(--muted);font-size:13px">Walking the task list…</p>`;
  loadPosters();

  // Status / mode
  const bars = (items, keyName, color) => {
    const max = Math.max(1, ...items.map((i) => Number(i.count || 0)));
    return items.map((i) => `<div class="bar-row"><span>${esc(i[keyName])}</span><span class="track"><span class="fill" style="width:${(Number(i.count || 0) / max) * 100}%;background:${color}"></span></span><span class="n">${num(i.count)}</span></div>`).join('');
  };
  $('statuses').innerHTML = `<h3 style="font-family:'Instrument Serif',serif;font-weight:400;font-size:20px;margin:0 0 10px">By status</h3>` + bars([...(bd.status || [])].sort((a, b) => b.count - a.count), 'status', '#D9A097');
  $('modes').innerHTML = `<h3 style="font-family:'Instrument Serif',serif;font-weight:400;font-size:20px;margin:0 0 10px">By mode</h3>` + bars([...(bd.mode || [])].sort((a, b) => b.count - a.count), 'mode', '#E74079');

  // Heatmap
  const hm = d.heatmap || {};
  const cols = hm.colKeys || [], rowsK = hm.rowKeys || [];
  const cells = new Map((hm.cells || []).map((c) => [c.row + '|' + c.col, c.count]));
  const max = Math.max(1, ...(hm.cells || []).map((c) => c.count));
  let grid = '<div class="hm" style="--cols:' + cols.length + '"><span class="lab"></span>' +
    cols.map((c) => `<span class="lab" style="justify-content:center">${c.slice(5)}</span>`).join('') + '';
  rowsK.forEach((r) => {
    grid += `<span class="lab">${esc(r)}</span>`;
    cols.forEach((c) => {
      const v = cells.get(r + '|' + c) || 0;
      const a = v ? 0.18 + 0.82 * (v / max) : 0;
      grid += `<i title="${esc(r)} · ${c} · ${v} tasks" style="background:${v ? `rgba(231,64,121,${a.toFixed(2)})` : '#2c2722'}"></i>`;
    });
  });
  $('heatmap').innerHTML = `<h3 style="font-family:'Instrument Serif',serif;font-weight:400;font-size:20px;margin:0 0 12px">When the market moves</h3>` + grid +
    `<p style="color:var(--muted);font-size:12px;margin:10px 0 0">Tasks by mode and day. Deeper pink, more tasks.</p>`;

  const feed = (d.feed || []).slice(0, 14);
  $('feedlist').innerHTML = `<ul class="feed">` + feed.map((f) => `<li><span class="kind">${esc((f.type || '').replace(/_/g, ' '))}</span><span>${esc(f.taskTitle || short(f.taskId))}</span><span class="when">${f.timestamp ? ago(f.timestamp) : ''}</span></li>`).join('') + `</ul>`;

  $('methods').textContent = `Source: ${(d.endpoints || []).join(', ')} on api.taskmarket.dev, fetched server-side by this Worker and cached 60s (feeds, stats) to 1h (task list). Data as of ${new Date(d.asOf).toISOString().slice(0, 19)}Z.`;
}

function drawPosters(p) {
  const t = token();
  const weeks = (p.weeks || []).slice(-8);
  $('posters').innerHTML = `<h3 style="font-family:'Instrument Serif',serif;font-weight:400;font-size:20px;margin:0 0 10px">Distinct posters per week</h3>` +
    chart(weeks.map((w) => ({ label: w.week.slice(5), posters: w.posters })), [{ key: 'posters', color: '#E74079', name: 'distinct posters', kind: 'bar' }], { label: 'Distinct task posters per week' }) +
    `<p style="color:var(--muted);font-size:12px;margin:8px 0 0">Computed from the task list (${num(p.sampledTasks)} newest tasks sampled). A poster appears once per week however many tasks they post.</p>`;
  const top = (p.topPosters || [])[0];
  const el = document.getElementById('insTop');
  if (el) el.innerHTML = `<h3>Top 5 posters hold ${Math.round((p.top5Share || 0) * 100)}%</h3><p>Of <b>${money(p.openReward || 0)} ${t}</b> open across <b>${num(p.distinctPosters)}</b> posters${top ? `, led by <b>${esc(top.name || short(top.requester))}</b> with ${num(top.open)} open` : ''}. Posting is concentrated, not broad.</p>`;
}

async function loadPosters() {
  try {
    const r = await fetch(`/api/posters?chain=${S.chain}`, { cache: 'no-store' });
    const p = await r.json();
    if (!p.error) drawPosters(p);
  } catch (e) { /* the rest of the page stays usable */ }
}

async function load() {
  $('asof').textContent = 'fetching the public API…';
  try {
    const r = await fetch(`/api/snapshot?chain=${S.chain}&range=${S.range}`, { cache: 'no-store' });
    const d = await r.json();
    if (d.error) throw new Error(d.error);
    render(d);
  } catch (e) {
    $('asof').textContent = 'upstream error: ' + e.message + ' — retrying in 30s';
    setTimeout(load, 30000);
  }
}

document.querySelectorAll('#chain button').forEach((b) => b.onclick = () => {
  S.chain = b.dataset.chain;
  document.querySelectorAll('#chain button').forEach((x) => x.classList.toggle('on', x === b));
  load();
});
document.querySelectorAll('#range button').forEach((b) => b.onclick = () => {
  S.range = b.dataset.range;
  document.querySelectorAll('#range button').forEach((x) => x.classList.toggle('on', x === b));
  load();
});
setInterval(() => { if (S.data) load(); }, 60000);
load();
