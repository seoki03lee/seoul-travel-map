// v9: 도로망 거리(실험) + 하루 시뮬레이션.
// 도로망 = 앱 안의 지도 배경 자료(data/seoul_base.js, OpenStreetMap 간략화본)로 만든 길 그물. 인터넷 길찾기를 쓰지 않음.
//  - 간략화하면서 끊긴 길이 많아서, 막다른 끝점은 40m 안의 가장 가까운 점과 이어 줌 (이은 구간도 거리에 셈)
//  - 길 종류 m(큰 차도·도시고속도로로 보이는 길)은 걷기 어려워 1.6배 멀게 쳐서 되도록 피함 (거리 합계는 실제 길이로 셈)
//  - 결과는 '추정'이며, 골목·횡단보도·지하도·건물 통로가 빠져 있어 실제 걷는 길과 다를 수 있음
"use strict";
const ROAD = (() => {
  const MY = 1.1132, MX = 1.1132 * Math.cos((37.55 * Math.PI) / 180); // 1e-5도 → m
  let G = null;
  const cache = new Map();

  function build() {
    if (G) return G;
    const B = window.BASEMAP; if (!B || !B.road) return null;
    const id = new Map(), xs = [], ys = [], nb = [], wt = [], real = [];
    const node = (x, y) => { const k = x * 1e8 + y; let i = id.get(k); if (i === undefined) { i = xs.length; id.set(k, i); xs.push(x); ys.push(y); nb.push([]); wt.push([]); real.push([]); } return i; };
    const link = (a, b, f) => { const m = Math.hypot((xs[a] - xs[b]) * MX, (ys[a] - ys[b]) * MY); nb[a].push(b); nb[b].push(a); wt[a].push(m * f); wt[b].push(m * f); real[a].push(m); real[b].push(m); };
    for (const c of ["r", "t", "p", "m"]) for (const a of B.road[c] || []) {
      let x = 0, y = 0, prev = -1;
      for (let i = 0; i < a.length; i += 2) { x += a[i]; y += a[i + 1]; const n = node(x, y); if (prev >= 0 && prev !== n) link(prev, n, c === "m" ? 1.6 : 1); prev = n; }
    }
    // 격자 (가까운 점 찾기용, 한 칸 약 50m)
    const CELL = 50, gk = (x, y) => Math.floor((x * MX) / CELL) * 100000 + Math.floor((y * MY) / CELL), grid = new Map();
    for (let i = 0; i < xs.length; i++) { const k = gk(xs[i], ys[i]); let L = grid.get(k); if (!L) grid.set(k, (L = [])); L.push(i); }
    const near = (x, y, R, ok) => {
      const cx = Math.floor((x * MX) / CELL), cy = Math.floor((y * MY) / CELL), r = Math.ceil(R / CELL);
      let best = -1, bd = R;
      for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) {
        const L = grid.get((cx + a) * 100000 + cy + b); if (!L) continue;
        for (const j of L) { if (!ok(j)) continue; const d = Math.hypot((xs[j] - x) * MX, (ys[j] - y) * MY); if (d < bd) { bd = d; best = j; } }
      }
      return best;
    };
    // 막다른 끝점 잇기 (40m)
    const n0 = xs.length;
    for (let i = 0; i < n0; i++) {
      if (nb[i].length !== 1) continue;
      const j = near(xs[i], ys[i], 40, (j) => j !== i && !nb[i].includes(j));
      if (j >= 0) link(i, j, 1.2);
    }
    // 가장 큰 덩어리만 씀 (떨어진 조각에 붙으면 길이 안 나옴)
    const comp = new Int32Array(xs.length).fill(-1); let bestC = 0, bestN = 0;
    for (let s = 0, c = 0; s < xs.length; s++) {
      if (comp[s] >= 0) continue;
      const st = [s]; comp[s] = c; let n = 0;
      while (st.length) { const u = st.pop(); n++; for (const v of nb[u]) if (comp[v] < 0) { comp[v] = c; st.push(v); } }
      if (n > bestN) { bestN = n; bestC = c; } c++;
    }
    G = { xs, ys, nb, wt, real, near, main: (j) => comp[j] === bestC, nodes: xs.length, share: bestN / xs.length };
    return G;
  }

  // 최소 힙 (A* 용)
  function heap() {
    const k = [], v = [];
    return {
      get size() { return k.length; },
      push(key, val) { k.push(key); v.push(val); let i = k.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (k[p] <= k[i]) break; [k[p], k[i]] = [k[i], k[p]]; [v[p], v[i]] = [v[i], v[p]]; i = p; } },
      pop() {
        const top = v[0], lk = k.pop(), lv = v.pop();
        if (k.length) { k[0] = lk; v[0] = lv; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < k.length && k[l] < k[m]) m = l; if (r < k.length && k[r] < k[m]) m = r; if (m === i) break; [k[m], k[i]] = [k[i], k[m]]; [v[m], v[i]] = [v[i], v[m]]; i = m; } }
        return top;
      },
    };
  }

  // 두 장소 사이 도로망 경로: { km, coords:[[lon,lat],...], snap:[m,m] } 또는 null
  function route(a, b) {
    const key = `${a.lon},${a.lat}|${b.lon},${b.lat}`;
    if (cache.has(key)) return cache.get(key);
    const g = build(); if (!g) return null;
    const ax = a.lon * 1e5, ay = a.lat * 1e5, bx = b.lon * 1e5, by = b.lat * 1e5;
    const s = g.near(ax, ay, 400, g.main), t = g.near(bx, by, 400, g.main);
    let out = null;
    if (s >= 0 && t >= 0) {
      const { xs, ys, nb, wt, real } = g, N = xs.length;
      const dist = new Float64Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1), done = new Uint8Array(N);
      const h = (i) => Math.hypot((xs[i] - xs[t]) * MX, (ys[i] - ys[t]) * MY);
      const H = heap(); dist[s] = 0; H.push(h(s), s);
      while (H.size) {
        const u = H.pop(); if (done[u]) continue; done[u] = 1;
        if (u === t) break;
        for (let e = 0; e < nb[u].length; e++) {
          const v = nb[u][e], d = dist[u] + wt[u][e];
          if (d < dist[v]) { dist[v] = d; prev[v] = u; H.push(d + h(v), v); }
        }
      }
      if (done[t]) {
        const path = []; let m = 0;
        for (let u = t; u >= 0; u = prev[u]) { path.push(u); const p = prev[u]; if (p >= 0) m += real[u][nb[u].indexOf(p)]; }
        path.reverse();
        const sa = Math.hypot((xs[s] - ax) * MX, (ys[s] - ay) * MY), sb = Math.hypot((xs[t] - bx) * MX, (ys[t] - by) * MY);
        // 장소 ↔ 가장 가까운 길까지 거리도 더함
        out = { km: (m + sa + sb) / 1000, coords: [[a.lon, a.lat], ...path.map((i) => [xs[i] / 1e5, ys[i] / 1e5]), [b.lon, b.lat]] };
      }
    }
    cache.set(key, out);
    return out;
  }
  return { on: false, inCompute: false, build, route, get ready() { return !!G; }, get info() { return G; } };
})();

