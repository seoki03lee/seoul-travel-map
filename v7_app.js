// v5.5: v5와 계산은 같고 화면만 '쉬운 보기'로 (단계 탭, 어디·무엇·언제 조작, 질문 카드, 쉬운 단위, 동 이름). 계획표 6-7
// 계산 규칙은 계획표 5장과 앱 '분석 안내'에 적힌 그대로 따른다.
"use strict";

// =====================================================================
// 1. 행정동 (앱에 들어 있는 서울 경계 427개)
// =====================================================================
const RAD = Math.PI / 180;
// 구면 근사 면적 (turf.js의 ringArea와 같은 식, 지구 반지름 6,378,137m)
function ringArea(c) {
  const n = c.length; if (n < 3) return 0;
  let a = 0;
  for (let i = 0; i < n; i++) {
    const p1 = c[i], p2 = c[(i + 1) % n], p3 = c[(i + 2) % n];
    a += (p3[0] * RAD - p1[0] * RAD) * Math.sin(p2[1] * RAD);
  }
  return Math.abs((a * 6378137 * 6378137) / 2);
}
function polyArea(rings) { return rings.reduce((s, r, i) => s + (i === 0 ? ringArea(r) : -ringArea(r)), 0); }
function areaKm2(g) {
  const polys = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
  return polys.reduce((s, p) => s + polyArea(p), 0) / 1e6;
}
function bboxOf(g) {
  const b = [180, 90, -180, -90];
  const polys = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
  polys.forEach((p) => p[0].forEach(([x, y]) => { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); }));
  return b;
}
function inRing(x, y, r) {
  let inside = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function inGeom(x, y, g) {
  const polys = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
  return polys.some((p) => inRing(x, y, p[0]) && !p.slice(1).some((h) => inRing(x, y, h)));
}

const DONG = (() => {
  const fc = window.SEOUL_DONG;
  const list = fc.features.map((f, i) => {
    f.id = i;
    const p = f.properties;
    return { i, code: p.code, gu: p.gu, name: p.name, area: areaKm2(f.geometry), bbox: bboxOf(f.geometry), geom: f.geometry };
  });
  const byCode = new Map(list.map((d) => [d.code, d.i]));
  const gus = [...new Set(list.map((d) => d.gu))].sort((a, b) => a.localeCompare(b, "ko"));
  return { fc, list, byCode, gus };
})();
// 좌표가 들어가는 행정동 번호 (없으면 -1 = 서울 밖)
function findDong(lon, lat) {
  for (const d of DONG.list) {
    const b = d.bbox;
    if (lon < b[0] || lon > b[2] || lat < b[1] || lat > b[3]) continue;
    if (inGeom(lon, lat, d.geom)) return d.i;
  }
  return -1;
}

// =====================================================================
// 2. 여행 분류 (계획표 5장 여행 분류표)
// =====================================================================
const CATS = [
  { id: "eat", label: "먹기", src: "shop" },
  { id: "buy", label: "쇼핑", src: "shop" },
  { id: "stay", label: "숙박", src: "shop" },
  { id: "play", label: "놀거리", src: "shop" },
  { id: "museum", label: "박물관·미술관", src: "museum" },
  { id: "store", label: "대형점포·시장", src: "store" },
];
const EAT_EX = new Set(["구내식당", "무도 유흥 주점", "일반 유흥 주점"]);
const BUY_MID = new Set(["섬유·의복·신발 소매", "시계·귀금속 소매", "장식품 소매"]);
const BUY_MID_EX = new Set(["침구류/커튼 소매업", "실/섬유제품 소매업", "가발 소매업"]);
const BUY_SUB = new Set(["화장품 소매업", "서점", "음반/비디오물 소매업", "장난감 소매업", "편의점"]);
const STAY = new Set(["호텔/리조트", "여관/모텔", "그 외 기타 숙박업"]);
const PLAY = new Set(["노래방", "전자 게임장", "기타 오락장", "기타 오락관련 서비스업", "수상/해양 레저업"]);
// 상가 한 행 → 분류 번호(0 먹기, 1 쇼핑, 2 숙박, 3 놀거리), 여행 분류가 아니면 -1
function travelCat(big, mid, sub) {
  if (big === "음식") return EAT_EX.has(sub) ? -1 : 0;
  if (big === "소매") return (BUY_MID.has(mid) && !BUY_MID_EX.has(sub)) || BUY_SUB.has(sub) ? 1 : -1;
  if (big === "숙박") return STAY.has(sub) ? 2 : -1;
  if (big === "예술·스포츠") return PLAY.has(sub) ? 3 : -1;
  return -1;
}
// 이름 비교용: (주)·㈜·주식회사·괄호 부분·공백 제거
const normName = (n) => n.replace(/\(주\)|㈜|주식회사/g, "").replace(/\([^)]*\)/g, "").replace(/\s+/g, "");

// 중부원점TM(EPSG:5174, Bessel) → 위경도(WGS84). 7변수 변환(towgs84 = -115.80, 474.99, 674.11, 1.16, -2.31, -1.63, 6.43)
function tm5174ToWgs(x, y) {
  const a = 6377397.155, f = 1 / 299.1528128, e2 = 2 * f - f * f, ep2 = e2 / (1 - e2);
  const lat0 = 38 * RAD, lon0 = 127.0028902777778 * RAD, x0 = 200000, y0 = 500000;
  const M = (p) => a * ((1 - e2 / 4 - 3 * e2 ** 2 / 64 - 5 * e2 ** 3 / 256) * p - (3 * e2 / 8 + 3 * e2 ** 2 / 32 + 45 * e2 ** 3 / 1024) * Math.sin(2 * p)
    + (15 * e2 ** 2 / 256 + 45 * e2 ** 3 / 1024) * Math.sin(4 * p) - (35 * e2 ** 3 / 3072) * Math.sin(6 * p));
  const mu = (M(lat0) + (y - y0)) / (a * (1 - e2 / 4 - 3 * e2 ** 2 / 64 - 5 * e2 ** 3 / 256));
  const e1 = (1 - Math.sqrt(1 - e2)) / (1 + Math.sqrt(1 - e2));
  const p1 = mu + (3 * e1 / 2 - 27 * e1 ** 3 / 32) * Math.sin(2 * mu) + (21 * e1 ** 2 / 16 - 55 * e1 ** 4 / 32) * Math.sin(4 * mu)
    + (151 * e1 ** 3 / 96) * Math.sin(6 * mu) + (1097 * e1 ** 4 / 512) * Math.sin(8 * mu);
  const C1 = ep2 * Math.cos(p1) ** 2, T1 = Math.tan(p1) ** 2, N1 = a / Math.sqrt(1 - e2 * Math.sin(p1) ** 2);
  const R1 = (a * (1 - e2)) / (1 - e2 * Math.sin(p1) ** 2) ** 1.5, D = (x - x0) / N1;
  const lat = p1 - ((N1 * Math.tan(p1)) / R1) * (D * D / 2 - (5 + 3 * T1 + 10 * C1 - 4 * C1 * C1 - 9 * ep2) * D ** 4 / 24
    + (61 + 90 * T1 + 298 * C1 + 45 * T1 * T1 - 252 * ep2 - 3 * C1 * C1) * D ** 6 / 720);
  const lon = lon0 + (D - (1 + 2 * T1 + C1) * D ** 3 / 6 + (5 - 2 * C1 + 28 * T1 - 3 * C1 * C1 + 8 * ep2 + 24 * T1 * T1) * D ** 5 / 120) / Math.cos(p1);
  // Bessel 타원체 → 지심 좌표 → 7변수 → WGS84
  const N = a / Math.sqrt(1 - e2 * Math.sin(lat) ** 2);
  const X = N * Math.cos(lat) * Math.cos(lon), Y = N * Math.cos(lat) * Math.sin(lon), Z = N * (1 - e2) * Math.sin(lat);
  const s = RAD / 3600, rx = 1.16 * s, ry = -2.31 * s, rz = -1.63 * s, k = 1 + 6.43e-6;
  const X2 = -115.8 + k * (X - rz * Y + ry * Z), Y2 = 474.99 + k * (rz * X + Y - rx * Z), Z2 = 674.11 + k * (-ry * X + rx * Y + Z);
  const A = 6378137, F = 1 / 298.257223563, E2 = 2 * F - F * F, p = Math.hypot(X2, Y2);
  let la = Math.atan2(Z2, p * (1 - E2));
  for (let i = 0; i < 10; i++) { const Nn = A / Math.sqrt(1 - E2 * Math.sin(la) ** 2); la = Math.atan2(Z2 + E2 * Nn * Math.sin(la), p); }
  return [Math.atan2(Y2, X2) / RAD, la / RAD]; // [경도, 위도]
}

// =====================================================================
// 3. 자료 담기 (v3_load.js가 한 줄씩 넘겨줌)
// =====================================================================
const DATA = { shop: null, pop: null, museum: null, store: null };
const getter = (idx, r) => (k) => String(r[idx[k]] ?? "").trim();

