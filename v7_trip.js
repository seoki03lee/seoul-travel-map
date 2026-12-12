// v5.6: 여행계획표 + '자료 기준 일정 초안'(규칙으로 자동 채우기, 추천 아님). 규칙은 계획표 6-3.
"use strict";

const TRIP = {
  items: [], start: "10:00", stay: 60, speed: 4, msg: "",
  auto: { museum: 2, eat: 1, buy: 1, stay: 0, play: 0, store: 0, radius: 1.5 }, whyKey: null,
  // 이유는 초안을 만든 조건 그대로일 때만 보여 줌 (순서·시각·평일/주말이 바뀌면 맞지 않음)
  key() { return [UI.gu, UI.wk, this.start, this.stay, this.speed, this.items.map((s) => s.n).join("|")].join("/"); },

  add(s) {
    if (!s) return;
    if (this.items.some((x) => x.n === s.n && x.lon === s.lon && x.lat === s.lat)) { this.msg = `'${s.n}'${josa(s.n, "은", "는").slice(s.n.length)} 이미 담겨 있습니다.`; }
    else { this.items.push({ ...s }); this.msg = `'${s.n}'${josa(s.n, "을", "를").slice(s.n.length)} 담았습니다 (${this.items.length}곳).`; }
    this.render();
  },
  move(i, d) { const j = i + d; if (j < 0 || j >= this.items.length) return; [this.items[i], this.items[j]] = [this.items[j], this.items[i]]; this.msg = ""; this.render(); },
  remove(i) { this.items.splice(i, 1); this.msg = ""; this.render(); },
  clear() { this.items = []; this.msg = ""; this.render(); },

  // 가까운 순: 첫 장소에서 시작해 아직 안 간 곳 중 가장 가까운 곳으로 (최단 경로 보장 안 함)
  sortNear() {
    if (this.items.length < 3) return;
    const rest = this.items.slice(1), out = [this.items[0]];
    while (rest.length) {
      const last = out[out.length - 1];
      let bi = 0; rest.forEach((s, i) => { if (dist(last, s) < dist(last, rest[bi])) bi = i; });
      out.push(rest.splice(bi, 1)[0]);
    }
    this.items = out; this.msg = "가까운 순으로 정렬했습니다 (첫 장소는 그대로)."; this.render();
  },

  // ---- 자료 기준 일정 초안 (계획표 6-3 A안) ----
  autoDraft() {
    const A = this.auto, wk = UI.wk, P = DATA.pop;
    if (!UI.gu) { this.msg = "② 둘러보기에서 구를 먼저 고르세요 (서울 전체로는 만들지 않습니다)."; return this.render(); }
    if (!P) { this.msg = "생활인구 파일이 있어야 덜 붐비는 곳을 고를 수 있습니다."; return this.render(); }
    const need = {}; let total = 0;
    for (const c of CATS) { need[c.id] = Math.max(0, Math.min(3, Math.round(+A[c.id] || 0))); total += need[c.id]; }
    if (!total) { this.msg = "구성에서 한 곳 이상 고르세요."; return this.render(); }
    // 후보: 고른 구의 분류별 시설
    const pool = [];
    for (const c of CATS) {
      if (!need[c.id]) continue;
      const R = analysis2(UI.gu, c.id, -1);
      if (!R) { this.msg = `${c.label} 자료 파일이 없어 초안을 만들 수 없습니다.`; return this.render(); }
      const S = R.S;
      for (const i of R.pick) pool.push({ cat: c.id, s: { n: S.name[i], k: c.src === "shop" ? S.subs[S.sub[i]].name : c.src === "store" ? S.type[i] : "박물관·미술관", a: S.addr[i], lon: S.lon[i], lat: S.lat[i], di: S.di[i] } });
    }
    const densAt = (di, h) => { const d = DONG.list[di], j = (di * 24 + h) * 2 + wk; return P.cnt[j] ? P.sum[j] / P.cnt[j] / d.area : null; };
    const hourOf = (t) => Math.floor(Math.round(t) / 60) % 24;
    const byName = (a, b) => a.s.n.localeCompare(b.s.n, "ko");
    const [hh, mm] = this.start.split(":").map(Number);
    const out = [], used = new Set(), left = { ...need };
    let t = hh * 60 + mm, prev;
    // 1. 출발점
    if (this.items.length) {
      prev = { ...this.items[0], why: "목록에 먼저 담아 둔 첫 장소에서 출발 (구성에 세지 않음)" };
    } else {
      const h0 = hourOf(t), dongs = [...new Set(pool.map((p) => p.s.di))].map((di) => ({ di, D: densAt(di, h0) })).filter((x) => x.D !== null).sort((a, b) => a.D - b.D);
      if (!dongs.length) { this.msg = "인구 자료가 있는 동에 후보가 없습니다."; return this.render(); }
      const d = DONG.list[dongs[0].di], c = MAP.labelPt(d), ctr = { lon: c[0], lat: c[1] };
      const first = pool.filter((p) => p.s.di === d.i).sort((a, b) => dist(ctr, a.s) - dist(ctr, b.s) || byName(a, b))[0];
      prev = { ...first.s, why: `출발 ${h0}시에 ${UI.gu}에서 가장 덜 붐비는 ${d.name}(${fmtN(dongs[0].D)}명/km²) → 그 동 중심에서 가장 가까운 곳` };
      left[first.cat]--; used.add(first);
    }
    out.push(prev);
    // 2~5. 한 곳씩
    while (Object.values(left).some((v) => v > 0)) {
      const dep = t + this.stay;
      const rest = pool.filter((p) => !used.has(p) && left[p.cat] > 0 && !out.some((o) => p.s.n === o.n && p.s.lon === o.lon && p.s.lat === o.lat));
      if (!rest.length) break;
      rest.forEach((p) => { p.km = dist(prev, p.s); });
      let cand = rest.filter((p) => p.km <= A.radius), outside = false;
      if (!cand.length) { cand = [rest.reduce((m, p) => (p.km < m.km || (p.km === m.km && byName(p, m) < 0) ? p : m))]; outside = true; }
      cand.forEach((p) => { p.arr = dep + (p.km / this.speed) * 60; p.h = hourOf(p.arr); const D = densAt(p.s.di, p.h); p.D = D === null ? Infinity : D; });
      cand.sort((a, b) => a.D - b.D || a.km - b.km || byName(a, b));
      const best = cand[0], bd = DONG.list[best.s.di];
      const why = outside
        ? `반경 ${A.radius}km 안에 남은 분류의 시설이 없어 가장 가까운 곳(${fmtN(best.km, 1)}km, 반경 밖)`
        : `반경 ${A.radius}km 안 후보 ${fmtN(cand.length)}곳 → ${best.h}시 도착 기준 가장 덜 붐비는 ${bd.name}(${best.D === Infinity ? "인구 자료 없음" : fmtN(best.D) + "명/km²"}) → 그 동에서 가장 가까운 곳 ${fmtN(best.km, 1)}km`;
      prev = { ...best.s, why }; out.push(prev); used.add(best); left[best.cat]--; t = best.arr;
    }
    this.items = out;
    this.whyKey = this.key();
    const short = Object.values(left).reduce((a, b) => a + b, 0);
    this.msg = `자료 기준 일정 초안을 만들었습니다 (${out.length}곳)${short ? ` — 후보가 모자라 ${short}곳은 채우지 못함` : ""}. ↑↓·빼기로 고칠 수 있습니다.`;
    this.render();
  },
  renderAuto() {
    const box = document.getElementById("trip-auto"); if (!box) return;
    const A = this.auto;
    box.innerHTML = `<h4>🪄 자료 기준 일정 초안 — 자동으로 채우기</h4>
      <p class="note">고른 구(<b>${escH(UI.gu || "서울 전체 — 구를 먼저 고르세요")}</b>)에서, 앞 장소부터 <b>반경 안</b>에 있는 시설 중 <b>도착할 시각에 가장 덜 붐비는 동</b>의 <b>가장 가까운 곳</b>을 차례로 고릅니다.
        추천이 아니라 자료로 계산한 초안이며, 고른 이유를 표에 숫자로 적습니다. 목록에 장소가 있으면 <b>첫 장소에서 출발</b>합니다.</p>
      <div class="autoset">${CATS.map((c) => `<label>${ICON[c.id]} ${c.label} <input type="number" id="a-${c.id}" min="0" max="3" value="${A[c.id]}">곳</label>`).join("")}
        <label>걸어갈 반경 <input type="number" id="a-radius" min="0.3" max="10" step="0.1" value="${A.radius}">km</label></div>
      <p><button type="button" class="bigbtn" data-t="auto">초안 만들기</button></p>`;
  },

  // 계획표 계산
  compute() {
    const wk = UI.wk, P = DATA.pop;
    const [hh, mm] = this.start.split(":").map(Number);
    let t = hh * 60 + mm, total = 0;
    return this.items.map((s, i) => {
      let km = 0;
      if (i > 0) { km = dist(this.items[i - 1], s); total += km; t += this.stay + (km / this.speed) * 60; }
      // v11: 원하는 도착 시각을 고정(s.pin, 분)했으면 일찍 도착할 때 그 시각까지 기다림. 고정이 없으면 v10과 같은 계산
      let wait = 0;
      if (s.pin != null && s.pin > t) { wait = s.pin - t; t = s.pin; }
      const at = Math.round(t), h = Math.floor(at / 60) % 24, d = DONG.list[s.di];
      const r = { s, i, km, total, at, h, d, dens: null, crowd: null, quiet: null, wait: Math.round(wait), late: s.pin != null && Math.round(t) > s.pin };
      if (P) {
        const densAt = (hr) => { const j = (d.i * 24 + hr) * 2 + wk; return P.cnt[j] ? P.sum[j] / P.cnt[j] / d.area : null; };
        r.dens = densAt(h);
        if (r.dens !== null && h >= 9 && h <= 21) {
          const day = []; for (let x = 9; x <= 21; x++) { const v = densAt(x); if (v !== null) day.push(v); }
          day.sort((a, b) => b - a);
          r.crowd = day.length >= 4 && r.dens >= day[3];
        }
        r.quiet = quietHour(d, wk);
      }
      return r;
    });
  },

  render() {
    const box = document.getElementById("trip");
    if (!box) return;
    MAP.setRoute(this.items);
    this.renderAuto();
    const n = this.items.length;
    document.getElementById("nav-trip").textContent = n ? n : "";
    document.getElementById("trip-mini").innerHTML = `<div class="msg ${n ? "ok" : "info"}">🧳 담은 장소 <b>${n}곳</b>${this.msg ? ` — ${escH(this.msg)}` : ""}` +
      (n ? ` <button type="button" class="go-step" data-step="3">③ 여행계획 보기 →</button>` : `<br><span class="note">지도에서 시설을 누르고 [＋ 여행계획에 담기]를 누르세요.</span>`) + `</div>`;
    const route = document.getElementById("trip-route");
    route.innerHTML = n ? `<h4>경로 그림</h4>${this.svg()}<p class="src">점선은 방문 순서대로 이은 직선입니다 (실제 길 아님).</p>` : "";
    if (!n) {
      box.innerHTML = `<p class="msg info">아직 담은 장소가 없습니다. <b>② 둘러보기</b>에서 구를 고르고, 지도에서 시설 점을 누른 뒤 <b>[＋ 여행계획에 담기]</b>를 누르세요.</p>
        <p><button type="button" class="go-step" data-step="2">② 둘러보기로 가기</button> 또는 위의 <b>[초안 만들기]</b></p>${this.msg ? `<p class="note">${escH(this.msg)}</p>` : ""}`;
      return;
    }
    const R = this.compute(), wkT = UI.wk ? "주말" : "평일", showWhy = this.whyKey === this.key() && this.items.some((s) => s.why);
    const hhmm = (m) => `${m >= 1440 ? "다음날 " : ""}${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
    box.innerHTML = `
      <h4>여행계획표 — ${this.items.length}곳, 총 직선거리 ${fmtN(R[R.length - 1].total, 1)}km</h4>
      <div class="tripset">
        <label>출발 시각 <input type="time" id="t-start" value="${this.start}"></label>
        <label>장소당 머무는 시간 <input type="number" id="t-stay" min="0" max="600" step="10" value="${this.stay}">분</label>
        <label>이동 속도 <input type="number" id="t-speed" min="1" max="60" step="1" value="${this.speed}">km/h <span class="dim">(4 = 걷기)</span></label>
      </div>
      <div class="tripbtn"><button type="button" data-t="near">가까운 순 정렬</button> <button type="button" data-t="clear">모두 비우기</button></div>
      ${this.msg ? `<p class="note">${escH(this.msg)}</p>` : ""}
      <div class="tablewrap"><table class="triptab"><thead><tr><th>순서</th><th>장소 (업종)</th><th>행정동</th><th class="num">구간 거리(km)</th><th>도착 예정</th><th class="num">그 시각 밀집도(명/km²)</th><th>붐빔</th><th></th></tr></thead>
      <tbody>${R.map((r) => `<tr>
        <td class="num">${r.i + 1}</td>
        <td><b>${escH(r.s.n)}</b><br><span class="dim">${escH(r.s.k)} · ${escH(r.s.a)}</span></td>
        <td>${escH(r.d.gu)} ${escH(r.d.name)}</td>
        <td class="num">${r.i ? fmtN(r.km, 1) : "출발"}</td>
        <td>${hhmm(r.at)}${r.s.pin != null ? `<br><span class="dim">📌 ${hhmm(r.s.pin)} 고정${r.wait ? ` · ${r.wait}분 기다림` : r.late ? " · 늦게 도착" : ""}</span>` : ""}</td>
        <td class="num">${r.dens === null ? (DATA.pop ? "인구 자료 없음" : "생활인구 파일 필요") : fmtN(r.dens)}</td>
        <td>${r.crowd ? `<b class="bad">붐비는 시간에 도착</b>` : r.dens === null ? "" : r.h < 9 || r.h > 21 ? `<span class="dim">9~21시 밖</span>` : "—"}${r.quiet ? `<br><span class="dim">가장 덜 붐빔 ${r.quiet.h}시</span>` : ""}</td>
        <td class="nowrap"><button type="button" data-t="up" data-i="${r.i}" title="위로">↑</button><button type="button" data-t="down" data-i="${r.i}" title="아래로">↓</button><button type="button" data-t="del" data-i="${r.i}" title="빼기">✕</button></td>
      </tr>${showWhy && r.s.why ? `<tr class="whyrow"><td></td><td colspan="6" class="why">고른 이유 (초안): ${escH(r.s.why)}</td><td></td></tr>` : ""}`).join("")}</tbody></table></div>
      <p class="src">거리는 두 좌표 사이 <b>직선거리</b>이며 실제 길이나 이동 시간이 아닙니다. 도착 예정 = 앞 장소 도착 + 머무는 시간 + 직선거리 ÷ 이동 속도.
        밀집도는 도착 시각의 '시'에서 그 동의 2026년 7월 ${wkT} 평균 생활인구(내국인 추정값) ÷ 면적 (평일/주말은 ② 둘러보기에서 고른 값).
        '붐비는 시간에 도착' = 그 동의 9~21시 중 밀집도 상위 4개 시각. 영업시간·가격·평점은 자료에 없습니다.
        ${this.whyKey && !showWhy ? "순서나 조건을 바꿔서 '고른 이유'는 지웠습니다 (초안을 만든 조건과 달라짐)." : ""}</p>`;
  },

  // PDF용 경로 그림 (지도 캡처 대신 직접 그림 — 인쇄에서 선명)
  svg() {
    if (!this.items.length) return "";
    const W = 520, H = 360, pad = 30;
    let b = this.items.reduce((a, s) => [Math.min(a[0], s.lon), Math.min(a[1], s.lat), Math.max(a[2], s.lon), Math.max(a[3], s.lat)], [180, 90, -180, -90]);
    const m = Math.max(b[2] - b[0], b[3] - b[1], 0.004) * 0.15; b = [b[0] - m, b[1] - m, b[2] + m, b[3] + m];
    const k = Math.cos(((b[1] + b[3]) / 2) * RAD), sx = (W - 2 * pad) / ((b[2] - b[0]) * k), sy = (H - 2 * pad) / (b[3] - b[1]), s = Math.min(sx, sy);
    const ox = (W - (b[2] - b[0]) * k * s) / 2, oy = (H - (b[3] - b[1]) * s) / 2;
    const X = (lon) => ox + (lon - b[0]) * k * s, Y = (lat) => H - oy - (lat - b[1]) * s;
    let out = `<svg viewBox="0 0 ${W} ${H}" class="chart routesvg" role="img" aria-label="여행 경로 그림"><rect x="0" y="0" width="${W}" height="${H}" fill="#f7f7f3"/>`;
    // 경로 범위에 걸치는 행정동 경계와 이름
    for (const d of DONG.list) {
      if (d.bbox[2] < b[0] || d.bbox[0] > b[2] || d.bbox[3] < b[1] || d.bbox[1] > b[3]) continue;
      const polys = d.geom.type === "Polygon" ? [d.geom.coordinates] : d.geom.coordinates;
      for (const pl of polys) out += `<path d="${pl.map((r) => "M" + r.map(([x, y]) => `${X(x).toFixed(1)},${Y(y).toFixed(1)}`).join("L") + "Z").join("")}" fill="#fff" stroke="#bbb" stroke-width="0.7"/>`;
    }
    for (const d of DONG.list) {
      const cx = (d.bbox[0] + d.bbox[2]) / 2, cy = (d.bbox[1] + d.bbox[3]) / 2;
      if (cx < b[0] || cx > b[2] || cy < b[1] || cy > b[3]) continue;
      out += `<text x="${X(cx)}" y="${Y(cy)}" text-anchor="middle" class="tk">${escH(d.name)}</text>`;
    }
    out += `<polyline points="${this.items.map((p) => `${X(p.lon).toFixed(1)},${Y(p.lat).toFixed(1)}`).join(" ")}" fill="none" stroke="#1a6e3a" stroke-width="2.5" stroke-dasharray="6 3"/>`;
    this.items.forEach((p, i) => {
      out += `<circle cx="${X(p.lon)}" cy="${Y(p.lat)}" r="10" fill="#1a6e3a" stroke="#fff" stroke-width="2"/><text x="${X(p.lon)}" y="${Y(p.lat) + 4}" text-anchor="middle" fill="#fff" font-size="11" font-weight="bold">${i + 1}</text>`;
    });
    // 축척 막대 (500m 또는 1km)
    const kmPx = s / 111.32, bar = (W - 2 * pad) / kmPx > 3 ? 1 : 0.5;
    out += `<line x1="${pad}" x2="${pad + bar * kmPx}" y1="${H - 12}" y2="${H - 12}" stroke="#333" stroke-width="2"/><text x="${pad + bar * kmPx + 4}" y="${H - 8}" class="tk">${bar * 1000}m</text>`;
    out += `<text x="${W - 8}" y="16" text-anchor="end" class="tk">↑ 북쪽 · 점선 = 방문 순서(직선)</text>`;
    return out + `</svg>`;
  },
};

function dist(a, b) {
  const R = 6371, p1 = a.lat * RAD, p2 = b.lat * RAD, dp = (b.lat - a.lat) * RAD, dl = (b.lon - a.lon) * RAD;
  const h = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

document.addEventListener("click", (e) => {
  if (e.target.closest(".add-trip")) { TRIP.add(MAP.cur); return; }
  const b = e.target.closest("#trip button[data-t], #trip-auto button[data-t]"); if (!b) return;
  const i = +b.dataset.i;
  ({ up: () => TRIP.move(i, -1), down: () => TRIP.move(i, 1), del: () => TRIP.remove(i), near: () => TRIP.sortNear(), clear: () => TRIP.clear(), auto: () => TRIP.autoDraft() })[b.dataset.t]();
});
document.addEventListener("change", (e) => {
  if (e.target.id === "t-start" && e.target.value) TRIP.start = e.target.value;
  else if (e.target.id === "t-stay") TRIP.stay = Math.max(0, +e.target.value || 0);
  else if (e.target.id === "t-speed") TRIP.speed = Math.max(1, +e.target.value || 4);
  else if (/^a-/.test(e.target.id)) { const k = e.target.id.slice(2); TRIP.auto[k] = k === "radius" ? Math.max(0.3, +e.target.value || 1.5) : Math.max(0, Math.min(3, Math.round(+e.target.value || 0))); return; }
  else return;
  TRIP.msg = ""; TRIP.render();
});
document.addEventListener("DOMContentLoaded", () => TRIP.render());
