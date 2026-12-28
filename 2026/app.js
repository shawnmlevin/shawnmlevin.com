// My Year in Graphs — renders every metric in data/2026.json.
// Data shape: { year, sample, metrics: [{id, name, category, type, unit, source, sample?, through?, privacy?, defaultView?, scale?}],
//               values: { metricId: { "YYYY-MM-DD": number } } }
// type: "binary" (did it / didn't), "count" (how many), "measure" (a reading like hours of sleep).

const CATEGORIES = [
  { id: "mind", name: "Mind", blurb: "Writing and thinking" },
  { id: "movement", name: "Movement", blurb: "Workouts" },
  { id: "health", name: "Health", blurb: "Sleep and check-ins" },
  { id: "life", name: "Life", blurb: "Everything else" },
];
const VIEWS = { default: "Default", github: "GitHub style", calendar: "Calendar", chart: "Lines/Bars", random: "Random" };
const DRAWN = ["github", "calendar", "chart"];
const DID = {
  journal: "Journaled", yoga: "Did yoga", lifting: "Lifted", vitamins: "Took vitamins",
  bp: "Checked blood pressure", weight: "Weighed in", vitals: "Vitals elevated",
};
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

let DATA, DATES, START_DOW;
const choice = {}; // per-card view choice

const fmt = (n, d = 0) => n.toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: d });
const plural = (n, unit) => (unit === "min" || unit === "hr" ? unit : n === 1 ? unit : unit + "s");
const dayLabel = (iso) => new Date(iso + "T12:00:00Z").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
const shortDate = (iso) => new Date(iso + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

function defaultView(m) {
  if (m.defaultView) return m.defaultView;
  if (m.id === "vitals") return "calendar";
  return m.type === "binary" ? "github" : "chart";
}
function resolveView(m) {
  const v = choice[m.id] || "default";
  if (v === "default") return defaultView(m);
  if (v === "random") return DRAWN[Math.floor(Math.random() * DRAWN.length)];
  return v;
}

/* ---------- data helpers ---------- */
function series(m) {
  const vals = DATA.values[m.id] || {};
  // Days before m.from or after m.through have no data, which is different from zero.
  return DATES.map((d) => (d in vals ? vals[d] : m.type === "measure" || (m.through && d > m.through) || (m.from && d < m.from) ? null : 0));
}
function levels(m, s) {
  if (m.type === "binary") return (v) => (v ? 4 : 0);
  const present = s.filter((v) => v);
  if (m.type === "measure") {
    const lo = Math.min(...present), hi = Math.max(...present);
    return (v) => (v == null ? 0 : 1 + Math.min(3, Math.floor(((v - lo) / (hi - lo || 1)) * 4)));
  }
  // m.scale sets fixed cutoffs, for metrics where most days are alike and ranking them would mislead.
  if (m.scale) return (v) => (!v ? 0 : 1 + m.scale.filter((cut) => v >= cut).length);
  const sorted = [...present].sort((a, b) => a - b);
  const q = (p) => sorted[Math.floor(p * (sorted.length - 1))];
  const [a, b, c] = [q(0.25), q(0.5), q(0.75)];
  return (v) => (!v ? 0 : v <= a ? 1 : v <= b ? 2 : v <= c ? 3 : 4);
}
const MIX = [0, 30, 55, 78, 100];
const fill = (cat, lvl) => (lvl === 0 ? "var(--empty)" : `color-mix(in oklab, var(--${cat}) ${MIX[lvl]}%, var(--empty))`);

function tipText(m, iso, v) {
  if (m.type === "binary" && v != null) return `${dayLabel(iso)} · <b>${v ? DID[m.id] || m.name : "No"}</b>`;
  if (v == null) return `${dayLabel(iso)} · ${m.through && iso > m.through ? "no data yet" : m.type === "measure" ? "no reading" : "no data"}`;
  const d = m.type === "measure" ? 1 : 0;
  return `${dayLabel(iso)} · <b>${fmt(v, d)} ${plural(v, m.unit)}</b>`;
}

function stats(m, s) {
  const out = [];
  if (m.type === "binary") {
    const total = s.reduce((a, b) => a + b, 0);
    const known = s.filter((v) => v != null).length;
    let best = 0, run = 0;
    s.forEach((v) => { run = v ? run + 1 : 0; best = Math.max(best, run); });
    out.push({ v: fmt(total), u: plural(total, "day"), l: known < s.length ? `${Math.round((total / known) * 100)}% of days through ${shortDate(m.through)}` : `${Math.round((total / known) * 100)}% of the year` });
    out.push({ v: `${best} ${plural(best, "day")}`, l: m.id === "vitals" ? "Longest stretch" : "Longest streak" });
  } else if (m.type === "count") {
    const total = s.reduce((a, b) => a + b, 0);
    const max = Math.max(...s), at = DATES[s.indexOf(max)];
    out.push({ v: fmt(total), u: plural(total, m.unit), l: m.through && m.through < DATES[DATES.length - 1] ? `Through ${shortDate(m.through)}` : "Total for the year" });
    const known = s.filter((v) => v != null).length, active = s.filter(Boolean).length;
    if (m.unit === "min") out.push({ v: fmt(active), l: active === known ? (m.from ? `Days active, every day since ${shortDate(m.from)}` : "Days active, a perfect record") : "Days active" });
    out.push({ v: `${fmt(total / known, 1)}${m.unit === "min" ? " min" : ""}`, l: `Per day on average` });
    out.push({ v: `${fmt(max)} ${plural(max, m.unit)}`, l: `Biggest day, ${shortDate(at)}` });
  } else {
    const present = s.filter((v) => v != null);
    const avg = present.reduce((a, b) => a + b, 0) / present.length;
    out.push({ v: fmt(avg, 1), u: plural(avg, m.unit), l: "Average per night" });
    out.push({ v: fmt(present.filter((v) => v >= 7).length), l: "Nights with 7+ hours" });
    out.push({ v: `${fmt(Math.min(...present), 1)}–${fmt(Math.max(...present), 1)} hr`, l: "Shortest to longest" });
  }
  const monthly = monthTotals(m, s);
  const bm = monthly.indexOf(Math.max(...monthly));
  const perfect = m.type === "binary" && s.every((v) => v == null || v); // no "best month" when every recorded day counts
  if (m.type !== "measure" && m.id !== "vitals" && !perfect) out.push({ v: MONTHS[bm], l: `Best month (${fmt(monthly[bm])})` });
  return out;
}
function monthTotals(m, s) {
  const sum = Array(12).fill(0), n = Array(12).fill(0);
  DATES.forEach((d, i) => { const mo = +d.slice(5, 7) - 1; if (s[i] != null) { sum[mo] += s[i]; n[mo]++; } });
  return m.type === "measure" ? sum.map((v, i) => (n[i] ? v / n[i] : 0)) : sum;
}

/* ---------- views ---------- */
function githubView(m, s) {
  const lv = levels(m, s), P = 13, C = 11, L = 30, T = 18;
  const cols = Math.ceil((s.length + START_DOW) / 7);
  let cells = "", labels = "";
  s.forEach((v, i) => {
    const k = i + START_DOW, x = L + Math.floor(k / 7) * P, y = T + (k % 7) * P;
    cells += `<rect class="cell" x="${x}" y="${y}" width="${C}" height="${C}" style="fill:${fill(m.category, lv(v))}" data-tip="${esc(tipText(m, DATES[i], v))}"/>`;
    if (DATES[i].endsWith("-01")) labels += `<text x="${x}" y="11">${MONTHS[+DATES[i].slice(5, 7) - 1]}</text>`;
  });
  ["Mon", "Wed", "Fri"].forEach((d, j) => (labels += `<text x="0" y="${T + (j * 2 + 1) * P + 9}">${d}</text>`));
  return `<svg viewBox="0 0 ${L + cols * P} ${T + 7 * P}" role="img" aria-label="${esc(m.name)}, one square per day">${labels}${cells}</svg>` + legend(m);
}

function calendarView(m, s) {
  const lv = levels(m, s), P = 16, C = 14, T = 14;
  let html = `<div class="months">`;
  for (let mo = 0; mo < 12; mo++) {
    const idx = DATES.map((d, i) => [d, i]).filter(([d]) => +d.slice(5, 7) - 1 === mo);
    const first = new Date(idx[0][0] + "T12:00:00Z").getUTCDay();
    let cells = "SMTWTFS".split("").map((d, j) => `<text x="${j * P + C / 2}" y="10" text-anchor="middle">${d}</text>`).join("");
    idx.forEach(([d, i], n) => {
      const k = n + first;
      cells += `<rect class="cell" x="${(k % 7) * P}" y="${T + Math.floor(k / 7) * P}" width="${C}" height="${C}" style="fill:${fill(m.category, lv(s[i]))}" data-tip="${esc(tipText(m, d, s[i]))}"/>`;
    });
    html += `<div><div class="m-name">${MONTHS[mo]}</div><svg viewBox="0 0 ${7 * P - 2} ${T + 6 * P - 2}" role="img" aria-label="${MONTHS[mo]}">${cells}</svg></div>`;
  }
  return html + `</div>` + legend(m);
}

function legend(m) {
  if (m.type === "binary")
    return `<div class="legend"><i style="background:var(--empty)"></i> No <i style="background:${fill(m.category, 4)};margin-left:8px"></i> ${esc(DID[m.id] || "Yes")}</div>`;
  return `<div class="legend">${m.type === "measure" ? "Shorter" : "Less"} ${[0, 1, 2, 3, 4].map((l) => `<i style="background:${fill(m.category, l)}"></i>`).join("")} ${m.type === "measure" ? "Longer" : "More"}</div>`;
}

function niceTicks(lo, hi, n = 4) {
  const raw = (hi - lo) / n, mag = 10 ** Math.floor(Math.log10(raw || 1));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((k) => k >= raw);
  const start = Math.floor(lo / step) * step, ticks = [];
  for (let t = start; t <= hi + step * 0.999; t += step) ticks.push(+t.toFixed(6));
  return ticks;
}

function chartView(m, s) {
  const W = 900, H = 230, ml = 44, mr = 64, mt = 16, mb = 26, pw = W - ml - mr, ph = H - mt - mb;
  const color = `var(--${m.category})`;
  let body = "", y, ticks, hover = [];
  const xDay = (i) => ml + (i / (s.length - 1)) * pw;

  // month ticks along the bottom
  let xAxis = "";
  DATES.forEach((d, i) => { if (d.endsWith("-01")) xAxis += `<text x="${xDay(i)}" y="${H - 6}">${MONTHS[+d.slice(5, 7) - 1]}</text>`; });

  if (m.type === "count") {
    const weeks = [];
    s.forEach((v, i) => { const w = Math.floor(i / 7); weeks[w] = (weeks[w] || 0) + v; });
    ticks = niceTicks(0, Math.max(...weeks));
    y = (v) => mt + ph - (v / ticks[ticks.length - 1]) * ph;
    const band = pw / weeks.length, bw = Math.min(24, band - 2), top = weeks.indexOf(Math.max(...weeks));
    weeks.forEach((v, w) => {
      const x = ml + w * band + (band - bw) / 2, y0 = mt + ph, yt = y(v), r = Math.min(4, bw / 2, y0 - yt);
      if (v > 0) body += `<path d="M${x},${y0}V${yt + r}Q${x},${yt} ${x + r},${yt}H${x + bw - r}Q${x + bw},${yt} ${x + bw},${yt + r}V${y0}Z" style="fill:${color}" class="bar" data-w="${w}"/>`;
      const label = `Week of ${shortDate(DATES[w * 7])} · <b>${fmt(v)} ${plural(v, m.unit)}</b>`;
      body += `<rect class="hit" x="${ml + w * band}" y="${mt}" width="${band}" height="${ph}" data-tip="${esc(label)}"/>`;
      if (w === top) body += `<text x="${x + bw / 2}" y="${yt - 5}" text-anchor="middle" style="fill:var(--ink)">${fmt(v)}</text>`;
    });
  } else if (m.type === "binary") {
    let run = 0;
    const lastKnown = s.reduce((k, v, i) => (v == null ? k : i), 0);
    const cum = s.slice(0, lastKnown + 1).map((v) => (run += v || 0)); // the line stops at the last known day
    ticks = niceTicks(0, run);
    y = (v) => mt + ph - (v / ticks[ticks.length - 1]) * ph;
    const pts = cum.map((v, i) => `${xDay(i).toFixed(1)},${y(v).toFixed(1)}`);
    body += `<path d="M${ml},${mt + ph}L${pts.join("L")}L${xDay(cum.length - 1)},${mt + ph}Z" style="fill:${color};opacity:.1"/>`;
    body += `<path d="M${pts.join("L")}" fill="none" style="stroke:${color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
    const ex = xDay(cum.length - 1), ey = y(run);
    body += `<circle cx="${ex}" cy="${ey}" r="4.5" style="fill:${color};stroke:var(--surface)" stroke-width="2"/>`;
    body += `<text x="${ex + 9}" y="${ey + 4}" style="fill:var(--ink)">${fmt(run)} days</text>`;
    hover = cum.map((v, i) => ({ x: xDay(i), y: y(v), t: `${dayLabel(DATES[i])} · <b>${fmt(v)} ${plural(v, "day")} so far</b>` }));
  } else {
    const present = s.filter((v) => v != null);
    ticks = niceTicks(Math.floor(Math.min(...present)), Math.ceil(Math.max(...present)));
    const lo = ticks[0], hi = ticks[ticks.length - 1];
    y = (v) => mt + ph - ((v - lo) / (hi - lo)) * ph;
    s.forEach((v, i) => { if (v != null) body += `<circle cx="${xDay(i)}" cy="${y(v)}" r="1.8" style="fill:${color};opacity:.3"/>`; });
    const avg = s.map((_, i) => { const w = s.slice(Math.max(0, i - 6), i + 1).filter((v) => v != null); return w.length ? w.reduce((a, b) => a + b, 0) / w.length : null; });
    const pts = avg.map((v, i) => `${xDay(i).toFixed(1)},${y(v).toFixed(1)}`);
    const mean = present.reduce((a, b) => a + b, 0) / present.length;
    body += `<line x1="${ml}" x2="${ml + pw}" y1="${y(mean)}" y2="${y(mean)}" style="stroke:var(--ink-2)" stroke-width="1.5" stroke-dasharray="6 4"/>`;
    body += `<text x="${ml + pw + 6}" y="${y(mean) + 4}">Avg ${fmt(mean, 1)}</text>`;
    body += `<path d="M${pts.join("L")}" fill="none" style="stroke:${color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
    hover = avg.map((v, i) => ({ x: xDay(i), y: y(v), t: `${dayLabel(DATES[i])} · <b>${s[i] == null ? "no reading" : fmt(s[i], 1) + " hr"}</b> · 7-day avg ${fmt(v, 1)}` }));
  }

  const grid = ticks.map((t) => `<line x1="${ml}" x2="${ml + pw}" y1="${y(t)}" y2="${y(t)}" style="stroke:${t === ticks[0] ? "var(--axis)" : "var(--grid)"}"/><text x="${ml - 8}" y="${y(t) + 4}" text-anchor="end">${fmt(t, t % 1 ? 1 : 0)}</text>`).join("");
  const cross = hover.length
    ? `<line class="xh" y1="${mt}" y2="${mt + ph}" style="stroke:var(--axis)" visibility="hidden"/><circle class="xd" r="4.5" style="fill:${color};stroke:var(--surface)" stroke-width="2" visibility="hidden"/><rect class="hit track" x="${ml}" y="${mt}" width="${pw}" height="${ph}"/>`
    : "";
  const caption = m.type === "count" ? "Weekly totals" : m.type === "binary" ? "Running total of days" : "Each night, with a 7-day average";
  const svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(m.name)}: ${caption}">${grid}${xAxis}${body}${cross}</svg>`;
  return { html: `<div class="meta" style="margin-bottom:6px">${caption}</div>${svg}`, hover };
}