window.INGEST = {
  shop: {
    start: (idx) => ({ idx, seen: new Set(), di: [], cat: [], sub: [], name: [], addr: [], lon: [], lat: [], subs: [], subMap: new Map(),
      cnt: { notTravel: 0, blank: 0, dup: 0, noDong: 0 } }),
    row(c, r) {
      const g = getter(c.idx, r);
      const k = travelCat(g("상권업종대분류명"), g("상권업종중분류명"), g("상권업종소분류명"));
      if (k < 0) { c.cnt.notTravel++; return; }
      const id = g("상가업소번호"), code = g("행정동코드"), lon = parseFloat(g("경도")), lat = parseFloat(g("위도"));
      if (!id || !code || !isFinite(lon) || !isFinite(lat)) { c.cnt.blank++; return; }
      if (c.seen.has(id)) { c.cnt.dup++; return; }
      c.seen.add(id);
      const di = DONG.byCode.get(code);
      if (di === undefined) { c.cnt.noDong++; return; }
      const sk = k + "|" + g("상권업종소분류명");
      let si = c.subMap.get(sk);
      if (si === undefined) { si = c.subs.length; c.subs.push({ cat: k, name: g("상권업종소분류명") }); c.subMap.set(sk, si); }
      c.di.push(di); c.cat.push(k); c.sub.push(si); c.name.push(g("상호명")); c.addr.push(c.idx["도로명주소"] !== undefined ? g("도로명주소") : "");
      c.lon.push(lon); c.lat.push(lat);
    },
  },
  pop: {
    start: (idx) => ({ idx, sum: new Float64Array(DONG.list.length * 48), cnt: new Uint16Array(DONG.list.length * 48),
      days: [new Set(), new Set()], noDong: new Map(), cnt0: { blank: 0, noDongRows: 0 } }),
    row(c, r) {
      const g = getter(c.idx, r);
      const d = g("기준일ID"), h = parseInt(g("시간대구분"), 10), code = g("행정동코드"), v = parseFloat(g("총생활인구수"));
      if (!/^\d{8}$/.test(d) || !(h >= 0 && h <= 23) || !code || !isFinite(v)) { c.cnt0.blank++; return; }
      const dow = new Date(Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6, 8))).getUTCDay();
      const wk = dow === 0 || dow === 6 ? 1 : 0; // 0 평일(월~금), 1 주말(토·일)
      c.days[wk].add(d);
      const di = DONG.byCode.get(code);
      if (di === undefined) { c.noDong.set(code, (c.noDong.get(code) || 0) + 1); c.cnt0.noDongRows++; return; }
      const j = (di * 24 + h) * 2 + wk;
      c.sum[j] += v; c.cnt[j]++;
    },
  },
  museum: {
    start: (idx) => ({ idx, keys: new Set(), name: [], addr: [], lon: [], lat: [], di: [], cnt: { blank: 0, outside: 0, dup: 0 } }),
    row(c, r) {
      const g = getter(c.idx, r);
      const lat = parseFloat(g("위도")), lon = parseFloat(g("경도")), name = g("시설명");
      if (!name || !isFinite(lat) || !isFinite(lon)) { c.cnt.blank++; return; }
      const di = findDong(lon, lat);
      if (di < 0) { c.cnt.outside++; return; }
      const key = normName(name) + "|" + lat + "|" + lon;
      if (c.keys.has(key)) { c.cnt.dup++; return; }
      c.keys.add(key);
      c.name.push(name); c.addr.push(g("소재지도로명주소") || g("소재지지번주소")); c.lon.push(lon); c.lat.push(lat); c.di.push(di);
    },
  },
  store: {
    start: (idx) => ({ idx, keys: new Set(), name: [], addr: [], type: [], lon: [], lat: [], di: [],
      cnt: { closed: 0, notLarge: 0, blank: 0, outside: 0, dup: 0 } }),
    row(c, r) {
      const g = getter(c.idx, r);
      if (g("영업상태명") !== "영업/정상") { c.cnt.closed++; return; }
      if (g("점포구분명") !== "대규모점포") { c.cnt.notLarge++; return; }
      const xs = g("좌표정보(X)"), ys = g("좌표정보(Y)"), x = parseFloat(xs), y = parseFloat(ys), name = g("사업장명");
      if (!name || !isFinite(x) || !isFinite(y)) { c.cnt.blank++; return; }
      const key = normName(name) + "|" + xs + "|" + ys;
      if (c.keys.has(key)) { c.cnt.dup++; return; }
      c.keys.add(key);
      const [lon, lat] = tm5174ToWgs(x, y);
      const di = findDong(lon, lat);
      if (di < 0) { c.cnt.outside++; return; }
      c.name.push(name); c.addr.push(g("도로명주소") || g("지번주소")); c.type.push(g("업태구분명")); c.lon.push(lon); c.lat.push(lat); c.di.push(di);
    },
  },
};
// start/row/finish/clear 공통 연결
for (const key of Object.keys(window.INGEST)) {
  const ing = window.INGEST[key];
  const rowFn = ing.row, startFn = ing.start;
  ing.start = (idx) => { const c = startFn(idx); return { row: (r) => rowFn(c, r), ctx: c }; };
  ing.finish = (h, meta) => { DATA[key] = { ...h.ctx, meta }; delete DATA[key].seen; delete DATA[key].keys; onDataChanged(); };
  ing.clear = () => { if (DATA[key]) { DATA[key] = null; onDataChanged(); } };
}

// =====================================================================
// 4. 분석 계산
// =====================================================================
const inScope = (d, gu) => gu === "" || d.gu === gu;

// 분석 1: 밀집도 = (고른 날들의 그 시간 평균 생활인구) ÷ 면적
function analysis1(gu, hour, wk) {
  const P = DATA.pop; if (!P) return null;
  const rows = [], noData = [];
  for (const d of DONG.list) {
    if (!inScope(d, gu)) continue;
    const j = (d.i * 24 + hour) * 2 + wk, n = P.cnt[j];
    if (!n) { noData.push(d); continue; }
    const avg = P.sum[j] / n;
    rows.push({ d, avg, days: n, dens: avg / d.area });
  }
  rows.sort((a, b) => b.dens - a.dens);
  return { rows, noData, nDays: P.days[wk].size };
}

// 분석 2: 시설 수 = 조건에 맞는 행의 수
function analysis2(gu, catId, subIdx) {
  const cat = CATS.find((c) => c.id === catId), S = DATA[cat.src];
  if (!S) return null;
  const count = new Array(DONG.list.length).fill(0), pick = [];
  const k = CATS.indexOf(cat);
  for (let i = 0; i < S.di.length; i++) {
    if (cat.src === "shop" && (S.cat[i] !== k || (subIdx >= 0 && S.sub[i] !== subIdx))) continue;
    const d = DONG.list[S.di[i]];
    if (!inScope(d, gu)) continue;
    count[d.i]++; pick.push(i);
  }
  const rows = DONG.list.filter((d) => inScope(d, gu)).map((d) => ({ d, n: count[d.i] })).sort((a, b) => b.n - a.n || a.d.name.localeCompare(b.d.name, "ko"));
  return { rows, total: pick.length, pick, S, cat };
}

// 분석 3: 두 값이 모두 있는 동만 모아 순위 비교
//  - 순위: 큰 값이 1위. 같은 값은 같은 순위(공동 순위, 1·2·2·4 방식)
//  - 상위 = 순위가 K 이하, K = 비교한 동 수의 4분의 1(올림)
function rankBy(rows, key, out) {
  const s = [...rows].sort((a, b) => b[key] - a[key]);
  s.forEach((r, i) => { r[out] = i > 0 && s[i - 1][key] === r[key] ? s[i - 1][out] : i + 1; });
}
function analysis3(A1, A2) {
  if (!A1 || !A2) return null;
  const cnt = new Map(A2.rows.map((r) => [r.d.i, r.n]));
  const rows = A1.rows.filter((r) => cnt.has(r.d.i)).map((r) => ({ d: r.d, dens: r.dens, n: cnt.get(r.d.i) }));
  if (!rows.length) return null;
  rankBy(rows, "dens", "rd"); rankBy(rows, "n", "rn");
  const N = rows.length, K = Math.ceil(N / 4);
  rows.sort((a, b) => a.rd - b.rd);
  const both = rows.filter((r) => r.rd <= K && r.rn <= K);
  const cutD = rows.filter((r) => r.rd <= K).reduce((m, r) => Math.min(m, r.dens), Infinity);
  const cutN = rows.filter((r) => r.rn <= K).reduce((m, r) => Math.min(m, r.n), Infinity);
  return { rows, N, K, both, cutD, cutN, noPop: A1.noData.length };
}

