// v9: 놀이터 — 하루 재생(타임랩스), 그려서 맞히기, 탐험 미션, 동네 대결, 동네 도감, 여행 성향 테스트.
// 모두 이미 계산된 분석 함수(analysis1·2·3)와 넣은 자료만 씀. 숫자의 뜻은 ② 둘러보기와 같음.
"use strict";
(() => {
  const $ = (s) => document.querySelector(s);
  const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const FXu = (id) => window.FX && FX.unlock(id);
  const boom = (el, n = 36) => { if (!window.FX || !el) return; const r = el.getBoundingClientRect(); FX.confetti(r.left + r.width / 2, r.top + r.height / 2, n); };
  const pick = (a) => a[(Math.random() * a.length) | 0];
  const store = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify(v)); } catch { return null; } };
  const wkT = (wk) => (wk ? "주말" : "평일");
  const densAt = (di, h, wk) => { const P = DATA.pop; if (!P) return null; const d = DONG.list[di], j = (di * 24 + h) * 2 + wk; return P.cnt[j] ? P.sum[j] / P.cnt[j] / d.area : null; };
  const catsWithData = () => CATS.filter((c) => DATA[c.src]);
  const dongOpts = (sel) => DONG.gus.map((g) => `<optgroup label="${g}">${DONG.list.filter((d) => d.gu === g).sort((a, b) => a.name.localeCompare(b.name, "ko"))
    .map((d) => `<option value="${d.i}" ${d.i === sel ? "selected" : ""}>${escH(d.name)}</option>`).join("")}</optgroup>`).join("");

  window.FX && FX.addMissions([
    { id: "play", ico: "⏯️", c: "#2f6f8f", name: "타임랩스", hint: "② 하루 재생을 끝까지 보기" },
    { id: "draw", ico: "✏️", c: "#b8860b", name: "예언가", hint: "그려서 맞히기 80점 이상" },
    { id: "mission", ico: "🎯", c: "#b03a2e", name: "탐험 대장", hint: "탐험 미션 3개 성공" },
    { id: "vs", ico: "⚔️", c: "#24364a", name: "승부사", hint: "동네 대결 한 판 하기" },
    { id: "dex", ico: "📇", c: "#1a6e3a", name: "수집가", hint: "동네 도감 10장 모으기" },
    { id: "type", ico: "🧭", c: "#c4561f", name: "나를 알기", hint: "여행 성향 테스트 하기" },
    { id: "road", ico: "🛣️", c: "#4b3f8f", name: "길 찾기", hint: "③에서 도로망 거리 켜 보기" },
    { id: "sim", ico: "🚶", c: "#1a6e3a", name: "하루 체험", hint: "③ 하루 시뮬레이션 끝까지 보기" },
  ]);

  // 위쪽 조작판을 사람이 누른 것처럼 바꿈 (기존 처리를 그대로 탐)
  function applyFilters(f) {
    if (f.gu !== undefined) { const s = $("#c-gu"); if (s.value !== f.gu) { s.value = f.gu; s.dispatchEvent(new Event("change")); } }
    if (f.cat) $(`#controls [data-cat="${f.cat}"]`)?.click();
    if (f.wk !== undefined) $(`#controls [data-wk="${f.wk}"]`)?.click();
    if (f.hour !== undefined) { const r = $("#c-hour"); r.value = f.hour; r.dispatchEvent(new Event("input")); }
    if (f.card) $(`#qtabs [data-card="${f.card}"]`)?.click();
  }

  // ===================================================================
  // 1. 하루 재생 (타임랩스): 0시 → 23시 자동으로 넘기며 지도 색이 바뀜
  // ===================================================================
  const PLAY = { t: 0, n: 0 };
  function playStop(done) {
    clearInterval(PLAY.t); PLAY.t = 0;
    const b = $("#fx-play"); if (b) { b.textContent = "▶ 하루 재생"; b.classList.remove("on"); }
    $(".fx-mapclock")?.classList.remove("on");
    if (done) FXu("play");
  }
  function playStart() {
    if (PLAY.t) return playStop(false);
    const b = $("#fx-play"); b.textContent = "⏸ 멈춤"; b.classList.add("on");
    const clk = $(".fx-mapclock"); clk.classList.add("on");
    PLAY.n = 0;
    const step = () => {
      const h = (UI.hour + 1) % 24, r = $("#c-hour");
      r.value = h; r.dispatchEvent(new Event("input"));
      clk.innerHTML = `<b>${String(h).padStart(2, "0")}:00</b><span>${hourText(h)} · ${wkT(UI.wk)}</span>`;
      if (++PLAY.n >= 24) playStop(true);
    };
    clk.innerHTML = `<b>${String(UI.hour).padStart(2, "0")}:00</b><span>${hourText(UI.hour)} · ${wkT(UI.wk)}</span>`;
    PLAY.t = setInterval(step, calm() ? 1200 : 750);
  }

  // ===================================================================
  // 2. 놀이터 틀
  // ===================================================================
  const TABS = [["mis", "🎯 탐험 미션"], ["draw", "✏️ 그려서 맞히기"], ["vs", "⚔️ 동네 대결"], ["dex", "📇 동네 도감"], ["type", "🧭 성향 테스트"]];
  let tab = "mis";
  function showTab(t, scroll) {
    tab = t;
    document.querySelectorAll("#fx-play-tabs [data-pt]").forEach((b) => b.classList.toggle("on", b.dataset.pt === t));
    document.querySelectorAll("#fx-playground .fx-pane").forEach((p) => p.classList.toggle("on", p.id === "fx-p-" + t));
    ({ mis: renderMis, draw: renderDraw, vs: renderVs, dex: renderDex, type: renderType })[t]();
    if (scroll) $("#fx-playground").scrollIntoView({ behavior: calm() ? "auto" : "smooth", block: "start" });
  }
  const need = (what) => `<p class="lock">🔒 ${what} 파일을 넣으면 열려요. (① 자료 넣기)</p>`;

  // ===================================================================
  // 3. 탐험 미션: 조건에 맞는 동을 직접 찾아 지도에서 제출
  // ===================================================================
  const MIS = { cur: null, ok: 0, last: null };
  function makeMission() {
    const cats = catsWithData(), P = !!DATA.pop, T = [];
    if (P) T.push("busy", "quiet");
    if (cats.length) T.push("most");
    if (P && cats.length) T.push("hidden", "both");
    if (!T.length) return null;
    for (let tries = 0; tries < 30; tries++) {
      const type = pick(T), gu = pick(DONG.gus), wk = Math.random() < 0.5 ? 0 : 1, hour = pick([9, 12, 14, 18, 21]), cat = cats.length ? pick(cats) : null;
      const when = `${wkT(wk)} ${hourText(hour)}`, c = cat ? `${ICON[cat.id]} ${cat.label}` : "";
      const A1 = P ? analysis1(gu, hour, wk) : null, A2 = cat ? analysis2(gu, cat.id, -1) : null;
      let ans = [], text = "", card = 1;
      if (type === "busy" && A1.rows.length > 3) { ans = [A1.rows[0]]; text = `<b>${gu}</b>에서 <b>${when}</b>에 사람이 가장 <b>붐비는</b> 동을 찾아라!`; }
      if (type === "quiet" && A1.rows.length > 3) { ans = [A1.rows[A1.rows.length - 1]]; text = `<b>${gu}</b>에서 <b>${when}</b>에 인구 밀집도가 가장 <b>낮은</b> 동을 찾아라! <span class="dim">(그래프 맨 아래)</span>`; }
      if (type === "most" && A2.rows[0] && A2.rows[0].n > 0) { const mx = A2.rows[0].n; ans = A2.rows.filter((r) => r.n === mx); text = `<b>${gu}</b>에서 <b>${c}</b> 시설이 가장 <b>많은</b> 동을 찾아라!`; card = 2; }
      if (type === "hidden" || type === "both") {
        const A3 = analysis3(A1, A2); if (!A3 || A3.N < 6) continue;
        if (type === "both") { ans = A3.both; text = `<b>${gu}</b>에서 <b>${when}</b>에 붐비면서 <b>${c}</b> 시설도 많은 동(둘 다 상위 ${A3.K}위 안)을 아무 곳이나 찾아라!`; }
        else { ans = A3.rows.filter((r) => r.rd > A3.N / 2 && r.rn <= A3.K); text = `<b>숨은 명소 찾기</b> — <b>${gu}</b>에서 <b>${when}</b>에 밀집도는 <b>하위 절반</b>인데 <b>${c}</b> 시설은 <b>상위 ${A3.K}위 안</b>인 동을 찾아라!`; }
        card = 3;
      }
      if (!ans.length || ans.length > 6) continue;
      return { type, gu, wk, hour, cat: cat && cat.id, card, text, ans: new Set(ans.map((r) => r.d.i)), A1, A2 };
    }
    return null;
  }
  function misExplain(m, di) {
    const bits = [];
    if (m.A1) { const i = m.A1.rows.findIndex((r) => r.d.i === di); if (i >= 0) bits.push(`밀집도 ${i + 1}위/${m.A1.rows.length} (${fmtN(m.A1.rows[i].dens)}명/km²)`); }
    if (m.A2) { const i = m.A2.rows.findIndex((r) => r.d.i === di); if (i >= 0) bits.push(`${CATS.find((c) => c.id === m.cat).label} 시설 ${fmtN(m.A2.rows[i].n)}곳`); }
    return bits.join(" · ");
  }
  function renderMis() {
    const box = $("#fx-p-mis"); if (!box) return;
    if (!DATA.pop && !catsWithData().length) { box.innerHTML = need("생활인구나 시설"); return; }
    if (!MIS.cur) MIS.cur = makeMission();
    const m = MIS.cur;
    if (!m) { box.innerHTML = `<p class="lock">미션을 만들 수 없어요. 자료를 더 넣어 보세요.</p>`; return; }
    box.innerHTML = `<div class="fx-mis-card"><div class="fx-mis-no">MISSION · 성공 ${MIS.ok}</div><p class="fx-mis-q">${m.text}</p>
      <p class="fx-mis-how">어떻게? 위의 <b>어디·무엇·언제</b>를 맞추고 그래프·지도를 살펴본 뒤, 지도에서 동을 누르면 뜨는 창의 <b>[🎯 정답으로 제출]</b>을 누르세요.</p>
      <div class="fx-row"><button type="button" class="go" data-mis="hint">💡 조건 맞춰 주기</button><button type="button" class="ghost" data-mis="new">🔄 다른 미션</button></div>
      <div class="fx-mis-res">${MIS.last || ""}</div></div>`;
  }
  function submitMis(di) {
    const m = MIS.cur; if (!m) return;
    const d = DONG.list[di], ex = misExplain(m, di);
    if (m.ans.has(di)) {
      MIS.ok++; store("kyk-mis-v9", MIS.ok);
      const others = [...m.ans].filter((x) => x !== di).map((x) => DONG.list[x].name);
      MIS.last = `<p class="ok">🎉 성공! <b>${escH(d.name)}</b> — ${ex}${others.length ? `<br><span class="dim">다른 정답: ${others.map(escH).join(", ")}</span>` : ""}</p>`;
      MIS.cur = makeMission();
      if (MIS.ok >= 3) FXu("mission");
      showTab("mis"); boom($("#fx-p-mis .fx-mis-card"), 60);
    } else {
      MIS.last = `<p class="no">😅 아쉬워요! <b>${escH(d.name)}</b>${d.gu !== m.gu ? ` (${d.gu} — 미션은 ${m.gu}!)` : ""}${ex ? ` — ${ex}` : ""}. 다시 찾아봐요!</p>`;
      showTab("mis");
    }
    if (MAP.pop) MAP.pop.remove();
  }

  // ===================================================================
  // 4. 그려서 맞히기: 한 동의 24시간 붐빔 곡선을 먼저 그리고, 진짜와 비교
  // ===================================================================
  const DR = { di: null, g: new Array(24).fill(null), shown: false, wk: 0 };
  const DW = 560, DH = 260, DL = 44, DRt = 12, DT = 18, DB = 30;
  const dx = (h) => DL + (h * (DW - DL - DRt)) / 23, dyv = (v, mx) => DT + (1 - v / mx) * (DH - DT - DB);
  function realCurve() { return Array.from({ length: 24 }, (_, h) => densAt(DR.di, h, DR.wk)); }
  function drawSvg() {
    const real = realCurve(), mx = niceMax(Math.max(...real.filter((v) => v !== null), 1) * 1.05);
    let s = `<svg viewBox="0 0 ${DW} ${DH}" class="chart fx-drawsvg" id="fx-dsvg">`;
    for (let k = 0; k <= 4; k++) { const y = dyv((mx * k) / 4, mx); s += `<line x1="${DL}" x2="${DW - DRt}" y1="${y}" y2="${y}" class="grid"/>`; if (DR.shown) s += `<text x="${DL - 4}" y="${y + 3}" text-anchor="end" class="tk">${fmtN((mx * k) / 4)}</text>`; }
    for (let h = 0; h < 24; h += 3) s += `<text x="${dx(h)}" y="${DH - 10}" text-anchor="middle" class="tk">${h}시</text>`;
    if (!DR.shown) s += `<text x="${DL + 4}" y="${DT + 10}" class="ax">↑ 붐빔</text><rect x="${DL}" y="${DT}" width="${DW - DL - DRt}" height="${DH - DT - DB}" fill="transparent" class="fx-pad"/>`;
    s += `<g id="fx-guess">${guessSvg(mx)}</g>`;
    if (DR.shown) {
      const rp = real.map((v, h) => (v === null ? null : `${dx(h).toFixed(1)},${dyv(v, mx).toFixed(1)}`)).filter(Boolean);
      s += `<polyline points="${rp.join(" ")}" pathLength="1" class="fx-real" fill="none" stroke="#2f6f8f" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>`;
    }
    return s + `</svg>`;
  }
  function guessSvg(mx) {
    const gp = DR.g.map((v, h) => (v === null ? null : [dx(h).toFixed(1), dyv(v * mx, mx).toFixed(1)]));
    let s = "", seg = []; const segs = [];
    gp.forEach((p) => { if (p) seg.push(p.join(",")); else if (seg.length) { segs.push(seg); seg = []; } }); if (seg.length) segs.push(seg);
    segs.forEach((sg) => { s += `<polyline points="${sg.join(" ")}" fill="none" stroke="#e8743b" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`; });
    gp.forEach((p) => { if (p) s += `<circle cx="${p[0]}" cy="${p[1]}" r="3" fill="#e8743b"/>`; });
    return s;
  }
  function renderDraw() {
    const box = $("#fx-p-draw"); if (!box) return;
    if (!DATA.pop) { box.innerHTML = need("생활인구"); return; }
    if (DR.di === null) { const L = DONG.list.filter((d) => !UI.gu || d.gu === UI.gu); DR.di = pick(L).i; DR.wk = UI.wk; }
    const d = DONG.list[DR.di], filled = DR.g.filter((v) => v !== null).length;
    box.innerHTML = `<div class="fx-draw-head"><label>동 고르기 <select id="fx-d-dong">${dongOpts(DR.di)}</select></label>
        <span class="wkbtns"><button type="button" data-dwk="0" class="${DR.wk ? "" : "on"}">평일</button> <button type="button" data-dwk="1" class="${DR.wk ? "on" : ""}">주말</button></span>
        <button type="button" class="ghost" data-dr="rand">🎲 아무 동이나</button></div>
      <p class="fx-mis-q"><b>${escH(d.gu)} ${escH(d.name)}</b>은 ${wkT(DR.wk)} 하루 동안 언제 붐빌까? <span class="dim">마우스(손가락)로 쭉 그려 보세요 — 위로 갈수록 붐빔</span></p>
      ${drawSvg()}
      <div class="fx-row">${DR.shown ? `<button type="button" class="go" data-dr="again">✏️ 다시 그리기</button><button type="button" class="ghost" data-dr="rand">🎲 다른 동</button>`
        : `<button type="button" class="go" data-dr="show" ${filled < 8 ? "disabled" : ""}>정답 보기 (${filled}/24시간 그림)</button><button type="button" class="ghost" data-dr="clear">지우기</button>`}</div>
      <div class="fx-draw-res">${DR.shown ? DR.res : ""}</div>`;
    if (!DR.shown) bindPad();
  }
  function bindPad() {
    const svg = $("#fx-dsvg"); if (!svg) return;
    const real = realCurve(), mx = niceMax(Math.max(...real.filter((v) => v !== null), 1) * 1.05);
    let on = false, lastH = null;
    const at = (e) => {
      const r = svg.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * DW, y = ((e.clientY - r.top) / r.height) * DH;
      const h = Math.max(0, Math.min(23, Math.round(((x - DL) / (DW - DL - DRt)) * 23))), v = Math.max(0, Math.min(1, 1 - (y - DT) / (DH - DT - DB)));
      // 빨리 그어서 건너뛴 시간은 사이를 이어 채움
      if (lastH !== null && Math.abs(h - lastH) > 1) { const a = DR.g[lastH]; for (let k = Math.min(h, lastH) + 1; k < Math.max(h, lastH); k++) DR.g[k] = a + ((v - a) * (k - lastH)) / (h - lastH); }
      DR.g[h] = v; lastH = h;
      svg.querySelector("#fx-guess").innerHTML = guessSvg(mx);
      const b = $('#fx-p-draw [data-dr="show"]'), n = DR.g.filter((x) => x !== null).length;
      if (b) { b.disabled = n < 8; b.textContent = `정답 보기 (${n}/24시간 그림)`; }
    };
    svg.addEventListener("pointerdown", (e) => { on = true; lastH = null; try { svg.setPointerCapture(e.pointerId); } catch { /* */ } at(e); e.preventDefault(); });
    svg.addEventListener("pointermove", (e) => { if (on) at(e); });
    svg.addEventListener("pointerup", () => { on = false; });
    svg.addEventListener("pointercancel", () => { on = false; });
  }
  function revealDraw() {
    const real = realCurve(); if (real.every((v) => v === null)) { DR.shown = true; DR.res = `<p class="no">이 동은 인구 자료가 없어요 (행정동이 바뀐 동). 다른 동을 골라 주세요.</p>`; return renderDraw(); }
    // 안 그린 시간은 양옆을 이어 채움
    const g = DR.g.slice(), known = g.map((v, h) => (v === null ? -1 : h)).filter((h) => h >= 0);
    for (let h = 0; h < 24; h++) if (g[h] === null) {
      const a = [...known].reverse().find((k) => k < h), b = known.find((k) => k > h);
      g[h] = a === undefined ? g[b] : b === undefined ? g[a] : g[a] + ((g[b] - g[a]) * (h - a)) / (b - a);
    }
    DR.g = g;
    const mx = niceMax(Math.max(...real.filter((v) => v !== null), 1) * 1.05), rmax = Math.max(...real.filter((v) => v !== null));
    let err = 0, n = 0; real.forEach((v, h) => { if (v !== null) { err += Math.abs(g[h] * mx - v); n++; } });
    const score = Math.max(0, Math.round(100 * (1 - err / n / rmax)));
    const gPeak = g.indexOf(Math.max(...g)), rPeak = real.indexOf(rmax), rLow = real.indexOf(Math.min(...real.filter((v) => v !== null)));
    const peakOk = Math.abs(gPeak - rPeak) <= 1;
    DR.shown = true;
    DR.res = `<div class="fx-score"><b>${score}</b>점</div>
      <p>${score >= 80 ? "🔮 예언가 수준이에요!" : score >= 60 ? "👍 꽤 비슷해요!" : "🤔 생각과 많이 다르죠? 그래서 자료를 봐야 해요!"}
      진짜로 가장 붐비는 때는 <b>${rPeak}시</b>(${fmtN(rmax)}명/km²), 가장 한산한 때는 <b>${rLow}시</b>예요.
      ${peakOk ? "붐비는 시각도 맞혔어요! 🎯" : `그린 곡선은 ${gPeak}시를 가장 높게 봤어요.`}</p>
      <p class="src">파란 선 = 진짜 (${SRC.pop}, 2026년 7월 ${wkT(DR.wk)} 평균 ÷ 면적) · 주황 선 = 내가 그린 것. 점수 = 100 × (1 − 시간별 차이의 평균 ÷ 최댓값).</p>`;
    renderDraw();
    if (score >= 80) { FXu("draw"); boom($("#fx-p-draw .fx-score"), 60); }
  }

  // ===================================================================
  // 5. 동네 대결: 두 동을 같은 기준으로 비교 (놀이일 뿐, 좋은 동네라는 뜻 아님)
  // ===================================================================
  const VS = { a: null, b: null, t: [] };
  function renderVs() {
    const box = $("#fx-p-vs"); if (!box) return;
    if (!DATA.pop && !catsWithData().length) { box.innerHTML = need("생활인구나 시설"); return; }
    const slot = (k) => `<div class="fx-vs-slot"><select data-vs="${k}"><option value="">— 동 고르기 —</option>${dongOpts(VS[k])}</select>
      <div class="fx-vs-name">${VS[k] === null ? "?" : escH(DONG.list[VS[k]].name)}</div><div class="dim">${VS[k] === null ? "지도에서 동을 눌러 [⚔️ 대결에 올리기]도 돼요" : escH(DONG.list[VS[k]].gu)}</div></div>`;
    box.innerHTML = `<div class="fx-vs">${slot("a")}<div class="fx-vs-mid">VS</div>${slot("b")}</div>
      <div class="fx-row" style="justify-content:center"><button type="button" class="go" data-vsgo ${VS.a === null || VS.b === null || VS.a === VS.b ? "disabled" : ""}>⚔️ 대결 시작!</button></div>
      <div class="fx-vs-rounds"></div>`;
  }
  function vsRounds() {
    const a = VS.a, b = VS.b, R = [], wk = UI.wk, h = UI.hour;
    if (DATA.pop) {
      const va = densAt(a, h, wk), vb = densAt(b, h, wk);
      if (va !== null && vb !== null) R.push({ t: `🧍 ${wkT(wk)} ${h}시 한산함`, va, vb, low: true, u: "명/km²" });
      const q = (di) => { const x = quietHour(DONG.list[di], wk); return x ? x.dens : null; };
      const qa = q(a), qb = q(b); if (qa !== null && qb !== null) R.push({ t: "😌 9~21시 중 가장 한산할 때", va: qa, vb: qb, low: true, u: "명/km²" });
    }
    const cnt = (catId, di) => { const A = analysis2(DONG.list[di].gu, catId, -1); return A.rows.find((r) => r.d.i === di).n; };
    for (const c of catsWithData()) if (c.id === UI.cat || (c.id === "museum" && UI.cat !== "museum"))
      R.push({ t: `${ICON[c.id]} ${c.label} 시설 수`, va: cnt(c.id, a), vb: cnt(c.id, b), low: false, u: "곳" });
    return R;
  }
  function playVs() {
    VS.t.forEach(clearTimeout); VS.t = [];
    const box = $("#fx-p-vs .fx-vs-rounds"), R = vsRounds(), A = DONG.list[VS.a], B = DONG.list[VS.b];
    if (!R.length) { box.innerHTML = `<p class="lock">비교할 자료가 없어요 (인구 자료가 없는 동일 수 있어요).</p>`; return; }
    box.innerHTML = ""; let sa = 0, sb = 0;
    R.forEach((r, i) => VS.t.push(setTimeout(() => {
      const mx = Math.max(r.va, r.vb, 1e-9), win = r.va === r.vb ? 0 : (r.low ? r.va < r.vb : r.va > r.vb) ? 1 : 2;
      if (win === 1) sa++; if (win === 2) sb++;
      box.insertAdjacentHTML("beforeend", `<div class="fx-round"><div class="fx-rt">${i + 1}라운드 · ${r.t} <span class="dim">(${r.low ? "낮을수록" : "많을수록"} 승)</span></div>
        <div class="fx-rbar l ${win === 1 ? "win" : ""}"><i style="--w:${(r.va / mx) * 100}%"></i><span>${win === 1 ? "★ " : ""}${fmtN(r.va)}${r.u}</span></div>
        <div class="fx-rbar r ${win === 2 ? "win" : ""}"><i style="--w:${(r.vb / mx) * 100}%"></i><span>${fmtN(r.vb)}${r.u}${win === 2 ? " ★" : ""}</span></div></div>`);
      if (i === R.length - 1) VS.t.push(setTimeout(() => {
        const w = sa === sb ? null : sa > sb ? A : B;
        box.insertAdjacentHTML("beforeend", `<div class="fx-vs-final">${w ? `🏆 <b>${escH(w.name)}</b> 승! (${Math.max(sa, sb)} : ${Math.min(sa, sb)})` : `🤝 무승부! (${sa} : ${sb})`}
          <p class="src">지금 고른 시간대·분류 기준으로 센 놀이예요. 이긴 동이 더 좋은 동네라는 뜻은 아니에요 (시설 수는 등록 기록 수, 인구는 내국인 추정값).</p></div>`);
        boom(box.lastElementChild, 70); FXu("vs");
      }, 700));
    }, calm() ? 0 : i * 800)));
  }

  // ===================================================================
  // 6. 동네 도감: 지도에서 누른 동이 카드로 모임
  // ===================================================================
  const DEX = new Set(store("kyk-dex-v9") || []);
  let dexGu = null, rankCache = { key: "", m: null };
  function collect(di) {
    const code = DONG.list[di].code; if (DEX.has(code)) return false;
    DEX.add(code); store("kyk-dex-v9", [...DEX]); dexGu = DONG.list[di].gu; // 방금 모은 구를 보여 줌
    if (DEX.size >= 10) FXu("dex");
    const b = $('#fx-play-tabs [data-pt="dex"]'); if (b) { b.querySelector("em").textContent = DEX.size; b.classList.remove("fx-ping"); void b.offsetWidth; b.classList.add("fx-ping"); }
    if (tab === "dex") renderDex();
    return true;
  }
  window.FXPLAY = { collect: (di) => collect(di) }; // v10 버스에서 지나간 동을 도감에 넣을 때 씀
  function ranks() {
    const key = CATS.map((c) => (DATA[c.src] ? c.src + (DATA[c.src].di?.length || 0) : "-")).join("|");
    if (rankCache.key === key) return rankCache.m;
    const m = {};
    for (const c of catsWithData()) {
      const rows = analysis2("", c.id, -1).rows, pos = new Map(); rows.forEach((r, i) => pos.set(r.d.i, { i, n: r.n }));
      m[c.id] = { pos, N: rows.length };
    }
    rankCache = { key, m }; return m;
  }
  function spark(di) {
    const v = Array.from({ length: 24 }, (_, h) => densAt(di, h, UI.wk)); if (v.every((x) => x === null)) return "";
    const mx = Math.max(...v.filter((x) => x !== null)), pk = v.indexOf(mx);
    const pts = v.map((x, h) => (x === null ? null : `${(h * 100) / 23},${30 - (x / mx) * 26}`)).filter(Boolean).join(" ");
    return `<svg viewBox="-2 0 104 34" class="fx-spark"><polyline points="${pts}" fill="none" stroke="#2f6f8f" stroke-width="2"/><circle cx="${(pk * 100) / 23}" cy="4" r="2.6" fill="#b03a2e"/></svg><div class="fx-peak">🔺 ${wkT(UI.wk)} ${pk}시에 가장 붐빔</div>`;
  }
  function renderDex() {
    const box = $("#fx-p-dex"); if (!box) return;
    if (dexGu === null) dexGu = UI.gu || DONG.gus[0];
    const L = DONG.list.filter((d) => d.gu === dexGu).sort((a, b) => a.name.localeCompare(b.name, "ko")), got = L.filter((d) => DEX.has(d.code)).length, R = ranks();
    box.innerHTML = `<div class="fx-dex-head"><div><b>📇 ${DEX.size}</b> / ${DONG.list.length}장 모음 <span class="dim">· 지도에서 동을 누르면 카드가 생겨요</span>
        <div class="fx-dexbar"><i style="width:${(DEX.size / DONG.list.length) * 100}%"></i></div></div>
      <label>구 <select id="fx-dex-gu">${DONG.gus.map((g) => `<option ${g === dexGu ? "selected" : ""}>${g}</option>`).join("")}</select> <span class="dim">${got}/${L.length}</span></label></div>
      <div class="fx-dex">${L.map((d) => {
        if (!DEX.has(d.code)) return `<div class="fx-card no"><div class="q">?</div><b>???</b><span>${escH(d.gu)}</span></div>`;
        const badges = Object.entries(R).map(([cid, r]) => { const p = r.pos.get(d.i); if (!p || !p.n) return ""; const pct = Math.max(1, Math.ceil(((p.i + 1) / r.N) * 100));
          return pct <= 15 ? `<span class="fx-badge">${ICON[cid]} 서울 상위 ${pct}%</span>` : ""; }).join("");
        return `<div class="fx-card"><b>${escH(d.name)}</b><span>${escH(d.gu)} · ${fmtN(d.area, 2)}km²</span>${DATA.pop ? spark(d.i) : ""}<div class="fx-badges">${badges || `<span class="dim">${catsWithData().length ? "상위 15% 안 분류 없음" : "시설 자료를 넣으면 배지가 붙어요"}</span>`}</div>
          <a href="#map" class="go" data-di="${d.i}">지도에서 보기</a></div>`;
      }).join("")}</div>`;
  }

  // ===================================================================
  // 7. 여행 성향 테스트: 답에 맞춰 필터를 미리 맞춰 줌 (추천 아님)
  // ===================================================================
  const TQ = [
    { q: "서울에서 제일 하고 싶은 건?", k: "cat", a: [["eat", "🍜 맛있는 거 먹기"], ["buy", "🛍️ 쇼핑하기"], ["museum", "🏛️ 박물관·미술관"], ["play", "🎤 신나게 놀기"], ["store", "🏬 백화점·시장 구경"], ["stay", "🏨 좋은 숙소 찾기"]] },
    { q: "언제 여행해?", k: "wk", a: [[0, "💼 평일에"], [1, "🎉 주말에"]] },
    { q: "하루 중 언제가 제일 신나?", k: "hour", a: [[10, "🌅 아침"], [14, "☀️ 한낮"], [19, "🌇 저녁"], [22, "🌙 밤"]] },
    { q: "사람 많은 곳은?", k: "crowd", a: [[1, "🥳 북적북적 좋아!"], [0, "🍃 한적한 게 좋아"]] },
    { q: "어느 구가 궁금해?", k: "gu", a: [["", "🤷 아직 몰라 (서울 전체)"], ...["종로구", "중구", "마포구", "용산구", "강남구", "송파구"].map((g) => [g, "📍 " + g])], more: true },
  ];
  const TY = { step: 0, ans: {} };
  const tyName = () => {
    const a = TY.ans, t = { 10: "아침형", 14: "한낮의", 19: "노을빛", 22: "올빼미" }[a.hour], n = { eat: "미식가", buy: "쇼핑러", museum: "큐레이터", play: "흥부자", store: "장보기 고수", stay: "호캉스러" }[a.cat];
    return `${{ 10: "🌅", 14: "☀️", 19: "🌇", 22: "🌙" }[a.hour]} ${t} ${n}${a.crowd ? " · 핫플 탐험가" : " · 숨은 길 산책가"}`;
  };
  function renderType() {
    const box = $("#fx-p-type"); if (!box) return;
    if (TY.step < TQ.length) {
      const Q = TQ[TY.step];
      const opts = Q.a.map(([v, t]) => `<button type="button" class="fx-ans" data-ty="${v}">${t}</button>`).join("") +
        (Q.more ? `<select class="fx-ans" data-tysel><option value="">다른 구…</option>${DONG.gus.map((g) => `<option>${g}</option>`).join("")}</select>` : "");
      box.innerHTML = `<div class="fx-ty"><div class="fx-ty-prog">${TQ.map((_, i) => `<i class="${i < TY.step ? "done" : i === TY.step ? "now" : ""}"></i>`).join("")}</div>
        <p class="fx-ty-q">Q${TY.step + 1}. ${Q.q}</p><div class="fx-ans-grid">${opts}</div></div>`;
      return;
    }
    const a = TY.ans, cat = CATS.find((c) => c.id === a.cat);
    box.innerHTML = `<div class="fx-ty fx-ty-done"><small>나의 여행 유형</small><div class="fx-ty-name">${tyName()}</div>
      <p>이렇게 맞춰 볼게요 — 어디? <b>${a.gu || "서울 전체"}</b> · 무엇? <b>${ICON[a.cat]} ${cat.label}</b> · 언제? <b>${wkT(a.wk)} ${hourText(a.hour)}</b> ·
        보기: <b>${a.crowd ? "🧍 지금 어디가 붐빌까?" : "🎯 둘 다인 곳은? (붐비는 곳 피하기용)"}</b></p>
      ${DATA[cat.src] ? "" : `<p class="dim">※ ${cat.label} 자료 파일을 아직 안 넣었어요. ① 자료 넣기에서 넣으면 분석이 나와요.</p>`}
      <div class="fx-row"><button type="button" class="go" data-tyapply>✅ 이 조건으로 보기</button><button type="button" class="ghost" data-tyre>↻ 다시 하기</button></div>
      <p class="src">추천이 아니라, 고른 답으로 위의 필터를 미리 맞춰 주는 기능이에요. 결과는 ② 둘러보기의 지도·그래프로 직접 확인하세요.</p></div>`;
    boom($(".fx-ty-name"), 50); FXu("type");
  }

  // ===================================================================
  // 8. 지도 창(동 정보)에 버튼 붙이기 + 도감 모으기
  // ===================================================================
  const origPopup = MAP.popup.bind(MAP);
  MAP.popup = function (p, lngLat) {
    origPopup(p, lngLat);
    const di = DONG.byCode.get(p.code); if (di === undefined || !this.pop) return;
    const isNew = collect(di);
    this.pop.setHTML(`<b>${escH(p.gu)} ${escH(p.name)}</b>${isNew ? ` <span class="fx-newcard">📇 새 카드!</span>` : ""}<br>${p._t1}<br>${p._t2}
      <div class="fx-popbtns">${MIS.cur && tab === "mis" ? `<button type="button" data-submit="${di}">🎯 정답으로 제출</button>` : ""}<button type="button" data-tovs="${di}">⚔️ 대결에 올리기</button></div>`);
  };

  // ===================================================================
  // 9. 화면 붙이기 · 클릭 처리
  // ===================================================================
  document.addEventListener("DOMContentLoaded", () => {
    MIS.ok = store("kyk-mis-v9") || 0;
    // 하루 재생 버튼 + 지도 위 시계
    $("#controls .when")?.insertAdjacentHTML("beforeend", `<button type="button" id="fx-play" class="fx-playbtn" title="0시부터 23시까지 자동으로 넘겨요">▶ 하루 재생</button>`);
    $(".mapwrap")?.insertAdjacentHTML("beforeend", `<div class="fx-mapclock"></div>`);
    // 놀이터
    $("#explore .dash")?.insertAdjacentHTML("afterend", `<div id="fx-playground"><h3>🎪 놀이터 <span class="dim">— 같은 자료로 놀면서 분석해 보기</span></h3>
      <div id="fx-play-tabs">${TABS.map(([k, t]) => `<button type="button" data-pt="${k}">${t}${k === "dex" ? ` <em>${DEX.size}</em>` : ""}</button>`).join("")}</div>
      ${TABS.map(([k]) => `<div class="fx-pane" id="fx-p-${k}"></div>`).join("")}</div>`);
    // 처음 온 사람 안내
    if (!store("kyk-intro-v9")) $("#explore")?.insertAdjacentHTML("afterbegin", `<div class="fx-intro">👋 처음이야? <b>30초 성향 테스트</b>로 필터를 맞추고 시작해 봐!
      <button type="button" class="go" data-intro="go">🧭 시작</button><button type="button" class="ghost" data-intro="x">괜찮아, 바로 볼게</button></div>`);
    showTab("mis");
  });
  // 자료가 바뀌면 놀이터 다시
  const origData = onDataChanged;
  onDataChanged = function () { origData.apply(this, arguments); rankCache.key = ""; if ($("#fx-playground")) showTab(tab); }; // eslint-disable-line no-global-assign

  document.addEventListener("click", (e) => {
    const t = e.target.closest("button, a"); if (!t) return;
    const ds = t.dataset;
    if (t.id === "fx-play") return playStart();
    if (ds.pt) return showTab(ds.pt);
    if (ds.intro) { store("kyk-intro-v9", 1); t.closest(".fx-intro").remove(); if (ds.intro === "go") showTab("type", true); return; }
    // 미션
    if (ds.mis === "new") { MIS.cur = makeMission(); MIS.last = ""; return renderMis(); }
    if (ds.mis === "hint" && MIS.cur) { const m = MIS.cur; applyFilters({ gu: m.gu, cat: m.cat || undefined, wk: m.wk, hour: m.hour, card: m.card }); $("#map").scrollIntoView({ behavior: calm() ? "auto" : "smooth", block: "center" }); return; }
    if (ds.submit) return submitMis(+ds.submit);
    // 그리기
    if (ds.dr === "show") return revealDraw();
    if (ds.dr === "clear" || ds.dr === "again") { DR.g = new Array(24).fill(null); DR.shown = false; return renderDraw(); }
    if (ds.dr === "rand") { DR.di = null; DR.g = new Array(24).fill(null); DR.shown = false; return renderDraw(); }
    if (ds.dwk !== undefined) { DR.wk = +ds.dwk; DR.g = new Array(24).fill(null); DR.shown = false; return renderDraw(); }
    // 대결
    if (ds.tovs) {
      const di = +ds.tovs;
      if (VS.a === null) VS.a = di; else if (di !== VS.a) VS.b = di;
      if (MAP.pop) MAP.pop.remove();
      showTab("vs", VS.a !== null && VS.b !== null); return;
    }
    if (ds.vsgo !== undefined) return playVs();
    // 성향 테스트
    if (ds.ty !== undefined && TY.step < TQ.length) { const Q = TQ[TY.step]; TY.ans[Q.k] = Q.k === "gu" || Q.k === "cat" ? ds.ty : +ds.ty; TY.step++; return renderType(); }
    if (ds.tyre !== undefined) { TY.step = 0; TY.ans = {}; return renderType(); }
    if (ds.tyapply !== undefined) { const a = TY.ans; applyFilters({ gu: a.gu, cat: a.cat, wk: a.wk, hour: a.hour, card: a.crowd ? 1 : 3 }); $("#controls").scrollIntoView({ behavior: calm() ? "auto" : "smooth", block: "start" }); }
  });
  document.addEventListener("change", (e) => {
    const t = e.target;
    if (t.id === "fx-d-dong") { DR.di = +t.value; DR.g = new Array(24).fill(null); DR.shown = false; renderDraw(); }
    if (t.dataset.vs) { VS[t.dataset.vs] = t.value === "" ? null : +t.value; renderVs(); }
    if (t.id === "fx-dex-gu") { dexGu = t.value; renderDex(); }
    if (t.dataset.tysel !== undefined && t.value && TY.step < TQ.length) { TY.ans.gu = t.value; TY.step++; renderType(); }
  });
  // 놀이터 안의 '지도에서 보기'
  document.addEventListener("click", (e) => { const g = e.target.closest("#fx-playground [data-di]"); if (!g) return; e.preventDefault(); MAP.focus(+g.dataset.di); });
})();
