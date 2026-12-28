(() => {
  "use strict";

  const CHARS = " ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.:-?!'";
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const $ = (s) => document.querySelector(s);

  // GoatCounter events (no cookies; each counted once per page visit)
  const tracked = new Set();
  const track = (name) => {
    if (tracked.has(name)) return;
    tracked.add(name);
    const send = () => window.goatcounter && window.goatcounter.count &&
      window.goatcounter.count({ path: name, title: name, event: true });
    if (window.goatcounter && window.goatcounter.count) send(); else setTimeout(send, 1500);
  };

  /* ---------- Time in Philadelphia ---------- */
  function et(d = new Date()) {
    const f = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/New_York", year: "numeric", month: "numeric", day: "numeric",
      hour: "2-digit", minute: "2-digit", hour12: false,
    });
    const o = {};
    for (const p of f.formatToParts(d)) o[p.type] = p.value;
    return { y: +o.year, m: +o.month, d: +o.day, hh: o.hour === "24" ? "00" : o.hour, mm: o.minute };
  }
  const today = et();

  function daysUntilSept21() {
    const now = Date.UTC(today.y, today.m - 1, today.d);
    let t = Date.UTC(today.y, 8, 21);
    if (t < now) t = Date.UTC(today.y + 1, 8, 21);
    return Math.round((t - now) / 864e5);
  }
  const d921 = daysUntilSept21();
  const isXmasEve = today.m === 12 && today.d === 24;
  // Thanksgiving: fourth Thursday of November. Show the next one; roll over the day after.
  const thanksgiving = (y) => 22 + ((4 - new Date(Date.UTC(y, 10, 1)).getUTCDay() + 7) % 7);
  let tgDay = thanksgiving(today.y);
  if (today.m === 12 || (today.m === 11 && today.d > tgDay)) tgDay = thanksgiving(today.y + 1);
  const isThanksgivingWeek = today.m === 11 && today.d >= tgDay - 3 && today.d <= tgDay;

  /* ---------- Day, evening or night at 30th Street ---------- */
  // Height of the sun over Philadelphia, in degrees, and whether it's still climbing.
  function sun(date = new Date()) {
    const rad = Math.PI / 180, LAT = 39.956, LON = -75.182;
    const n = date.getTime() / 864e5 + 2440587.5 - 2451545;
    const g = (357.529 + 0.98560028 * n) * rad;
    const l = (280.459 + 0.98564736 * n + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * rad;
    const tilt = 23.439 * rad;
    const ra = Math.atan2(Math.cos(tilt) * Math.sin(l), Math.cos(l)) / rad;
    const dec = Math.asin(Math.sin(tilt) * Math.sin(l));
    const turn = 280.46062 + 360.98564737 * n + LON - ra;
    const ha = ((turn % 360) + 540) % 360 - 180;
    const alt = Math.asin(Math.sin(LAT * rad) * Math.sin(dec) +
      Math.cos(LAT * rad) * Math.cos(dec) * Math.cos(ha * rad)) / rad;
    return { alt, rising: ha < 0 };
  }
  function sceneFor(date) {
    const { alt, rising } = sun(date);
    if (alt < -4) return "night";
    return alt < (rising ? 5 : 12) ? "evening" : "day";   // low sun, either end of the day, is golden
  }
  // Add ?scene=day, ?scene=evening or ?scene=night to the address to preview one.
  const forced = new URLSearchParams(location.search).get("scene");
  function setScene() {
    document.documentElement.dataset.scene =
      ["day", "evening", "night"].includes(forced) ? forced : sceneFor(new Date());
  }
  setScene();
  setInterval(setScene, 60000);

  /* ---------- Optional flap sound ---------- */
  let audio = null, noise = null, soundOn = false, lastTick = 0;
  function tick() {
    if (!soundOn || !audio) return;
    const t = audio.currentTime;
    if (t - lastTick < 0.022) return;
    lastTick = t;
    const src = audio.createBufferSource();
    src.buffer = noise;
    const bp = audio.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 1800 + Math.random() * 1400;
    bp.Q.value = 2.5;
    const g = audio.createGain();
    g.gain.value = 0.22;
    src.connect(bp).connect(g).connect(audio.destination);
    src.start();
  }
  $("#sound").addEventListener("click", (e) => {
    if (!audio) {
      audio = new (window.AudioContext || window.webkitAudioContext)();
      noise = audio.createBuffer(1, Math.floor(audio.sampleRate * 0.012), audio.sampleRate);
      const ch = noise.getChannelData(0);
      for (let i = 0; i < ch.length; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / ch.length, 5);
    }
    soundOn = !soundOn;
    e.currentTarget.setAttribute("aria-pressed", String(soundOn));
    e.currentTarget.textContent = soundOn ? "Sound: on" : "Sound: off";
    if (soundOn) { audio.resume(); setLine(name, "SHAWN M. LEVIN", { scramble: true }); }
  });

  /* ---------- Split-flap lines ---------- */
  function makeLine(parent, n) {
    const el = document.createElement("span");
    el.className = "line";
    el.setAttribute("aria-hidden", "true");
    const cells = [];
    for (let i = 0; i < n; i++) {
      const c = document.createElement("span");
      c.className = "cell";
      c.textContent = " ";
      el.appendChild(c);
      cells.push(c);
    }
    parent.appendChild(el);
    return { el, cells, cur: Array(n).fill(" "), timers: [] };
  }

  function show(cell, ch) {
    cell.textContent = ch === " " ? " " : ch;
    if (reduceMotion) return;
    cell.classList.remove("flip");
    void cell.offsetWidth;
    cell.classList.add("flip");
  }

  function setLine(line, text, { delay = 0, align = "left", scramble = false } = {}) {
    const n = line.cells.length;
    text = String(text).toUpperCase();
    if (align === "center") {
      const pad = Math.max(0, Math.floor((n - text.length) / 2));
      text = " ".repeat(pad) + text;
    }
    text = text.padEnd(n).slice(0, n);
    line.timers.forEach(clearTimeout);
    line.timers = [];
    for (let i = 0; i < n; i++) {
      const target = text[i];
      const cell = line.cells[i];
      if (reduceMotion) { show(cell, target); line.cur[i] = target; continue; }
      if (line.cur[i] === target && !(scramble && target !== " ")) continue;
      const steps = 3 + Math.floor(Math.random() * 8);
      const start = delay + i * 28;
      for (let s = 0; s <= steps; s++) {
        line.timers.push(setTimeout(() => {
          const ch = s === steps ? target : CHARS[1 + Math.floor(Math.random() * (CHARS.length - 1))];
          show(cell, ch);
          tick();
          if (s === steps) line.cur[i] = target;
        }, start + s * 62));
      }
    }
  }

  /* ---------- Header + clock ---------- */
  const name = makeLine($("#name"), 14);
  const clock = makeLine($("#clock"), 5);
  setLine(name, "SHAWN M. LEVIN", { delay: 150 });
  function updateClock() {
    const t = et();
    setLine(clock, `${t.hh}:${t.mm}`);
  }
  setTimeout(updateClock, 400);
  setInterval(updateClock, 15000);

  /* ---------- Departures ---------- */
  const sept =
    d921 === 0 ? "NOW BOARDING" : d921 === 1 ? "TOMORROW" : `IN ${d921} DAYS`;

  const departures = [
    { time: "09:21", dest: "ISITSEPTEMBER21ST.COM", track: "9", status: sept,
      href: "https://isitseptember21st.com", label: "Is it September 21st?" },
    { time: `11:${tgDay}`, dest: "HOMEFORTHANKSGIVING.COM", track: String(tgDay), status: isThanksgivingWeek ? "NOW BOARDING" : "DELAYED",
      href: "https://homeforthanksgiving.com", label: "Home for Thanksgiving" },
    { time: "12:24", dest: "NAKATOMI-PLAZA.COM", track: "30", status: isXmasEve ? "PARTY ON 30" : "NOW BOARDING",
      href: "https://nakatomi-plaza.com", label: "Nakatomi Plaza" },
    { time: "12:31", dest: "MY YEAR IN GRAPHS", track: "26", status: "ARRIVED",
      href: "/2026/", label: "My Year in Graphs, 2026" },
    { time: "15:00", dest: "TABLEAU PUBLIC", track: "", status: "NOW SHOWING",
      href: "https://public.tableau.com/app/profile/shawn.m.levin/vizzes", label: "Tableau Public" },
    { time: "17:00", dest: "LINKEDIN", track: "", status: "ON TIME",
      href: "https://www.linkedin.com/in/shawnmlevin/", label: "LinkedIn" },
    { time: "--:--", dest: "UNANNOUNCED", track: "--", status: "IN THE YARD",
      label: "Unannounced. Something is being built." },
  ];

  const rowsEl = $("#rows");
  departures.forEach((d, r) => {
    const row = document.createElement(d.href ? "a" : "div");
    row.className = "row" + (d.href ? "" : " dim");
    row.setAttribute(d.href ? "aria-label" : "title", d.label);
    if (d.href) row.href = d.href;
    const cols = {};
    for (const [key, n] of [["time", 5], ["dest", 23], ["track", 2], ["status", 12]]) {
      const col = document.createElement("span");
      col.className = `${key} c-${key}`;
      row.appendChild(col);
      cols[key] = makeLine(col, n);
    }
    rowsEl.appendChild(row);
    const base = 700 + r * 380;
    setLine(cols.time, d.time, { delay: base });
    setLine(cols.dest, d.dest, { delay: base + 120 });
    setLine(cols.track, d.track, { delay: base + 260 });
    setLine(cols.status, d.status, { delay: base + 320 });

    if (d.href) {
      row.addEventListener("click", (e) => {
        track("board-" + d.dest.toLowerCase());
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0 || reduceMotion) return;
        e.preventDefault();
        setLine(cols.status, "BOARDING");
        setTimeout(() => { location.href = d.href; }, 700);
      });
    }
  });
  // Restore statuses if someone comes back with the browser's back button.
  addEventListener("pageshow", (e) => { if (e.persisted) location.reload(); });

  /* ---------- Cell sizing ---------- */
  function size() {
    const board = $(".board");
    const cs = getComputedStyle(board);
    const inner = board.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 20;
    const mobile = innerWidth <= 720;
    const cw = mobile
      ? Math.min(18, inner / (23 * 1.12))
      : Math.min(24, inner / (42 * 1.12 + 3 * 0.9 + 0.4));
    document.documentElement.style.setProperty("--cw", cw.toFixed(1) + "px");

    const mainW = $("main").clientWidth - 40;
    $("#name").style.setProperty("--cell", Math.min(cw * 1.6, mainW / (14 * 1.18)).toFixed(1) + "px");
  }
  size();
  addEventListener("resize", size);

  /* ---------- 30th Street concourse ---------- */
  // A Philly soft pretzel: standing figure eight, twist across the middle, salted.
  const LOOP = "M20 32 C9 28 6 5 20 5 C34 5 31 28 20 32 C8 36 4 61 20 61 C36 61 32 36 20 32 Z";
  const pretzel = (c) => `<rect width="40" height="66" fill="transparent"/>
    <path d="${LOOP}" fill="none" stroke="${c.edge}" stroke-width="12" stroke-linejoin="round"/>
    <path d="${LOOP}" fill="none" stroke="${c.crust}" stroke-width="8.5" stroke-linejoin="round"/>
    <path d="${LOOP}" fill="none" stroke="${c.shine}" stroke-opacity=".45" stroke-width="2.2" transform="translate(-1.2 -1)"/>
    <path d="M8 27.5 Q20 29 32.5 37" fill="none" stroke="${c.edge}" stroke-width="10.5" stroke-linecap="round"/>
    <path d="M8 27.5 Q20 29 32.5 37" fill="none" stroke="${c.crust}" stroke-width="7" stroke-linecap="round"/>
    <path d="M9 26 Q20 27.4 31 34.5" fill="none" stroke="${c.shine}" stroke-opacity=".4" stroke-width="1.8" stroke-linecap="round"/>
    <g fill="${c.salt}"><rect x="9" y="9" width="2.2" height="2" rx=".5"/><rect x="27" y="7" width="2.2" height="2" rx=".5"/><rect x="31" y="17" width="2" height="2" rx=".5"/>
    <rect x="6.5" y="19" width="2" height="2" rx=".5"/><rect x="15" y="27" width="2.2" height="2" rx=".5"/><rect x="24" y="31" width="2" height="2" rx=".5"/>
    <rect x="5" y="44" width="2.2" height="2" rx=".5"/><rect x="33" y="47" width="2.2" height="2" rx=".5"/><rect x="11" y="57" width="2" height="2" rx=".5"/>
    <rect x="26" y="58" width="2.2" height="2" rx=".5"/><rect x="31.5" y="40" width="2" height="2" rx=".5"/></g>`;
  const MUTED = { edge: "#2a170b", crust: "#7d4c24", shine: "#c99a5e", salt: "#d9cfba" };
  const PZ_X = 1600 / 24 * 19.5, PZ_Y = 30; // where the first pretzel hides
  // The view east through the glass: one skyline, two skies.
  function outside(top, bottom) {
    const h = bottom - top;
    // x, width, roofline, crown
    const towers = [
      [14, 42, 640], [52, 34, 560, "clock"], [92, 46, 690], [140, 40, 600, "step"], [176, 40, 670],
      [300, 60, 660], [356, 44, 570, "spire"], [402, 50, 630], [450, 50, 590, "step"],
      [700, 60, 620], [758, 52, 540, "spire"], [812, 44, 650], [852, 50, 585],
      [1100, 56, 640], [1154, 50, 575, "step"], [1206, 46, 660], [1250, 50, 600],
      [1390, 48, 650], [1436, 44, 560, "spire"], [1478, 36, 680], [1512, 42, 500, "slab"], [1552, 40, 630],
    ];
    let seed = 30;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    let shapes = `<path d="M0 ${bottom} V715 H70 V700 H170 V722 H340 V704 H470 V718 H735 V698 H850 V712 H1130 V702 H1235 V720 H1425 V706 H1530 V716 H1600 V${bottom} z"/>`, lights = "";
    for (const [x, w, y, crown] of towers) {
      const c = x + w / 2;
      shapes += `<rect x="${x}" y="${y}" width="${w}" height="${bottom - y}"/>`;
      if (crown === "spire") shapes += `<path d="M${x} ${y} L${c} ${y - 42} L${x + w} ${y} z M${c - 1.5} ${y - 38} h3 v-44 h-3 z"/>`;
      if (crown === "step") shapes += `<rect x="${x + 7}" y="${y - 16}" width="${w - 14}" height="17"/><rect x="${x + 14}" y="${y - 28}" width="${w - 28}" height="13"/>`;
      if (crown === "slab") shapes += `<rect x="${x + 9}" y="${y - 34}" width="${w - 18}" height="35"/>`;
      if (crown === "clock") shapes += `<path d="M${x + 4} ${y} v-22 h${w - 8} v22 z M${x + 7} ${y - 22} Q${c} ${y - 62} ${x + w - 7} ${y - 22} z M${c - 2} ${y - 48} h4 v-20 h-4 z"/>`;
      for (let yy = y + 8; yy < bottom - 6; yy += 11) {
        for (let xx = x + 5; xx < x + w - 6; xx += 8) {
          if (rnd() < 0.4) lights += `<rect x="${xx}" y="${yy}" width="4" height="5.5" fill="${rnd() < 0.2 ? "#cfe0ff" : "#ffd27d"}" fill-opacity="${(0.45 + rnd() * 0.5).toFixed(2)}"/>`;
        }
      }
      if (crown === "clock") lights += `<circle cx="${c}" cy="${y - 10}" r="6" fill="#fff3c4"/>`;
    }
    let stars = "";
    for (let i = 0; i < 130; i++) stars += `<circle cx="${(rnd() * 1600).toFixed(0)}" cy="${(top + rnd() * 380).toFixed(0)}" r="${(0.7 + rnd() * 1.1).toFixed(1)}" fill="#fff" fill-opacity="${(0.35 + rnd() * 0.6).toFixed(2)}"/>`;
    const cloud = (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k})"><ellipse cx="0" cy="0" rx="58" ry="17"/><ellipse cx="-20" cy="-13" rx="25" ry="18"/><ellipse cx="14" cy="-18" rx="30" ry="24"/><ellipse cx="40" cy="-7" rx="22" ry="14"/></g>`;
    return `<g class="t sky day">
        <rect x="0" y="${top}" width="1600" height="${h}" fill="url(#daysky)"/>
        <g class="clouds" fill="#fff" fill-opacity=".93">${cloud(60, 262, 1)}${cloud(175, 470, .8)}${cloud(400, 210, 1)}${cloud(790, 240, 1.1)}${cloud(1190, 200, .9)}${cloud(1440, 440, .95)}${cloud(1560, 215, 1)}</g>
        <g fill="#5f8fb8">${shapes}</g>
      </g>
      <g class="t sky night">
        <rect x="0" y="${top}" width="1600" height="${h}" fill="url(#nightsky)"/>${stars}
        <circle cx="1548" cy="205" r="19" fill="#f6efd8"/><circle cx="1540" cy="200" r="17" fill="#070d22"/>
        <g fill="#060a18">${shapes}</g>${lights}
      </g>`;
  }

  function concourse() {
    const G = "#b8975a";
    const CEIL = 108;        // a shallow ceiling, so the windows get the room
    // Tall windows, run nearly floor to ceiling. The outer pair sits clear of the board.
    const WIN = [20, 310, 710, 1110, 1400], WT = CEIL + 22, WB = 884, WW = 180;
    let s = `<defs>
      <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
        <stop class="t" offset="0" style="stop-color:var(--wall-0)"/><stop class="t" offset=".55" style="stop-color:var(--wall-1)"/><stop class="t" offset="1" style="stop-color:var(--wall-2)"/>
      </linearGradient>
      <linearGradient id="glass" x1="0" y1="0" x2="0" y2="1">
        <stop class="t" offset="0" style="stop-color:var(--glass-0)"/><stop class="t" offset="1" style="stop-color:var(--glass-1)"/>
      </linearGradient>
      <linearGradient id="shaft" x1="0" y1="0" x2=".6" y2="1">
        <stop class="t" offset="0" style="stop-color:var(--shaft)"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>
      </linearGradient>
      <linearGradient id="reflect" x1="0" y1="0" x2="0" y2="1">
        <stop class="t" offset="0" style="stop-color:var(--reflect)"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>
      </linearGradient>
      <linearGradient id="daysky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#1f7fe0"/><stop offset=".5" stop-color="#5db4f5"/><stop offset="1" stop-color="#c9ebff"/>
      </linearGradient>
      <linearGradient id="nightsky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#050a1c"/><stop offset=".6" stop-color="#0d1a3a"/><stop offset="1" stop-color="#2b2c4c"/>
      </linearGradient>
      <linearGradient id="cove" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#ffc56b" stop-opacity=".6"/><stop offset="1" stop-color="#ffc56b" stop-opacity="0"/>
      </linearGradient>
      <linearGradient id="uplight" x1="0" y1="1" x2="0" y2="0">
        <stop offset="0" stop-color="#ffc56b" stop-opacity=".62"/><stop offset="1" stop-color="#ffc56b" stop-opacity="0"/>
      </linearGradient>
      <radialGradient id="glow"><stop offset="0" stop-color="#ffcf80" stop-opacity=".75"/><stop offset=".4" stop-color="#ffbf62" stop-opacity=".28"/><stop offset="1" stop-color="#ffb650" stop-opacity="0"/></radialGradient>
      <clipPath id="panes">${WIN.map((x) => `<rect x="${x}" y="${WT}" width="${WW}" height="${WB - WT}"/>`).join("")}</clipPath>
      <symbol id="pz" viewBox="0 0 40 66">${pretzel(MUTED)}</symbol>
    </defs>
    <rect width="1600" height="1000" fill="url(#bg)"/>`;

    // Coffered ceiling
    [[0, 60, 24], [60, 48, 30]].forEach(([y, h, n], r) => {
      const w = 1600 / n;
      for (let i = 0; i < n; i++) {
        const x = i * w, cx = x + w / 2, cy = y + h / 2;
        s += `<rect x="${x + 3}" y="${y + 3}" width="${w - 6}" height="${h - 6}" class="t" style="fill:var(--coffer)" stroke="${G}" stroke-opacity=".28"/>`;
        s += `<rect x="${x + 9}" y="${y + 9}" width="${w - 18}" height="${h - 18}" fill="none" stroke="${G}" stroke-opacity=".15"/>`;
        if (r === 0 && i === 19) {
          // One rosette is not a rosette.
          const k = (h - 12) / 66;
          s += `<g class="pretzel" opacity=".72" transform="translate(${(cx - 20 * k).toFixed(1)} ${(cy - 33 * k).toFixed(1)}) scale(${k.toFixed(3)})">
${pretzel(MUTED)}</g>`;
        } else {
          // Every rosette has a pretzel waiting behind it. Ripple outward from the first one.
          const d = (Math.hypot(cx - PZ_X, cy - PZ_Y) / 1600 * 1.4).toFixed(2);
          const k = (h - 14) / 66;
          s += `<circle class="rosette" style="transition-delay:${d}s" cx="${cx}" cy="${cy}" r="${h * 0.12}" fill="${G}" fill-opacity=".2"/>`;
          s += `<g transform="translate(${(cx - 20 * k).toFixed(1)} ${(cy - 33 * k).toFixed(1)}) scale(${k.toFixed(3)})"><use class="mini" href="#pz" width="40" height="66" style="transition-delay:${d}s"/></g>`;
        }
      }
    });
    s += `<rect x="0" y="${CEIL}" width="1600" height="10" class="t" style="fill:var(--trim)"/><line x1="0" y1="${CEIL + 10}" x2="1600" y2="${CEIL + 10}" stroke="${G}" stroke-opacity=".4"/>`;

    // What's outside: Center City by day and by night
    s += `<g clip-path="url(#panes)">${outside(WT, WB)}</g>`;

    // The windows, and the light that falls through them
    for (const x of WIN) {
      s += `<polygon class="shaft" points="${x},${WT + 40} ${x + WW},${WT} ${x + 760},1000 ${x + 200},1000" fill="url(#shaft)"/>`;
    }
    for (const x of WIN) {
      s += `<rect x="${x}" y="${WT}" width="${WW}" height="${WB - WT}" fill="url(#glass)" stroke="${G}" stroke-opacity=".35" stroke-width="3"/>`;
      for (let i = 1; i < 4; i++) s += `<line class="t mullion" x1="${x + i * 45}" y1="${WT}" x2="${x + i * 45}" y2="${WB}" stroke-width="5"/>`;
      for (let yy = WT + 58; yy < WB; yy += 58) s += `<line class="t mullion" x1="${x}" y1="${yy}" x2="${x + WW}" y2="${yy}" stroke-width="4"/>`;
    }

    // Floor, with the windows and lamps reflected in it
    s += `<rect class="t" x="0" y="894" width="1600" height="106" style="fill:var(--floor)"/>`;
    for (let x = -1600; x <= 3200; x += 200) s += `<line x1="800" y1="894" x2="${x}" y2="1000" stroke="${G}" stroke-opacity=".06"/>`;
    for (const x of WIN) s += `<polygon points="${x},894 ${x + WW},894 ${x + WW + (x + WW - 800) * .12},1000 ${x + (x - 800) * .12},1000" fill="url(#reflect)"/>`;

    // Columns between the windows, lit from below after dark
    for (const cx of [255, 600, 1000, 1345]) {
      const x = cx - 38;
      s += `<rect class="t" x="${x - 8}" y="${CEIL + 10}" width="92" height="24" style="fill:var(--capital)" stroke="${G}" stroke-opacity=".25"/>`;
      s += `<rect class="t" x="${x}" y="${CEIL + 34}" width="76" height="${894 - CEIL - 34}" style="fill:var(--column)" stroke="${G}" stroke-opacity=".14"/>`;
      s += `<rect class="t lit" x="${x}" y="${CEIL + 34}" width="76" height="${894 - CEIL - 34}" fill="url(#uplight)"/>`;
      for (let k = 1; k < 6; k++) s += `<line x1="${x + k * 12.6}" y1="${CEIL + 40}" x2="${x + k * 12.6}" y2="886" stroke="#000" stroke-opacity=".3" stroke-width="2"/>`;
    }

    // Lights hidden along the cornice
    s += `<rect class="t lit" x="0" y="${CEIL + 10}" width="1600" height="90" fill="url(#cove)"/>`;
    s += `<rect class="t lit" x="0" y="0" width="1600" height="${CEIL}" fill="#ffb45a" fill-opacity=".1"/>`;

    // Hanging lamps: off by day, low in the evening, full at night
    for (const [cx, cy, k] of [[110, 300, 1.35], [510, CEIL + 70, 1], [1090, CEIL + 70, 1], [1490, 300, 1.35]]) {
      s += `<circle class="t lamp" cx="${cx}" cy="${cy + 30}" r="${230 * k}" fill="url(#glow)"/>`;
      s += `<line x1="${cx}" y1="${CEIL + 10}" x2="${cx}" y2="${cy}" stroke="${G}" stroke-opacity=".7" stroke-width="2.5"/>`;
      s += `<g transform="translate(${cx} ${cy}) scale(${k})">
        <path class="t shade" d="M-36 0 h72 l-12 34 h-48 z M-22 34 h44 l-8 22 h-28 z" stroke="${G}" stroke-opacity=".8"/>
        <path d="M-18 0 l6 34 M0 0 v56 M18 0 l-6 34" stroke="#2a1a0c" stroke-opacity=".55" stroke-width="1.6"/>
        ${[-2, -1, 0, 1, 2].map((i) => `<circle class="t bulb" cx="${i * 14}" cy="6" r="2.6" fill="#fff0c8"/>`).join("")}</g>`;
    }

    $("#concourse").innerHTML = s;

    let pretzeled = false;
    // Any pretzel tile puts the ceiling back once it has turned.
    $("#concourse").addEventListener("click", (e) => {
      if (pretzeled && e.target.closest(".mini")) { pretzeled = false; $("#concourse").classList.remove("pretzeled"); }
    });
    $("#concourse .pretzel").addEventListener("click", () => {
      pretzeled = !pretzeled;
      $("#concourse").classList.toggle("pretzeled", pretzeled);
      if (!pretzeled) return;
      track("pretzel");
      salt();
    });
  }
  /* ---------- Salt from the ceiling ---------- */
  function salt() {
    if (reduceMotion || document.getElementById("salt")) return;
    const cv = document.createElement("canvas");
    cv.id = "salt";
    document.body.appendChild(cv);
    const ctx = cv.getContext("2d");
    const dpr = devicePixelRatio || 1;
    let W, H;
    const fit = () => {
      W = innerWidth; H = innerHeight;
      cv.width = W * dpr; cv.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    fit();
    addEventListener("resize", fit);
    const grains = [];
    const POUR = 3200;                       // ms of pouring
    const rate = 260 * Math.max(.5, W / 1000); // grains per second
    const t0 = performance.now();
    let last = t0, owed = 0;
    function frame(now) {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const t = now - t0;
      if (t < POUR) {
        owed += rate * dt * (1 - t / POUR * 0.6);
        for (; owed >= 1; owed--) {
          grains.push({
            x: Math.random() * W, y: -6 - Math.random() * 30,
            vx: (Math.random() - 0.5) * 24, vy: 30 + Math.random() * 90,
            s: 1.6 + Math.random() * 2.6, r: Math.random() * 3, vr: (Math.random() - 0.5) * 8,
            a: 0.65 + Math.random() * 0.35,
          });
        }
      }
      ctx.clearRect(0, 0, W, H);
      for (let i = grains.length - 1; i >= 0; i--) {
        const g = grains[i];
        g.vy = Math.min(g.vy + 260 * dt, 460);
        g.x += g.vx * dt; g.y += g.vy * dt; g.r += g.vr * dt;
        if (g.y > H + 10) { grains.splice(i, 1); continue; }
        ctx.save();
        ctx.translate(g.x, g.y); ctx.rotate(g.r);
        ctx.fillStyle = `rgba(251,246,234,${g.a})`;
        ctx.fillRect(-g.s / 2, -g.s / 2, g.s, g.s * 0.8);
        ctx.restore();
      }
      if (t < POUR || grains.length) requestAnimationFrame(frame);
      else { removeEventListener("resize", fit); cv.remove(); }
    }
    requestAnimationFrame(frame);
  }

  concourse();

  document.querySelectorAll(".obsessions a").forEach((a) =>
    a.addEventListener("click", () => track("obsession-" + a.closest("li").querySelector(".cat").textContent.toLowerCase().replace(/\s+/g, "-"))));

  $("#year").textContent = today.y;
})();