// 한 동의 9~21시 중 가장 덜 붐비는 시각 (여행 활용 문장용)
function quietHour(d, wk) {
  const P = DATA.pop; if (!P) return null;
  let best = null;
  for (let h = 9; h <= 21; h++) {
    const j = (d.i * 24 + h) * 2 + wk, n = P.cnt[j];
    if (!n) continue;
    const dens = P.sum[j] / n / d.area;
    if (!best || dens < best.dens) best = { h, dens };
  }
  return best;
}

// =====================================================================
// 5. 화면: 조건, 그래프, 표
// =====================================================================
const UI = { gu: "종로구", cat: "eat", sub: -1, hour: 14, wk: 0, color: "dens", view: "2d", card: 1 };
const ICON = { eat: "🍜", buy: "🛍️", stay: "🏨", play: "🎤", museum: "🏛️", store: "🏬" };
// 쉬운 단위: 73,833명/km² → "1km²에 약 7.4만 명"
function plainDens(v) { return v >= 10000 ? `1km²에 약 ${fmtN(v / 10000, 1)}만 명` : `1km²에 약 ${fmtN(Math.round(v / 100) * 100)}명`; }
function hourText(h) { return `${h < 12 ? "오전" : "오후"} ${h % 12 === 0 ? 12 : h % 12}시`; }
const fmtN = (v, dp = 0) => v.toLocaleString("ko-KR", { minimumFractionDigits: dp, maximumFractionDigits: dp });
const escH = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const SRC = {
  pop: "자료: 서울특별시·KT, 서울시 통신데이터 — 행정동 단위 서울 생활인구(내국인) 2026년 7월 / 면적: 행정동 경계 ver20261001(통계청 SGIS 기반)",
  shop: "자료: 소상공인시장진흥공단 상가(상권)정보 서울, 2026-09-30 기준",
  museum: "자료: 전국박물관미술관정보표준데이터 (공공데이터포털, 2026-12-08 파일)",
  store: "자료: 서울시 대규모점포 인허가 정보 (서울 열린데이터광장, 2026-12-08 내려받음)",
};

function niceMax(v) {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v)), m = v / p;
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p;
}
// 가로 막대 그래프 (0에서 시작, 큰 값부터 정렬된 rows를 받음)
function barChart(rows, axisLabel, color) {
  const W = 520, L = 120, R = 58, top = 26, rowH = 22, H = top + rows.length * rowH + 8;
  const max = niceMax(Math.max(...rows.map((r) => r.value), 0)), sx = (v) => L + ((W - L - R) * v) / max;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * max);
  let s = `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="${escH(axisLabel)}">`;
  s += `<text x="${W - R}" y="10" text-anchor="end" class="ax">${escH(axisLabel)}</text>`;
  ticks.forEach((t) => {
    s += `<line x1="${sx(t)}" x2="${sx(t)}" y1="${top - 4}" y2="${H - 6}" class="grid"/>`;
    s += `<text x="${sx(t)}" y="${top - 8}" text-anchor="middle" class="tk">${fmtN(t)}</text>`;
  });
  rows.forEach((r, i) => {
    const y = top + i * rowH;
    s += `<g class="hit" data-di="${r.di}"><title>${escH(r.label)} — 누르면 지도에서 보기</title>`;
    s += `<rect x="0" y="${y + 1}" width="${W}" height="${rowH - 2}" fill="transparent"/>`;
    s += `<text x="${L - 6}" y="${y + 15}" text-anchor="end" class="lb">${escH(r.label)}</text>`;
    s += `<rect x="${L}" y="${y + 4}" width="${Math.max(0, sx(r.value) - L)}" height="${rowH - 8}" fill="${color}"/>`;
    s += `<text x="${sx(r.value) + 4}" y="${y + 15}" class="vl">${fmtN(r.value)}</text></g>`;
  });
  return s + `</svg>`;
}

// 산점도 (분석 3): 가로 = 인구 밀집도, 세로 = 시설 수, 점선 = 상위 K위 경계
function scatter(A3, yLabel) {
  const W = 520, H = 340, L = 56, R = 14, T = 22, B = 40;
  const mx = niceMax(Math.max(...A3.rows.map((r) => r.dens))), my = niceMax(Math.max(...A3.rows.map((r) => r.n)));
  const sx = (v) => L + ((W - L - R) * v) / mx, sy = (v) => H - B - ((H - T - B) * v) / my;
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  let s = `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="인구 밀집도와 시설 수 산점도">`;
  ticks.forEach((t) => {
    s += `<line x1="${sx(t * mx)}" x2="${sx(t * mx)}" y1="${T}" y2="${H - B}" class="grid"/><text x="${sx(t * mx)}" y="${H - B + 14}" text-anchor="middle" class="tk">${fmtN(t * mx)}</text>`;
    s += `<line x1="${L}" x2="${W - R}" y1="${sy(t * my)}" y2="${sy(t * my)}" class="grid"/><text x="${L - 4}" y="${sy(t * my) + 3}" text-anchor="end" class="tk">${fmtN(t * my)}</text>`;
  });
  s += `<text x="${(L + W - R) / 2}" y="${H - 6}" text-anchor="middle" class="ax">인구 밀집도 (명/km²) →</text>`;
  s += `<text x="12" y="${(T + H - B) / 2}" text-anchor="middle" class="ax" transform="rotate(-90 12 ${(T + H - B) / 2})">${escH(yLabel)} →</text>`;
  s += `<line x1="${sx(A3.cutD)}" x2="${sx(A3.cutD)}" y1="${T}" y2="${H - B}" class="cut"/><line x1="${L}" x2="${W - R}" y1="${sy(A3.cutN)}" y2="${sy(A3.cutN)}" class="cut"/>`;
  s += `<text x="${W - R - 2}" y="${T + 10}" text-anchor="end" class="tk">점선 오른쪽 위 = 둘 다 상위 ${A3.K}위 안</text>`;
  const bothSet = new Set(A3.both);
  [...A3.rows].sort((a, b) => bothSet.has(a) - bothSet.has(b)).forEach((r) => {
    const hi = bothSet.has(r);
    s += `<g class="hit" data-di="${r.d.i}"><title>${escH(r.d.name)} — 밀집도 ${fmtN(r.dens)}명/km² (${r.rd}위), 시설 ${fmtN(r.n)}곳 (${r.rn}위)</title>` +
      `<circle cx="${sx(r.dens)}" cy="${sy(r.n)}" r="${hi ? 5 : 3.5}" fill="${hi ? "#b03a2e" : "#8a8a8a"}" fill-opacity="${hi ? 0.95 : 0.55}" stroke="#fff" stroke-width="0.8"/></g>`;
  });
  if (A3.both.length <= 8) A3.both.forEach((r) => { s += `<text x="${sx(r.dens) + 7}" y="${sy(r.n) + 4}" class="lb pt">${escH(r.d.name)}</text>`; });
  return s + `</svg>`;
}

function guLabel() { return UI.gu || "서울 전체"; }
function catLabel() {
  const c = CATS.find((x) => x.id === UI.cat);
  return c.label + (UI.sub >= 0 && DATA.shop ? " · " + DATA.shop.subs[UI.sub].name : "");
}

function renderA1() {
  const box = document.getElementById("a1");
  const A = analysis1(UI.gu, UI.hour, UI.wk);
  if (!A) { box.innerHTML = `<p class="msg info">생활인구 파일을 넣으면 분석 1이 계산됩니다.</p>`; return null; }
  const show = UI.gu ? A.rows : A.rows.slice(0, 10);
  const when = `${UI.wk ? "주말" : "평일"} ${UI.hour}시`;
  const top = A.rows[0];
  box.innerHTML = `
    <h4>분석 1 · ${escH(guLabel())} ${when}에 가장 붐비는 동은 ${top ? escH(top.d.name) + ` — <span class="plain">${plainDens(top.dens)}</span> (${fmtN(top.dens)}명/km²)` : "—"}</h4>
    <p class="sub">인구 밀집도 ${UI.gu ? "동별 (높은 순)" : "상위 10개 동"} · 막대를 누르면 지도에서 그 동을 보여 줍니다</p>
    ${barChart(show.map((r) => ({ label: r.d.name, value: r.dens, di: r.d.i })), "인구 밀집도 (명/km²)", "#2f6f8f")}
    <p class="src">${SRC.pop}. 2026년 7월 ${UI.wk ? "주말" : "평일"} ${A.nDays}일의 ${UI.hour}시 평균.</p>
    ${A.noData.length ? `<p class="note">인구 자료 없음 ${A.noData.length}개 동 (계산에서 뺌): ${A.noData.map((d) => escH(d.name)).join(", ")}</p>` : ""}
    <details><summary>표로 보기 (${A.rows.length}개 동)</summary>
      <div class="tablewrap tbl"><table><thead><tr><th>순위</th><th>행정동</th><th>구</th><th class="num">평균 생활인구(명)</th><th class="num">면적(km²)</th><th class="num">밀집도(명/km²)</th></tr></thead>
      <tbody>${A.rows.map((r, i) => `<tr><td class="num">${i + 1}</td><td>${escH(r.d.name)}</td><td>${escH(r.d.gu)}</td><td class="num">${fmtN(r.avg, 2)}</td><td class="num">${fmtN(r.d.area, 3)}</td><td class="num">${fmtN(r.dens)}</td></tr>`).join("")}</tbody></table></div>
    </details>`;
  return A;
}