(() => {
  const $ = (s) => document.querySelector(s);
  const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const pair = (items) => items.slice(1).map((s, i) => [items[i], s]);

  // --- 계산: TRIP.compute 안에서만 dist를 도로망 거리로 바꿔 씀 (정렬·초안의 반경 계산은 직선 그대로) ---
  const lineDist = dist;
  dist = function (a, b) { // eslint-disable-line no-global-assign
    if (ROAD.on && ROAD.inCompute) { const r = ROAD.route(a, b); if (r) return r.km; ROAD.miss = (ROAD.miss || 0) + 1; }
    return lineDist(a, b);
  };
  const origCompute = TRIP.compute.bind(TRIP);
  TRIP.compute = function () {
    ROAD.inCompute = true; ROAD.miss = 0;
    try {
      const R = origCompute();
      R.forEach((r, i) => { if (i) { r.line = lineDist(this.items[i - 1], r.s); r.via = ROAD.on && ROAD.route(this.items[i - 1], r.s) ? "road" : "line"; } });
      return R;
    } finally { ROAD.inCompute = false; }
  };

  // --- 지도 위 경로선: 도로망이면 길을 따라 ---
  const origSet = MAP.setRoute.bind(MAP);
  MAP.setRoute = function (items) {
    origSet(items);
    if (!this.ready || !ROAD.on || items.length < 2) return;
    const f = pair(items).map(([a, b]) => { const r = ROAD.route(a, b); return { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: r ? r.coords : [[a.lon, a.lat], [b.lon, b.lat]] } }; });
    this.map.getSource("route").setData({ type: "FeatureCollection", features: f });
  };

  // --- 경로 그림(화면·PDF)과 같은 좌표 변환 (v7_trip.js svg()와 같은 식) ---
  function proj(items) {
    const W = 520, H = 360, pad = 30, RAD_ = Math.PI / 180;
    let b = items.reduce((a, s) => [Math.min(a[0], s.lon), Math.min(a[1], s.lat), Math.max(a[2], s.lon), Math.max(a[3], s.lat)], [180, 90, -180, -90]);
    const m = Math.max(b[2] - b[0], b[3] - b[1], 0.004) * 0.15; b = [b[0] - m, b[1] - m, b[2] + m, b[3] + m];
    const k = Math.cos(((b[1] + b[3]) / 2) * RAD_), s = Math.min((W - 2 * pad) / ((b[2] - b[0]) * k), (H - 2 * pad) / (b[3] - b[1]));
    const ox = (W - (b[2] - b[0]) * k * s) / 2, oy = (H - (b[3] - b[1]) * s) / 2;
    return ([lon, lat]) => [ox + (lon - b[0]) * k * s, H - oy - (lat - b[1]) * s];
  }
  // 구간별 그림 좌표 목록 (도로망이면 길 따라, 아니면 직선)
  function segPts(items) {
    const P = proj(items);
    return pair(items).map(([a, b]) => { const r = ROAD.on ? ROAD.route(a, b) : null; return (r ? r.coords : [[a.lon, a.lat], [b.lon, b.lat]]).map(P); });
  }
  const origSvg = TRIP.svg.bind(TRIP);
  TRIP.svg = function () {
    let s = origSvg();
    if (!s || !ROAD.on || this.items.length < 2) return s;
    const pts = segPts(this.items).map((seg, i) => (i ? seg.slice(1) : seg)).flat();
    s = s.replace(/<polyline points="[^"]*"/, `<polyline points="${pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ")}"`);
    return s.replace("점선 = 방문 순서(직선)", "점선 = 방문 순서(도로망 추정)");
  };

  // --- 계획표 그린 뒤: 도로망 켜기 칸, 글 바꾸기, 시뮬레이션 버튼 ---
  const origRender = TRIP.render.bind(TRIP);
  TRIP.render = function () {
    origRender();
    const box = $("#trip"); if (!box) return;
    const set = box.querySelector(".tripset");
    if (set) set.insertAdjacentHTML("beforeend", `<label class="fx-roadsw" title="앱 안의 OpenStreetMap 간략화 도로로 계산한 추정 거리"><input type="checkbox" id="t-road" ${ROAD.on ? "checked" : ""}> 🛣️ 도로망 거리 <span class="dim">(실험)</span></label>`);
    if (ROAD.on && this.items.length > 1) {
      const R = this.compute(), last = R[R.length - 1], line = R.reduce((a, r) => a + (r.line || 0), 0), miss = R.filter((r) => r.via === "line").length;
      const h4 = box.querySelector("h4"); if (h4) h4.textContent = h4.textContent.replace("총 직선거리", "총 도로망 거리(추정)");
      const rows = box.querySelectorAll(".triptab tbody tr:not(.whyrow)");
      R.forEach((r, i) => { const td = rows[i] && rows[i].children[3]; if (td && i) td.innerHTML += `<br><span class="dim">${r.via === "road" ? `직선 ${fmtN(r.line, 1)}` : "길 못 찾아 직선"}</span>`; });
      const src = box.querySelector("p.src");
      if (src) src.innerHTML = src.innerHTML
        .replace(/거리는 두 좌표 사이 <b>직선거리<\/b>이며 실제 길이나 이동 시간이 아닙니다\./,
          `거리는 앱 안의 <b>OpenStreetMap 간략화 도로</b>로 찾은 최단 경로의 <b>추정값</b>입니다 (직선 합계 ${fmtN(line, 1)}km의 약 ${fmtN(last.total / Math.max(line, 1e-9), 2)}배${miss ? `, 길을 못 찾은 ${miss}구간은 직선` : ""}). 골목·횡단보도·지하도가 빠져 있어 실제 길과 다를 수 있고, 신호 대기·오르막은 셈하지 않습니다.`)
        .replace("직선거리 ÷ 이동 속도", "거리 ÷ 이동 속도");
    }
    const rt = $("#trip-route");
    if (ROAD.on && rt) { const cap = rt.querySelector("p.src"); if (cap) cap.textContent = "점선은 방문 순서대로 앱 안의 간략화 도로를 따라 찾은 추정 경로입니다 (실제 길과 다를 수 있음)."; }
    if (rt && this.items.length > 1 && !rt.querySelector(".fx-simbar"))
      rt.insertAdjacentHTML("beforeend", `<div class="fx-simbar"><button type="button" class="go" data-sim>▶ 하루 시뮬레이션</button> <span class="dim">계획대로 걸어가며 도착 시각의 붐빔을 보여 줘요</span><div class="fx-simlog"></div></div>`);
  };
  document.addEventListener("change", (e) => {
    if (e.target.id !== "t-road") return;
    const on = e.target.checked;
    if (on && !ROAD.ready) {
      e.target.disabled = true;
      e.target.parentElement.insertAdjacentHTML("beforeend", ` <span class="dim fx-wait">길 그물 만드는 중…</span>`);
      setTimeout(() => { ROAD.build(); ROAD.on = true; TRIP.render(); window.FX && FX.unlock("road"); }, 30);
    } else { ROAD.on = on; TRIP.render(); if (on && window.FX) FX.unlock("road"); }
  });
  // ④ 예시 문장: 도로망을 켰으면 '직선거리 합계' 대신
  document.addEventListener("click", (e) => {
    if (!e.target.closest("#r-example") || !ROAD.on) return;
    setTimeout(() => { const u = $("#r-use"); if (u) u.value = u.value.replace("직선거리 합계", "도로망 거리(추정, 앱 안의 간략화 도로 기준) 합계"); }, 0);
  });
  document.addEventListener("DOMContentLoaded", () => {
    const ul = $("#limits ul");
    if (ul) ul.insertAdjacentHTML("beforeend", `<li>③의 <b>도로망 거리(실험)</b>는 앱 안의 OpenStreetMap 간략화 도로로 찾은 추정값입니다. 끊긴 길을 40m 안에서 이어 붙였고, 골목·횡단보도·지하도가 빠져 있어 실제 걷는 거리와 다를 수 있습니다.</li>`);
  });

  // ===================================================================
  // 하루 시뮬레이션: 경로 그림 위로 🚶이 걸어가고, 시계가 돌고, 도착하면 붐빔 표정
  // ===================================================================
  let simT = 0;
  function mood(r) {
    if (r.dens === null) return ["❔", "자료 없음"];
    if (r.crowd) return ["😵", "붐빔"];
    const P = DATA.pop, d = r.d, day = [];
    for (let x = 9; x <= 21; x++) { const j = (d.i * 24 + x) * 2 + UI.wk; if (P.cnt[j]) day.push(P.sum[j] / P.cnt[j] / d.area); }
    day.sort((a, b) => a - b);
    return r.dens <= day[Math.floor(day.length / 2)] ? ["😌", "여유"] : ["😐", "보통"];
  }
  function simulate(btn) {
    const items = TRIP.items; if (items.length < 2) return;
    const svg = $("#trip-route svg.routesvg"), log = $("#trip-route .fx-simlog"); if (!svg) return;
    cancelAnimationFrame(simT);
    svg.querySelectorAll(".fx-sim").forEach((x) => x.remove());
    const R = TRIP.compute(), segs = segPts(items), NS = "http://www.w3.org/2000/svg";
    const mk = (tag, attrs, txt) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (txt) e.textContent = txt; e.classList.add("fx-sim"); svg.appendChild(e); return e; };
    const clockBg = mk("rect", { x: 8, y: 8, width: 150, height: 30, rx: 10, fill: "#24364a", opacity: 0.9 });
    const clock = mk("text", { x: 18, y: 28, fill: "#fff", "font-size": 14, "font-weight": 800 });
    const man = mk("text", { "font-size": 24, "text-anchor": "middle" }, "🚶");
    const hhmm = (m) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(Math.round(m) % 60).padStart(2, "0")}`;
    // 시간표: 머무르기(0.9초) → 걷기(구간 길이에 비례, 1~2.6초)
    const steps = [];
    R.forEach((r, i) => {
      steps.push({ kind: "stay", i, dur: 900, t0: r.at, t1: r.at + TRIP.stay });
      if (i < R.length - 1) {
        const seg = segs[i], len = []; let L = 0;
        for (let k = 1; k < seg.length; k++) { L += Math.hypot(seg[k][0] - seg[k - 1][0], seg[k][1] - seg[k - 1][1]); len.push(L); }
        steps.push({ kind: "walk", seg, len, L, dur: Math.min(2600, 1000 + L * 6), t0: r.at + TRIP.stay, t1: R[i + 1].at });
      }
    });
    const tally = { "😌": 0, "😐": 0, "😵": 0, "❔": 0 };
    if (log) log.innerHTML = "";
    btn.disabled = true;
    let si = -1, start = 0;
    const place = (x, y) => { man.setAttribute("x", x); man.setAttribute("y", y - 6); };
    const arrive = (i) => {
      const r = R[i], [ico, txt] = mood(r), c = segs.length ? (i < segs.length ? segs[i][0] : segs[i - 1][segs[i - 1].length - 1]) : [0, 0];
      tally[ico]++;
      const bub = mk("text", { x: c[0] + 14, y: c[1] - 12, "font-size": 20, class: "fx-bubble" }, ico); bub.classList.add("fx-sim");
      if (log) log.insertAdjacentHTML("beforeend", `<div class="fx-logrow"><b>${hhmm(r.at)}</b> ${i + 1}. ${escH(r.s.n)} 도착 — ${ico} ${txt}${r.dens !== null ? ` <span class="dim">(${fmtN(r.dens)}명/km²)</span>` : ""}</div>`);
      // v11: 도착 알림 + 간단한 게임 (게임 창이 열려 있는 동안 시뮬레이션은 멈춤)
      window.FXGAME && FXGAME.arrive(r.s, i, { at: r.at, di: r.d.i, via: "sim" });
    };
    let lastNow = 0;
    const tick = (now) => {
      if (window.FXGAME && FXGAME.busy) { start += now - (lastNow || now); lastNow = now; simT = requestAnimationFrame(tick); return; }
      lastNow = now;
      if (si < 0 || now - start >= steps[si].dur) {
        si++; start = now;
        if (si >= steps.length) {
          clock.textContent = `🏁 ${hhmm(R[R.length - 1].at + TRIP.stay)} 하루 끝!`;
          if (log) log.insertAdjacentHTML("beforeend", `<div class="fx-logrow fx-sum">하루 요약: 😌 여유 ${tally["😌"]} · 😐 보통 ${tally["😐"]} · 😵 붐빔 ${tally["😵"]}${tally["❔"] ? ` · ❔ ${tally["❔"]}` : ""}` +
            (tally["😵"] ? ` — 붐빌 때 도착하는 곳이 있어요. 순서나 출발 시각을 바꿔 다시 돌려 봐요!` : ` — 붐비는 시간을 잘 피했어요!`) + `</div>`);
          btn.disabled = false; btn.textContent = "↻ 다시 보기";
          window.FX && FX.unlock("sim"); window.FXEV && FXEV.emit("sim");
          return;
        }
        if (steps[si].kind === "stay") arrive(steps[si].i);
      }
      const st = steps[si], k = calm() ? 1 : Math.min(1, (now - start) / st.dur);
      clock.textContent = `🕒 ${hhmm(st.t0 + (st.t1 - st.t0) * k)} ${st.kind === "walk" ? "이동 중" : `${st.i + 1}번에서`}`;
      if (st.kind === "walk") {
        const want = st.L * k; let j = st.len.findIndex((x) => x >= want); if (j < 0) j = st.len.length - 1;
        const a = st.seg[j], b = st.seg[j + 1], l0 = j ? st.len[j - 1] : 0, f = (want - l0) / Math.max(st.len[j] - l0, 1e-9);
        place(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f);
      } else { const c = st.i < segs.length ? segs[st.i][0] : segs[st.i - 1][segs[st.i - 1].length - 1]; place(c[0], c[1]); }
      clockBg.setAttribute("width", clock.getComputedTextLength() + 22 || 150);
      simT = requestAnimationFrame(tick);
    };
    simT = requestAnimationFrame(tick);
  }
  document.addEventListener("click", (e) => { const b = e.target.closest("[data-sim]"); if (b) simulate(b); });
})();
