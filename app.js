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
  const MUTED = { edge: "#3b1d10", crust: "#a9743a", shine: "#ecd09a", salt: "#f3e8cf" };
  // A real photo of the concourse, looking west (credit in the footer), graded three ways: img/station-*.jpg.
  // Red centres of its ceiling tiles, in photo pixels: x, y, width, height.
  const TILES = [[940,4,23,9],[1025,5,24,11],[1110,6,25,13],[1357,14,25,13],[438,42,24,14],[614,48,14,12],[690,49,24,14],[772,52,23,15],[854,54,21,14],[934,56,22,14],[1015,59,23,14],[1094,61,22,14],[1327,67,24,12],[461,93,24,13],[539,96,18,12],[620,98,24,12],[699,100,23,12],[776,102,21,12],[853,104,21,12],[930,105,21,12],[1006,107,21,12],[1081,109,22,12],[1155,111,23,12],[1301,115,20,12],[482,140,21,9],[632,143,22,10],[707,145,21,10],[780,147,20,10],[853,148,19,10],[925,151,19,9],[997,152,20,10],[1068,154,20,10],[1139,155,21,10],[1209,157,20,9],[1278,158,18,9],[501,181,21,9],[573,183,18,8],[644,184,20,9],[714,186,18,8],[784,188,18,8],[853,189,18,9],[921,191,18,8],[989,192,19,8],[1057,193,20,8],[1125,195,18,8],[1191,196,18,7],[1257,197,17,7],[720,223,18,7],[786,224,18,7],[853,226,16,7],[918,227,17,7],[1111,230,17,7],[1175,231,17,7]];
  // The first pretzel hides in the third row: the rightmost tile this screen can actually show.
  const SECRET = (() => {
    const half = innerWidth / 2 / Math.max(innerWidth / 1600, innerHeight / 1000) / .9;
    let best = -1;
    TILES.forEach(([x, y], i) => {
      if (y > 90 && y < 130 && x > 700 && x + 30 < 960 + half && (best < 0 || x > TILES[best][0])) best = i;
    });
    return best < 0 ? TILES.findIndex(([x, y]) => x === 1301 && y === 115) : best;
  })();
  const SCENES = ["day", "evening", "night"];

  // Load a scene's photo only when it is needed, then fade it in over the last one.
  function showPhoto() {
    const scene = document.documentElement.dataset.scene;
    const el = $(`#concourse .photo.${scene}`);
    if (!el || el.classList.contains("on")) return;
    const src = `img/station-${scene}.jpg`, img = new Image();
    img.onload = () => {
      if (document.documentElement.dataset.scene !== scene) return;
      el.setAttribute("href", src);
      document.querySelectorAll("#concourse .photo").forEach((p) => p.classList.toggle("on", p === el));
      setTimeout(() => $("#concourse").classList.add("settled"), 1000);
    };
    img.src = src;
  }

  function concourse() {
    const [sx, sy] = TILES[SECRET];
    // Lay a pretzel on its side inside a tile, leaning with the ceiling toward its vanishing point.
    const lay = ([x, y, w, h], k) => {
      const lean = (843 - x) / (950 - y), sx = w * k / 66, sy = h * k / 40;
      return `matrix(${sx.toFixed(3)} 0 ${(lean * sy).toFixed(3)} ${sy.toFixed(3)} ${x} ${y})`;
    };
    const PZ = `href="#pz" x="-33" y="-20" width="66" height="40"`;
    // The photo is 1920 x 1440; it sits slightly enlarged so the board covers the far wall.
    let s = `<defs><symbol id="pz" viewBox="0 0 66 40"><g transform="matrix(0 1 -1 0 66 0)">${pretzel(MUTED)}</g></symbol></defs>
      <g transform="translate(-64 0) scale(.9)">
      ${SCENES.map((n) => `<image class="photo ${n}" width="1920" height="1440"/>`).join("")}`;
    TILES.forEach((t, i) => {
      if (i === SECRET) return;
      // Every tile has a pretzel waiting behind it. Ripple outward from the first one.
      const d = (Math.hypot(t[0] - sx, t[1] - sy) / 1920 * 1.6).toFixed(2);
      s += `<g transform="${lay(t, 1.75)}"><use class="mini" ${PZ} style="transition-delay:${d}s"/></g>`;
    });
    // One tile is not a tile.
    s += `<g class="pretzel"><rect x="${sx - 26}" y="${sy - 20}" width="52" height="40" fill="transparent"/><g transform="${lay(TILES[SECRET], 1.75)}"><use ${PZ}/></g></g></g>`;

    $("#concourse").innerHTML = s;
    showPhoto();
    new MutationObserver(showPhoto).observe(document.documentElement, { attributes: true, attributeFilter: ["data-scene"] });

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