function renderA2() {
  const box = document.getElementById("a2");
  const A = analysis2(UI.gu, UI.cat, UI.sub);
  const cat = CATS.find((c) => c.id === UI.cat);
  if (!A) { box.innerHTML = `<p class="msg info">${{ shop: "상가(상권)정보", museum: "박물관·미술관", store: "대형점포·시장(대규모점포)" }[cat.src]} 파일을 넣으면 분석 2가 계산됩니다.</p>`; return null; }
  const show = (UI.gu ? A.rows : A.rows.slice(0, 10));
  const top = A.rows[0];
  box.innerHTML = `
    <h4>분석 2 · ${escH(guLabel())} ${escH(catLabel())} 시설이 가장 많은 동은 ${top && top.n ? escH(top.d.name) + ` (${fmtN(top.n)}곳)` : "— (0곳)"}</h4>
    <p class="sub">시설 수 ${UI.gu ? "동별 (많은 순)" : "상위 10개 동"} · 합계 ${fmtN(A.total)}곳</p>
    ${barChart(show.map((r) => ({ label: r.d.name, value: r.n, di: r.d.i })), "시설 수 (곳)", "#c0612b")}
    <p class="src">${SRC[cat.src]}. 여행 분류표 기준으로 넣은 시설만 셈.</p>
    <details><summary>표로 보기 (${A.rows.length}개 동)</summary>
      <div class="tablewrap tbl"><table><thead><tr><th>순위</th><th>행정동</th><th>구</th><th class="num">시설 수(곳)</th></tr></thead>
      <tbody>${A.rows.map((r, i) => `<tr><td class="num">${i + 1}</td><td>${escH(r.d.name)}</td><td>${escH(r.d.gu)}</td><td class="num">${fmtN(r.n)}</td></tr>`).join("")}</tbody></table></div>
    </details>`;
  return A;
}

function renderA3(A1, A2) {
  const box = document.getElementById("a3");
  const A = analysis3(A1, A2);
  if (!A) { box.innerHTML = `<p class="msg info">분석 3은 분석 1(생활인구)과 분석 2(고른 분류의 파일)가 모두 계산되면 나옵니다.</p>`; return null; }
  const when = `${UI.wk ? "주말" : "평일"} ${UI.hour}시`;
  box.innerHTML = `
    <h4>분석 3 · 밀집도 상위 ${A.K}개 동 중 ${A.both.length}곳이 ${escH(catLabel())} 시설 수도 상위 ${A.K}위 안</h4>
    <p class="sub">${escH(guLabel())} ${A.N}개 동 · ${when} 밀집도 × ${escH(catLabel())} 시설 수 · 점을 누르면 지도에서 그 동을 보여 줍니다</p>
    ${scatter(A, escH(catLabel()) + " 시설 수 (곳)")}
    <p class="src">${SRC.pop} / ${SRC[CATS.find((c) => c.id === UI.cat).src]}. 상위 = 비교한 ${A.N}개 동의 4분의 1(올림) = ${A.K}위 이내, 같은 값은 같은 순위.${A.noPop ? ` 인구 자료 없는 ${A.noPop}개 동은 비교에서 뺌.` : ""}</p>
    <p><b>둘 다 상위인 동 (${A.both.length}곳):</b> ${A.both.length ? A.both.map((r) => `<a href="#map" class="go" data-di="${r.d.i}">${escH(r.d.name)}</a>`).join(", ") : "없음"}</p>
    <details><summary>표로 보기 (${A.N}개 동, 밀집도 순)</summary>
      <div class="tablewrap tbl"><table><thead><tr><th>행정동</th><th>구</th><th class="num">밀집도(명/km²)</th><th class="num">밀집 순위</th><th class="num">시설 수(곳)</th><th class="num">시설 순위</th><th>둘 다 상위</th></tr></thead>
      <tbody>${A.rows.map((r) => `<tr><td>${escH(r.d.name)}</td><td>${escH(r.d.gu)}</td><td class="num">${fmtN(r.dens)}</td><td class="num">${r.rd}</td><td class="num">${fmtN(r.n)}</td><td class="num">${r.rn}</td><td>${r.rd <= A.K && r.rn <= A.K ? "●" : ""}</td></tr>`).join("")}</tbody></table></div>
    </details>`;
  return A;
}

// 받침에 따라 조사 고르기: josa("이화동", "이", "가") → "이화동이"
function josa(w, withB, noB) {
  const c = w.charCodeAt(w.length - 1);
  if (c < 0xac00 || c > 0xd7a3) return w + noB;
  return w + ((c - 0xac00) % 28 ? withB : noB);
}
// 결과 설명 세 문장 (계획표 5장) + 여행 활용 — 조건이 바뀌면 숫자와 함께 다시 만든다
function renderExplain(A1, A2, A3) {
  const box = document.getElementById("explain");
  if (!A1 || !A2 || !A3) { box.innerHTML = `<h4>결과 설명</h4><p class="msg info">분석 1·2·3이 모두 계산되면 설명 문장이 나옵니다.</p>`; return; }
  const when = `${UI.wk ? "주말" : "평일"} ${UI.hour}시`, cl = catLabel(), t1 = A1.rows[0], t2 = A2.rows[0];
  const fact = `${guLabel()} ${A1.rows.length}개 동 가운데 ${when} 인구 밀집도는 <b>${escH(josa(t1.d.name, "이", "가"))}</b> <b>${fmtN(t1.dens)}명/km²</b>(${plainDens(t1.dens)})로 가장 높고, ` +
    (t2.n ? `${escH(cl)} 시설은 <b>${escH(josa(t2.d.name, "이", "가"))}</b> <b>${fmtN(t2.n)}곳</b>으로 가장 많다 (합계 ${fmtN(A2.total)}곳).` : `${escH(cl)} 시설은 이 범위에 한 곳도 기록되어 있지 않다.`);
  const ans = A3.both.length
    ? `사람이 몰리는 곳과 시설이 몰린 곳이 같은지 보면, 밀집도 상위 ${A3.K}개 동 중 <b>${A3.both.length}곳</b>(${A3.both.slice(0, 5).map((r) => escH(r.d.name)).join(", ")}${A3.both.length > 5 ? ` 등, 전체 목록은 분석 3` : ""})이 ${escH(cl)} 시설 수도 상위 ${A3.K}위 안이다.`
    : `사람이 몰리는 곳과 시설이 몰린 곳이 같은지 보면, 밀집도 상위 ${A3.K}개 동 중 ${escH(cl)} 시설 수도 상위 ${A3.K}위 안인 동은 <b>없다</b>.`;
  const lim = `생활인구는 2026년 7월 ${UI.wk ? "주말" : "평일"} ${A1.nDays}일 평균의 <b>내국인 추정값</b>이고 시설 수는 <b>등록 기록의 수</b>이므로, 이 결과로 붐비는 이유나 시설의 규모·품질·이용 편의는 말할 수 없다` +
    (A1.noData.length ? ` (인구 자료 없는 ${A1.noData.length}개 동은 빠짐).` : ".");
  const pick = A3.both[0] || A3.rows[0], q = quietHour(pick.d, UI.wk);
  const use = q ? `여행 계획에서는 ${escH(pick.d.name)}처럼 ${A3.both.length ? "사람과 시설이 함께 몰린" : "가장 붐비는"} 동을 ${UI.wk ? "주말" : "평일"} 9~21시 중 가장 덜 붐비는 <b>${q.h}시</b>(${fmtN(q.dens)}명/km², ${josa(when, "은", "는")} ${fmtN(pick.dens)}명/km²) 무렵에 넣는 식으로 방문 순서를 정하는 데 참고할 수 있다.` : "";
  box.innerHTML = `<h4>결과 설명 (조건을 바꾸면 함께 바뀜)</h4>
    <ol class="three">
      <li><span class="tag">확인한 사실</span> ${fact}</li>
      <li><span class="tag">질문에 대한 답</span> ${ans}</li>
      <li><span class="tag">해석의 범위</span> ${lim}</li>
    </ol>
    ${use ? `<p class="use"><span class="tag">여행 활용</span> ${use}</p>` : ""}`;
}