/* ---------- page ---------- */
function renderChart(m) {
  const s = series(m), host = document.getElementById(`chart-${m.id}`), view = resolveView(m);
  host.dataset.view = view;
  if (view === "github") host.innerHTML = githubView(m, s);
  else if (view === "calendar") host.innerHTML = calendarView(m, s);
  else {
    const { html, hover } = chartView(m, s);
    host.innerHTML = html;
    attachCrosshair(host, hover);
  }
}

function card(m) {
  const s = series(m);
  const st = stats(m, s).map((x) => `<div class="stat"><div class="v">${x.v}${x.u ? `<small>${x.u}</small>` : ""}</div><div class="l">${x.l}</div></div>`).join("");
  const opts = Object.entries(VIEWS).map(([k, v]) => `<option value="${k}">${v}</option>`).join("");
  const monthly = monthTotals(m, s);
  const head = m.type === "measure" ? `Avg ${m.unit}` : m.type === "binary" ? "Days" : `Total ${plural(2, m.unit)}`;
  const rows = monthly.map((v, i) => `<tr><td>${MONTHS[i]}</td><td>${fmt(v, m.type === "measure" ? 1 : 0)}</td></tr>`).join("");
  const sample = m.sample ? " · Sample data" : "";
  return `<article class="card" id="${m.id}">
    <div class="card-head">
      <div><h3>${esc(m.name)}</h3><p class="meta">${esc(m.source)}${m.privacy ? " · " + esc(m.privacy) : ""}${sample}</p></div>
      <label class="meta">View <select data-metric="${m.id}" aria-label="Chart style for ${esc(m.name)}">${opts}</select></label>
    </div>
    <div class="stats">${st}</div>
    <div class="chart" id="chart-${m.id}"></div>
    <details class="table"><summary>Show by month</summary><table><tr><th>Month</th><th>${head}</th></tr>${rows}</table></details>
  </article>`;
}