// 계산에서 뺀 행 기록
function renderExcluded() {
  const L = [];
  const S = DATA.shop, P = DATA.pop, M = DATA.museum, T = DATA.store;
  if (S) L.push(`<li><b>상가</b> ${fmtN(S.meta.rows)}행 중 여행 분류 ${fmtN(S.di.length)}곳 사용 — 여행 분류 아님 ${fmtN(S.cnt.notTravel)}, 필수 값 빈 행 ${fmtN(S.cnt.blank)}, 상가업소번호 중복 ${fmtN(S.cnt.dup)}, 경계에 없는 행정동 ${fmtN(S.cnt.noDong)}</li>`);
  if (P) L.push(`<li><b>생활인구</b> ${fmtN(P.meta.rows)}행 — 값이 비거나 형식이 틀린 행 ${fmtN(P.cnt0.blank)}, 경계에 없는 행정동 코드 ${P.noDong.size}개(${fmtN(P.cnt0.noDongRows)}행: ${[...P.noDong.keys()].join(", ")})</li>`);
  if (M) L.push(`<li><b>박물관·미술관</b> ${fmtN(M.meta.rows)}행 중 서울 ${fmtN(M.di.length)}곳 사용 — 서울 밖 ${fmtN(M.cnt.outside)}, 좌표·이름 빈 행 ${fmtN(M.cnt.blank)}, 이름·좌표 같은 중복 ${fmtN(M.cnt.dup)}</li>`);
  if (T) L.push(`<li><b>대형점포·시장</b> ${fmtN(T.meta.rows)}행 중 ${fmtN(T.di.length)}곳 사용 — 영업 중 아님 ${fmtN(T.cnt.closed)}, 준대규모점포·구분 없음 ${fmtN(T.cnt.notLarge)}, 좌표·이름 빈 행 ${fmtN(T.cnt.blank)}, 이름·좌표 같은 중복 ${fmtN(T.cnt.dup)}, 서울 경계 밖 ${fmtN(T.cnt.outside)}</li>`);
  document.getElementById("excluded").innerHTML = L.length ? `<ul>${L.join("")}</ul>` : `<p class="note">아직 넣은 자료가 없습니다.</p>`;
}

// 세부 업종 목록 (상가 분류일 때만)
function fillSubs() {
  const sel = document.getElementById("c-sub"), cat = CATS.find((c) => c.id === UI.cat);
  if (cat.src !== "shop" || !DATA.shop) { sel.innerHTML = `<option value="-1">전체</option>`; sel.disabled = true; UI.sub = -1; return; }
  const k = CATS.indexOf(cat), S = DATA.shop, n = new Map();
  for (let i = 0; i < S.cat.length; i++) if (S.cat[i] === k) n.set(S.sub[i], (n.get(S.sub[i]) || 0) + 1);
  const opts = [...n.entries()].sort((a, b) => S.subs[a[0]].name.localeCompare(S.subs[b[0]].name, "ko"));
  if (!n.has(UI.sub)) UI.sub = -1;
  sel.innerHTML = `<option value="-1">전체</option>` + opts.map(([si, c]) => `<option value="${si}" ${si === UI.sub ? "selected" : ""}>${escH(S.subs[si].name)} (서울 ${fmtN(c)})</option>`).join("");
  sel.disabled = false;
}

function renderAll() {
  if (!document.getElementById("a1")) return;
  const A1 = renderA1(), A2 = renderA2(), A3 = renderA3(A1, A2);
  renderExplain(A1, A2, A3);
  renderExcluded();
  if (window.TRIP) TRIP.render();
  UI.color = ["dens", "count", "both"][UI.card - 1];
  ["a1", "a2", "a3"].forEach((id, i) => document.getElementById(id).classList.toggle("on", UI.card === i + 1));
  const cl = catLabel(), qs = [`🧍 지금 어디가<br>붐빌까?`, `${ICON[UI.cat]} ${escH(cl)}<br>많은 곳은?`, `🎯 둘 다인 곳은?<br><small>붐빔 + ${escH(cl)}</small>`];
  document.getElementById("qtabs").innerHTML = qs.map((q, i) => `<button type="button" data-card="${i + 1}" class="${UI.card === i + 1 ? "on" : ""}">${q}</button>`).join("");
  MAP.update(A1, A2, A3);
}
function onDataChanged() { fillSubs(); renderAll(); STEPS.status(); }

function buildControls() {
  const c = document.getElementById("controls");
  const ticks = ["0시", "6시", "12시", "18시", "23시"];
  c.innerHTML = `
    <span class="q">어디?</span>
    <div><select id="c-gu"><option value="">서울 전체</option>${DONG.gus.map((g) => `<option ${g === UI.gu ? "selected" : ""}>${g}</option>`).join("")}</select></div>
    <span class="q">무엇?</span>
    <div><div class="catbtns">${CATS.map((k) => `<button type="button" data-cat="${k.id}" class="${k.id === UI.cat ? "on" : ""}">${ICON[k.id]} ${k.label}</button>`).join("")}</div>
      <details><summary>더 보기 — 세부 업종으로 좁히기</summary><label>세부 업종 <select id="c-sub"></select></label></details></div>
    <span class="q">언제?</span>
    <div class="when"><span class="wkbtns"><button type="button" data-wk="0" class="on">평일</button> <button type="button" data-wk="1">주말</button></span>
      <span class="hourbox"><input type="range" id="c-hour" min="0" max="23" value="${UI.hour}"><span class="hourticks">${ticks.map((x) => `<span>${x}</span>`).join("")}</span></span>
      <b id="c-hour-t">${hourText(UI.hour)} (${UI.hour}시)</b></div>`;
  const on = (id, ev, fn) => document.getElementById(id).addEventListener(ev, fn);
  on("c-gu", "change", (e) => { UI.gu = e.target.value; renderAll(); MAP.fit(); });
  on("c-sub", "change", (e) => { UI.sub = +e.target.value; renderAll(); });
  on("c-hour", "input", (e) => { UI.hour = +e.target.value; document.getElementById("c-hour-t").textContent = `${hourText(UI.hour)} (${UI.hour}시)`; renderAll(); });
  c.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.cat) { UI.cat = b.dataset.cat; UI.sub = -1; c.querySelectorAll("[data-cat]").forEach((x) => x.classList.toggle("on", x === b)); fillSubs(); renderAll(); }
    if (b.dataset.wk) { UI.wk = +b.dataset.wk; c.querySelectorAll("[data-wk]").forEach((x) => x.classList.toggle("on", x === b)); renderAll(); }
  });
  // 지도 위 2D / 3D 버튼
  const tools = document.getElementById("maptools");
  const markVw = () => tools.querySelectorAll("[data-vw]").forEach((x) => x.classList.toggle("on", x.dataset.vw === UI.view));
  tools.addEventListener("click", (e) => { const b = e.target.closest("[data-vw]"); if (!b) return; UI.view = b.dataset.vw; markVw(); MAP.setView(); renderAll(); });
  markVw();
  // 질문 카드
  document.getElementById("qtabs").addEventListener("click", (e) => { const b = e.target.closest("[data-card]"); if (!b) return; UI.card = +b.dataset.card; renderAll(); });
  // 그래프의 막대·점, '둘 다 상위' 목록을 누르면 지도에서 그 동을 보여 줌
  document.querySelector("#explore .panel").addEventListener("click", (e) => {
    const g = e.target.closest("[data-di]"); if (!g) return;
    e.preventDefault(); MAP.focus(+g.dataset.di);
  });
  fillSubs();
}

// =====================================================================
// 6. 2D 지도 (MapLibre GL, 인터넷 없이 동작)
//    v7: 배경 = data/seoul_base.js (OpenStreetMap에서 서울만 잘라 간략화한 길·한강·공원·철도, 계획표 7장 v7 '② 중간')
// =====================================================================
// 배경 자료 풀기: 좌표는 1e-5도 정수 차이값 → 위경도. 묶음 키(분류)는 속성 c로 붙임
const BASE = (() => {
  const B = window.BASEMAP; if (!B) return null;
  const dec = (a) => { const o = []; let x = 0, y = 0; for (let i = 0; i < a.length; i += 2) { x += a[i]; y += a[i + 1]; o.push([x / 1e5, y / 1e5]); } return o; };
  const fc = (lay, poly) => ({ type: "FeatureCollection", features: Object.entries(B[lay] || {}).flatMap(([c, list]) => list.map((g) => ({ type: "Feature", properties: { c },
    geometry: poly ? { type: "MultiPolygon", coordinates: g.map((pl) => pl.map(dec)) } : { type: "LineString", coordinates: dec(g) } }))) });
  return { road: fc("road"), rail: fc("rail"), ww: fc("ww"), water: fc("water", true), green: fc("green", true) };
})();
// 철도 노선 색 (서울 지하철 노선도 색) — 키 = '노선|지하(1)'
const RAIL_COL = { 1: "#0052A4", 2: "#00A84D", 3: "#EF7C1C", 4: "#00A5DE", 5: "#996CAC", 6: "#CD7C2F", 7: "#747F00", 8: "#E6186C", 9: "#BDB092",
  신분당: "#D4003B", 경의: "#77C4A3", 중앙: "#77C4A3", 경춘: "#0C8E72", 수인: "#FABE00", 분당: "#FABE00", 공항: "#0090D2", 인천국제공항: "#0090D2", 우이신설: "#B0CE18", 신림: "#6789CA", 서해: "#8FC31F" };
// =====================================================================
const MAP = {
  map: null, ready: false, last: [null, null],
  PAL: { dens: ["#eff3ff", "#bdd7e7", "#6baed6", "#3182bd", "#08519c"], count: ["#feedde", "#fdbe85", "#fd8d3c", "#e6550d", "#a63603"] },
  init() {
    if (typeof maplibregl === "undefined") { document.getElementById("map").innerHTML = `<p class="msg err">지도 도구(MapLibre)를 불러오지 못했습니다. lib 폴더가 함께 있는지 확인해 주세요.</p>`; return; }
    this.map = new maplibregl.Map({
      container: "map", attributionControl: false, preserveDrawingBuffer: true, bounds: [[126.76, 37.41], [127.19, 37.72]], fitBoundsOptions: { padding: 10 },
      style: { version: 8, sources: { ...(BASE ? Object.fromEntries(Object.entries(BASE).map(([k, v]) => ["b_" + k, { type: "geojson", data: v, tolerance: 0.3 }])) : {}), dong: { type: "geojson", data: DONG.fc }, pts: { type: "geojson", data: { type: "FeatureCollection", features: [] } }, route: { type: "geojson", data: { type: "FeatureCollection", features: [] } }, bld: { type: "geojson", data: { type: "FeatureCollection", features: [] } } },
        layers: [
          { id: "bg", type: "background", paint: { "background-color": "#f2f1ec" } },
          ...(BASE ? [{ id: "b_green", type: "fill", source: "b_green", paint: { "fill-color": "#cfe3bf" } }] : []),
          { id: "fill", type: "fill", source: "dong", paint: { "fill-color": ["coalesce", ["get", "_c"], "#d9d9d9"], "fill-opacity": ["case", ["get", "_in"], BASE ? 0.8 : 0.9, 0.3] } },
          // 배경: 물은 동 색 위에(강·하천이 보이게), 길은 흰 선, 철도는 노선 색. 작은 길은 확대해야 나타남
          ...(BASE ? [
            { id: "b_water", type: "fill", source: "b_water", paint: { "fill-color": "#a7c8e3", "fill-opacity": 0.9 } },
            { id: "b_ww", type: "line", source: "b_ww", minzoom: 11, filter: ["==", ["get", "c"], "stream"], paint: { "line-color": "#8fb8dc", "line-width": 1 } },
            { id: "b_road", type: "line", source: "b_road", layout: { "line-cap": "round", "line-join": "round" },
              filter: ["step", ["zoom"], ["==", ["get", "c"], "m"], 10.5, ["in", ["get", "c"], ["literal", ["m", "p"]]], 12, ["in", ["get", "c"], ["literal", ["m", "p", "t"]]], 13.5, true],
              paint: { "line-color": ["match", ["get", "c"], "m", "#fff6d6", "#ffffff"], "line-opacity": ["match", ["get", "c"], "r", 0.65, 0.85],
                "line-width": ["interpolate", ["exponential", 1.6], ["zoom"], 10, ["match", ["get", "c"], "m", 1.6, "p", 1, 0.5], 14, ["match", ["get", "c"], "m", 4, "p", 3, "t", 2, 1.2], 17, ["match", ["get", "c"], "m", 12, "p", 9, "t", 6, 4]] } },
            { id: "b_rail", type: "line", source: "b_rail", minzoom: 10.5,
              paint: { "line-color": ["match", ["slice", ["get", "c"], 0, ["index-of", "|", ["get", "c"]]], ...Object.entries(RAIL_COL).flat(), "#8a8a8a"],
                "line-width": ["interpolate", ["linear"], ["zoom"], 11, 1, 15, 3], "line-opacity": 0.85 } },
          ] : []),
          { id: "line", type: "line", source: "dong", paint: { "line-color": "#777", "line-width": ["case", ["get", "_in"], 0.8, 0.3] } },
          // v7 2D: 같은 건물을 바닥 윤곽으로 옅게 (확대해야 보임, 동 색이 비치게)
          { id: "bld2", type: "fill", source: "bld", minzoom: 13,
            paint: { "fill-color": "#ffffff", "fill-opacity": ["interpolate", ["linear"], ["zoom"], 13, 0, 14.5, 0.5], "fill-outline-color": "#8c8c8c" } },
          // v7 3D: OpenStreetMap 건물 (고른 구만). 높이 근거가 없는 건물(10m 가정)은 더 옅게
          { id: "bld", type: "fill-extrusion", source: "bld", layout: { visibility: "none" },
            paint: { "fill-extrusion-color": ["match", ["get", "s"], 0, "#ebe8e2", "#d6d0c4"], "fill-extrusion-height": ["get", "h"], "fill-extrusion-opacity": 0.85 } },
          { id: "route", type: "line", source: "route", filter: ["==", ["geometry-type"], "LineString"], paint: { "line-color": "#1a6e3a", "line-width": 3, "line-dasharray": [2, 1] } },
          { id: "pts", type: "circle", source: "pts", paint: { "circle-radius": 2.6, "circle-color": "#333", "circle-opacity": 0.55, "circle-stroke-color": "#fff", "circle-stroke-width": 0.5 } },
        ] },
    });
    this.map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    this.map.addControl(new maplibregl.AttributionControl({ compact: true, customAttribution: "행정동 경계: 통계청 SGIS · vuski/admdongkor" + (BASE ? " · 배경 지도: © OpenStreetMap 기여자 (ODbL)" : "") }));
    this.map.on("load", () => { this.ready = true; this.setView(); this.update(...this.last); this.fit(); });
    this.map.on("click", "fill", (e) => {
      if (this.map.queryRenderedFeatures(e.point, { layers: ["pts"] }).length) return;
      this.popup(e.features[0].properties, e.lngLat);
    });
    this.map.on("click", "pts", (e) => {
      const p = e.features[0].properties;
      this.cur = { n: p.n, k: p.k, a: p.a, lon: +p.lon, lat: +p.lat, di: +p.di };
      if (this.pop) this.pop.remove();
      this.pop = new maplibregl.Popup().setLngLat(e.lngLat).setHTML(`<b>${escH(p.n)}</b><br>${escH(p.k)}<br><span class="dim">${escH(p.a)}</span><br>` +
        `<button type="button" class="add-trip">＋ 여행계획에 담기</button>`).addTo(this.map);
    });
    ["fill", "pts"].forEach((l) => { this.map.on("mouseenter", l, () => (this.map.getCanvas().style.cursor = "pointer")); this.map.on("mouseleave", l, () => (this.map.getCanvas().style.cursor = "")); });
  },
  popup(p, lngLat) {
    if (this.pop) this.pop.remove();
    this.pop = new maplibregl.Popup().setLngLat(lngLat).setHTML(`<b>${escH(p.gu)} ${escH(p.name)}</b><br>${p._t1}<br>${p._t2}`).addTo(this.map);
  },
  // 그래프에서 고른 동으로 이동하고 값 창을 띄움
  focus(di) {
    if (!this.ready) return;
    const d = DONG.list[di], f = DONG.fc.features[di];
    this.map.fitBounds([[d.bbox[0], d.bbox[1]], [d.bbox[2], d.bbox[3]]], { padding: 60, maxZoom: 14.5, duration: 500, pitch: this.map.getPitch(), bearing: this.map.getBearing() });
    this.popup(f.properties, [(d.bbox[0] + d.bbox[2]) / 2, (d.bbox[1] + d.bbox[3]) / 2]);
    document.getElementById("map").scrollIntoView({ behavior: "smooth", block: "nearest" });
  },
  // 2D ↔ 3D 전환 (v7, 계획표 6-2): 3D = 동 색·시설 점은 2D와 같고, 그 위에 고른 구의 OpenStreetMap 건물을 세움
  setView() {
    if (!this.ready) return;
    const is3 = UI.view === "3d";
    this.map.setLayoutProperty("bld", "visibility", is3 ? "visible" : "none");
    this.map.setLayoutProperty("bld2", "visibility", is3 ? "none" : "visible");
    this.loadBld();
    this.fit(is3 ? 55 : 0, is3 ? -20 : 0);
  },
  // 건물 파일(data/bld/<구>.js)은 구를 고를 때 그 구 것만 <script>로 읽음 (인터넷 없이도 됨). 2D는 바닥 윤곽, 3D는 높이
  bld: {}, bldGu: null, bldInfo: null,
  loadBld() {
    if (!this.ready) return;
    const gu = UI.gu;
    if (gu === this.bldGu) return;
    this.bldGu = gu;
    const show = () => { const B = this.bld[gu]; this.map.getSource("bld").setData(B ? B.fc : { type: "FeatureCollection", features: [] }); this.bldInfo = B || null; this.update(...this.last); };
    if (!gu || this.bld[gu]) return show();
    if (this.bld[gu] === null) return; // 읽는 중
    this.bld[gu] = null;
    const sc = document.createElement("script");
    sc.src = `data/bld/${gu}.js`;
    sc.onload = () => { if (this.bldGu === gu) show(); };
    sc.onerror = () => { delete this.bld[gu]; this.bldInfo = { err: true }; this.update(...this.last); };
    document.head.appendChild(sc);
  },
  fit(pitch = this.map.getPitch(), bearing = this.map.getBearing()) {
    if (!this.ready) return;
    const ds = DONG.list.filter((d) => inScope(d, UI.gu));
    const b = ds.reduce((a, d) => [Math.min(a[0], d.bbox[0]), Math.min(a[1], d.bbox[1]), Math.max(a[2], d.bbox[2]), Math.max(a[3], d.bbox[3])], [180, 90, -180, -90]);
    this.map.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding: 20, duration: 600, pitch, bearing });
  },
  // 동 이름(구를 골랐을 때) / 구 이름(서울 전체) — 범위가 바뀔 때만 다시 만듦
  labelPt(d) {
    const polys = d.geom.type === "Polygon" ? [d.geom.coordinates] : d.geom.coordinates;
    const ring = polys.map((pl) => pl[0]).sort((a, b) => ringArea(b) - ringArea(a))[0];
    let A = 0, cx = 0, cy = 0;
    for (let i = 0; i < ring.length - 1; i++) { const [x0, y0] = ring[i], [x1, y1] = ring[i + 1], f = x0 * y1 - x1 * y0; A += f; cx += (x0 + x1) * f; cy += (y0 + y1) * f; }
    const c = [cx / (3 * A), cy / (3 * A)];
    return A && inGeom(c[0], c[1], d.geom) ? c : [(d.bbox[0] + d.bbox[2]) / 2, (d.bbox[1] + d.bbox[3]) / 2];
  },
  labels() {
    if (this.labKey === UI.gu) return;
    this.labKey = UI.gu;
    (this.labs || []).forEach((m) => m.remove());
    const mk = (cls, text, ll) => { const el = document.createElement("div"); el.className = cls; el.textContent = text; return new maplibregl.Marker({ element: el }).setLngLat(ll).addTo(this.map); };
    if (UI.gu) this.labs = DONG.list.filter((d) => d.gu === UI.gu).map((d) => mk("dlabel", d.name, this.labelPt(d)));
    else this.labs = DONG.gus.map((g) => {
      const ds = DONG.list.filter((d) => d.gu === g); let a = 0, x = 0, y = 0;
      ds.forEach((d) => { const p = this.labelPt(d); a += d.area; x += p[0] * d.area; y += p[1] * d.area; });
      return mk("glabel", g, [x / a, y / a]);
    });
  },
  // 여행계획 경로: 담은 순서대로 선 + 번호 원
  setRoute(items) {
    if (!this.ready) return;
    // 번호는 지도 글꼴 없이 보이도록 HTML 표지로
    (this.marks || []).forEach((m) => m.remove());
    this.marks = items.map((s, i) => {
      const el = document.createElement("div"); el.className = "stop"; el.textContent = i + 1; el.title = s.n;
      return new maplibregl.Marker({ element: el }).setLngLat([s.lon, s.lat]).addTo(this.map);
    });
    const f = [];
    if (items.length > 1) f.push({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: items.map((s) => [s.lon, s.lat]) } });
    this.map.getSource("route").setData({ type: "FeatureCollection", features: f });
  },
  // 인쇄용: 지금 지도 화면을 그림으로
  // 지도가 숨은 탭에 있으면 ② 화면을 잠깐 화면 밖에 펼쳐 같은 크기로 찍는다 (숨은 채로 찍으면 크기가 틀어짐).
  // 동 이름·여행 번호는 HTML 글자라 지도 그림에 직접 그려 넣는다.
  // v7: 배경 지도가 무거워져서, 화면 밖에 펼친 뒤 다 그려질 때(idle)까지 기다렸다가 찍음 → shot에 두고 snapshot()이 꺼내 씀
  async snapshotAsync() {
    if (!this.ready) return null;
    const s2 = document.getElementById("step2"), hidden = !s2.classList.contains("on");
    if (hidden) s2.style.cssText = `display:block;position:absolute;left:-20000px;top:0;width:${document.querySelector("main").clientWidth - 32}px`;
    this.map.resize();
    await new Promise((r) => { const t = setTimeout(r, 8000); this.map.once("idle", () => { clearTimeout(t); r(); }); this.map.triggerRepaint(); });
    try { return this.shoot(); } finally { if (hidden) { s2.style.cssText = ""; this.map.resize(); } }
  },
  shot: null,
  snapshot() {
    if (this.shot) { const s = this.shot; this.shot = null; return s; }
    if (!this.ready) return null;
    const s2 = document.getElementById("step2"), hidden = !s2.classList.contains("on");
    if (hidden) { s2.style.cssText = `display:block;position:absolute;left:-20000px;top:0;width:${document.querySelector("main").clientWidth - 32}px`; this.map.resize(); }
    try { return this.shoot(); } finally { if (hidden) { s2.style.cssText = ""; this.map.resize(); } }
  },
  shoot() {
    this.map.redraw();
    try {
      const src = this.map.getCanvas(), dpr = src.width / src.clientWidth, c = document.createElement("canvas");
      c.width = src.width; c.height = src.height;
      const g = c.getContext("2d"); g.drawImage(src, 0, 0);
      g.textAlign = "center"; g.textBaseline = "middle";
      (this.labs || []).forEach((m) => {
        const el = m.getElement(), p = this.map.project(m.getLngLat()), x = p.x * dpr, y = p.y * dpr;
        if (x < 0 || y < 0 || x > c.width || y > c.height) return;
        g.font = `bold ${(el.className === "glabel" ? 13 : 12) * dpr}px "NanumSquareRound", "Malgun Gothic", sans-serif`;
        const w = g.measureText(el.textContent).width + 8 * dpr, h = 17 * dpr;
        g.fillStyle = "rgba(255,255,255,0.8)"; g.fillRect(x - w / 2, y - h / 2, w, h);
        g.fillStyle = "#111"; g.fillText(el.textContent, x, y + dpr);
      });
      (this.marks || []).forEach((m) => {
        const p = this.map.project(m.getLngLat()), x = p.x * dpr, y = p.y * dpr;
        g.beginPath(); g.arc(x, y, 11 * dpr, 0, Math.PI * 2); g.fillStyle = "#1a6e3a"; g.fill(); g.lineWidth = 2 * dpr; g.strokeStyle = "#fff"; g.stroke();
        g.fillStyle = "#fff"; g.font = `bold ${12 * dpr}px sans-serif`; g.fillText(m.getElement().textContent, x, y + dpr);
      });
      return c.toDataURL("image/png");
    } catch (e) { return null; }
  },
  // 범위 안 값으로 5단계(분위수) 구간
  breaks(vals) {
    const v = vals.filter((x) => x > 0).sort((a, b) => a - b);
    if (!v.length) return [];
    return [0.2, 0.4, 0.6, 0.8].map((q) => v[Math.min(v.length - 1, Math.floor(q * v.length))]);
  },
  update(A1, A2, A3) {
    this.last = [A1, A2, A3];
    if (!this.ready) return;
    this.loadBld(); // 3D에서 구가 바뀌면 그 구 건물로
    const dens = new Map(), cnt = new Map();
    if (A1) A1.rows.forEach((r) => dens.set(r.d.i, r));
    if (A2) A2.rows.forEach((r) => cnt.set(r.d.i, r.n));
    const both = new Set(A3 && UI.color === "both" ? A3.both.map((r) => r.d.i) : []);
    const useDens = UI.color !== "count", pal = this.PAL[useDens ? "dens" : "count"];
    const br = this.breaks(useDens ? [...dens.values()].map((r) => r.dens) : [...cnt.values()]);
    const cls = (v) => { let i = 0; while (i < br.length && v > br[i]) i++; return i; };
    DONG.fc.features.forEach((f) => {
      const d = DONG.list[f.id], p = f.properties, inn = inScope(d, UI.gu);
      p._in = inn;
      const r = dens.get(d.i), n = cnt.get(d.i);
      p._t1 = !A1 ? "인구: 생활인구 파일 필요" : r ? `<span class="plain">${plainDens(r.dens)}</span><br>밀집도 ${fmtN(r.dens)}명/km² (평균 ${fmtN(r.avg)}명, 면적 ${fmtN(d.area, 3)}km²)` : (inn ? "인구 자료 없음" : "");
      p._t2 = !A2 ? "" : n !== undefined ? `${escH(catLabel())} ${fmtN(n)}곳` : "";
      if (!inn) { p._c = "#e6e6e6"; return; }
      if (UI.color === "both") p._c = !r || n === undefined ? null : both.has(d.i) ? "#b03a2e" : "#f3ece9";
      else if (useDens) p._c = r ? pal[cls(r.dens)] : null;
      else p._c = n !== undefined ? (n === 0 ? "#ffffff" : pal[cls(n)]) : null;
    });
    this.map.getSource("dong").setData(DONG.fc);
    this.labels();
    // 점: 구를 골랐을 때만 (서울 전체는 점이 너무 많음)
    const feats = [];
    if (A2 && UI.gu) {
      const S = A2.S;
      for (const i of A2.pick) {
        const k = A2.cat.src === "shop" ? S.subs[S.sub[i]].name : A2.cat.src === "store" ? S.type[i] : "박물관·미술관";
        const props = { n: S.name[i], k, a: S.addr[i], lon: S.lon[i], lat: S.lat[i], di: S.di[i] };
        feats.push({ type: "Feature", properties: props, geometry: { type: "Point", coordinates: [S.lon[i], S.lat[i]] } });
      }
    }
    this.map.getSource("pts").setData({ type: "FeatureCollection", features: feats });
    // 범례
    const lab = (b, P) => (b.length ? P.map((_, i) => (i === 0 ? `~ ${fmtN(b[0])}` : i === P.length - 1 ? `${fmtN(b[b.length - 1])} ~` : `${fmtN(b[i - 1])} ~ ${fmtN(b[i])}`)) : []);
    const is3 = UI.view === "3d", dens3 = useDens, both2 = UI.color === "both";
    const bld2 = !is3 && UI.gu ? `<span class="brk"></span><span class="dim"><i style="background:#fff"></i>건물 윤곽 — 확대하면 보입니다${this.bldInfo && this.bldInfo.n ? ` (OpenStreetMap ${fmtN(this.bldInfo.n)}동, 실제보다 적음)` : ""}</span>` : "";
    const P = pal, labels = lab(br, P), BI = this.bldInfo;
    document.getElementById("legend").innerHTML =
      (both2 ? `<b>둘 다 상위인 동</b> <span><i style="background:#b03a2e"></i>붐빔도 ${escH(catLabel())}도 상위 ${A3 ? A3.K : "?"}위 안 (${both.size}곳)</span><span><i style="background:#f3ece9"></i>그 밖의 동</span>` :
      `<b>${dens3 ? "인구 밀집도 (명/km²)" : escH(catLabel()) + " 시설 수 (곳)"}</b> ` +
      labels.map((t, i) => `<span><i style="background:${P[i]}"></i>${t}</span>`).join("")) +
      (both2 ? "" : dens3 ? `<span><i style="background:#d9d9d9"></i>인구 자료 없음</span>` : `<span><i style="background:#fff"></i>0곳</span>`) +
      (UI.gu ? (A2 ? `<span><i class="dot"></i>${escH(catLabel())} 위치 (${fmtN(feats.length)}곳)</span>` : "") : `<span class="dim">구를 고르면 시설 위치 점이 보입니다</span>`) +
      (is3 ? `<span class="brk"></span><b>3D 건물</b> ` + (!UI.gu ? `<span class="dim">구를 고르면 그 구의 건물이 서 있습니다</span>` : BI && BI.err ? `<span class="dim">건물 파일(data/bld/${escH(UI.gu)}.js)을 읽지 못했습니다</span>` : !BI ? `<span class="dim">건물을 읽는 중…</span>` :
        `<span><i style="background:#d6d0c4"></i>높이 자료 있음 (${fmtN(BI.known)}동)</span><span><i style="background:#ebe8e2"></i>높이 자료 없어 10m로 가정 (${fmtN(BI.n - BI.known)}동)</span><span class="dim">확대하면 건물이 잘 보입니다. OpenStreetMap 건물 ${fmtN(BI.n)}동 — 실제보다 적고 높이는 그림일 뿐 분석에 쓰지 않음</span>`) : "") +
      bld2 +
      (BASE ? `<span class="brk"></span><span class="dim">배경: <i style="background:#a7c8e3"></i>강·하천 <i style="background:#cfe3bf"></i>공원·산 · 흰 선 = 길(확대하면 동네 길까지) · 색 선 = 지하철·철도 (© OpenStreetMap 기여자)</span>` : "");
  },
};