function build() {
  DATES = [];
  for (let d = new Date(Date.UTC(DATA.year, 0, 1)); d.getUTCFullYear() === DATA.year; d.setUTCDate(d.getUTCDate() + 1)) DATES.push(d.toISOString().slice(0, 10));
  START_DOW = new Date(DATES[0] + "T12:00:00Z").getUTCDay();

  const cats = CATEGORIES.filter((c) => DATA.metrics.some((m) => m.category === c.id));
  document.getElementById("jump").innerHTML = cats.map((c) => `<li><a href="#cat-${c.id}"><span class="swatch" style="background:var(--${c.id})"></span>${c.name}</a></li>`).join("");
  document.getElementById("sections").innerHTML = cats.map((c) => `<section class="section" id="cat-${c.id}">
      <div class="section-head"><h2><span class="swatch" style="background:var(--${c.id})"></span>${c.name}</h2><p>${c.blurb}</p></div>
      ${DATA.metrics.filter((m) => m.category === c.id).map(card).join("")}
    </section>`).join("");

  const gv = document.getElementById("global-views");
  gv.innerHTML = Object.entries(VIEWS).map(([k, v]) => `<button role="radio" aria-checked="${k === "default"}" data-view="${k}">${v}</button>`).join("");
  gv.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    gv.querySelectorAll("button").forEach((x) => x.setAttribute("aria-checked", x === b));
    DATA.metrics.forEach((m) => { choice[m.id] = b.dataset.view; document.querySelector(`select[data-metric="${m.id}"]`).value = b.dataset.view; renderChart(m); });
  });
  document.addEventListener("change", (e) => {
    const sel = e.target.closest("select[data-metric]"); if (!sel) return;
    const m = DATA.metrics.find((x) => x.id === sel.dataset.metric);
    choice[m.id] = sel.value; renderChart(m);
  });

  DATA.metrics.forEach(renderChart);
  setupTips();
  setupJumpHighlight(cats);
}