// 건물 파일 data/bld/<구>.js가 부름: h 높이(m), s 높이 근거(0 = 10m 가정), g 고리(1e-6도 정수 차이값, 건물끼리 이어서 누적)
window.BLD_ADD = (gu, D) => {
  let x = 0, y = 0, known = 0;
  const features = D.g.map((rings, k) => {
    if (D.s[k]) known++;
    return { type: "Feature", properties: { h: D.h[k], s: D.s[k] }, geometry: { type: "Polygon", coordinates: rings.map((a) => { const o = []; for (let i = 0; i < a.length; i += 2) { x += a[i]; y += a[i + 1]; o.push([x / 1e6, y / 1e6]); } return o; }) } };
  });
  MAP.bld[gu] = { fc: { type: "FeatureCollection", features }, n: features.length, known };
};
document.addEventListener("DOMContentLoaded", () => { buildControls(); MAP.init(); renderAll(); });

// =====================================================================
// 7. 단계 탭 (① 자료 넣기 → ② 둘러보기 → ③ 여행계획 → ④ 보고서 저장)
// =====================================================================
const STEPS = {
  cur: 1,
  show(n, scroll = true) {
    this.cur = n;
    document.querySelectorAll(".step").forEach((s) => s.classList.toggle("on", s.id === "step" + n));
    document.querySelectorAll("#stepnav [data-step]").forEach((b) => b.classList.toggle("on", +b.dataset.step === n));
    if (scroll) window.scrollTo({ top: document.getElementById("stepnav").offsetTop - 4 }); // 처음 열 때는 제목이 보이게
    // 숨겨져 있던 지도는 보일 때 크기를 다시 잡아야 함
    if (n === 2 && MAP.map) requestAnimationFrame(() => { MAP.map.resize(); if (!this.fitted) { MAP.fit(); this.fitted = true; } });
    if (n === 3 && window.TRIP) TRIP.render();
  },
  // v7: 탭을 누를 때 — 캐리어가 지나가는 사이에 화면을 바꿈 (약 1초). 동작 줄이기 설정이면 바로 바꿈
  busy: false,
  go(n) {
    // 연출 중에 다른 탭을 누르면 마지막에 누른 탭으로 감
    if (this.busy) { this.want = n; document.querySelectorAll("#stepnav [data-step]").forEach((b) => b.classList.toggle("on", +b.dataset.step === n)); return; }
    if (n === this.cur) return;
    const fx = document.getElementById("trip-fx");
    if (!fx || matchMedia("(prefers-reduced-motion: reduce)").matches) return this.show(n);
    this.busy = true; this.want = n;
    const dir = n > this.cur ? 1 : -1, old = document.getElementById("step" + this.cur), main = document.querySelector("main");
    main.style.setProperty("--dx", dir);
    document.querySelectorAll("#stepnav [data-step]").forEach((b) => b.classList.toggle("on", +b.dataset.step === n));
    const lab = document.querySelector(`#stepnav [data-step="${n}"]`), nm = document.getElementById("trip-fx-name");
    if (nm && lab) nm.textContent = lab.textContent.replace(/\d+$/, "").trim();
    fx.className = ""; void fx.offsetWidth; // 연출을 처음부터 다시
    fx.className = "run " + (dir > 0 ? "fwd" : "back");
    if (old) old.classList.add("leave");
    setTimeout(() => {
      if (old) old.classList.remove("leave");
      n = this.want; this.show(n);
      const nw = document.getElementById("step" + n);
      nw.classList.add("enter");
      requestAnimationFrame(() => requestAnimationFrame(() => nw.classList.remove("enter")));
    }, 640);
    setTimeout(() => { fx.className = ""; this.busy = false; if (this.want !== this.cur) this.show(this.want); }, 1280);
  },
  status() {
    const names = { shop: "상가", pop: "생활인구", museum: "박물관·미술관", store: "대형점포·시장" };
    const have = Object.keys(names).filter((k) => DATA[k]);
    const el = document.getElementById("load-status"); if (!el) return;
    el.innerHTML = have.length === 4
      ? `<span class="ok">✓ 자료 4개를 모두 넣었습니다.</span> 이제 <button type="button" class="bigbtn go-step" data-step="2">② 둘러보기로 →</button>`
      : `넣은 자료 <b>${have.length} / 4</b>${have.length ? ` (${have.map((k) => names[k]).join(", ")})` : ""} — 아직 넣지 않은 것: ${Object.keys(names).filter((k) => !DATA[k]).map((k) => names[k]).join(", ")}`;
  },
};
document.addEventListener("click", (e) => {
  const b = e.target.closest("#stepnav [data-step], .go-step"); if (!b) return;
  STEPS.go(+b.dataset.step);
});
document.addEventListener("DOMContentLoaded", () => { STEPS.show(1, false); STEPS.status(); });