/* ---------- hover ---------- */
const tip = () => document.getElementById("tip");
function showTip(html, x, y) { const t = tip(); t.innerHTML = html; t.style.left = x + "px"; t.style.top = y + "px"; t.hidden = false; }
function setupTips() {
  document.addEventListener("mouseover", (e) => {
    const el = e.target.closest("[data-tip]"); if (!el) return;
    const r = el.getBoundingClientRect();
    showTip(el.dataset.tip, r.left + r.width / 2, el.classList.contains("hit") ? Math.max(r.top, e.clientY - 20) : r.top);
  });
  document.addEventListener("mouseout", (e) => { if (e.target.closest("[data-tip]")) tip().hidden = true; });
  window.addEventListener("scroll", () => (tip().hidden = true), { passive: true });
}
function attachCrosshair(host, pts) {
  if (!pts.length) return;
  const svg = host.querySelector("svg"), track = svg.querySelector(".track"), xh = svg.querySelector(".xh"), xd = svg.querySelector(".xd");
  track.addEventListener("mousemove", (e) => {
    const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY;
    const loc = p.matrixTransform(svg.getScreenCTM().inverse());
    let best = pts[0]; for (const q of pts) if (Math.abs(q.x - loc.x) < Math.abs(best.x - loc.x)) best = q;
    xh.setAttribute("x1", best.x); xh.setAttribute("x2", best.x); xh.setAttribute("visibility", "visible");
    xd.setAttribute("cx", best.x); xd.setAttribute("cy", best.y); xd.setAttribute("visibility", "visible");
    const r = svg.getBoundingClientRect(), scale = r.width / svg.viewBox.baseVal.width;
    showTip(best.t, r.left + best.x * scale, r.top + best.y * scale - 6);
  });
  track.addEventListener("mouseleave", () => { xh.setAttribute("visibility", "hidden"); xd.setAttribute("visibility", "hidden"); tip().hidden = true; });
}
function setupJumpHighlight(cats) {
  const links = [...document.querySelectorAll(".jump a")];
  const io = new IntersectionObserver((entries) => {
    entries.forEach((en) => { if (en.isIntersecting) links.forEach((a) => a.setAttribute("aria-current", a.hash === "#" + en.target.id)); });
  }, { rootMargin: "-30% 0px -60% 0px" });
  cats.forEach((c) => io.observe(document.getElementById(`cat-${c.id}`)));
}

fetch("data/2026.json").then((r) => r.json()).then((d) => { DATA = d; build(); })
  .catch(() => { document.getElementById("sections").innerHTML = `<p class="meta">Couldn't load data/2026.json. Open this page through a local server, not as a file.</p>`; });
