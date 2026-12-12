// v8: 재미 요소 — 여행 여권(미션 스탬프), 미니 게임 '어디가 더 붐빌까?', 움직임 연출.
// 분석 계산은 건드리지 않고, 기존 함수(renderAll·onDataChanged·STEPS·TRIP)를 감싸서 덧붙이기만 함.
"use strict";
(() => {
  const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const $ = (s) => document.querySelector(s);
  const KEY = "kyk-passport-v8";

  // ===================================================================
  // 1. 여행 여권: 미션을 하면 스탬프가 찍힘 (브라우저에 저장)
  // ===================================================================
  const MISSIONS = [
    { id: "load1", ico: "🎒", c: "#c4561f", name: "첫 짐 싸기", hint: "자료 파일 1개 넣기" },
    { id: "load4", ico: "🧳", c: "#b03a2e", name: "짐 싸기 완료", hint: "자료 4개 모두 넣기" },
    { id: "cards", ico: "🔍", c: "#2f6f8f", name: "세 가지 질문", hint: "② 질문 카드 3개 모두 열어 보기" },
    { id: "d3", ico: "🏙️", c: "#24364a", name: "높은 곳에서", hint: "3D 지도 켜 보기" },
    { id: "gu3", ico: "🚇", c: "#1a6e3a", name: "구 여행자", hint: "서로 다른 구 3곳 둘러보기" },
    { id: "night", ico: "🌙", c: "#4b3f8f", name: "밤 산책", hint: "밤 시간(22~4시) 살펴보기" },
    { id: "pick1", ico: "📍", c: "#c4561f", name: "첫 장소", hint: "여행계획에 장소 1곳 담기" },
    { id: "pick5", ico: "🗺️", c: "#1a6e3a", name: "알찬 하루", hint: "여행계획에 5곳 담기" },
    { id: "auto", ico: "✨", c: "#b8860b", name: "척척 초안", hint: "③에서 일정 초안 만들기" },
    { id: "quiz1", ico: "🧠", c: "#2f6f8f", name: "눈치 백단", hint: "미니 게임 1문제 맞히기" },
    { id: "quiz3", ico: "🔥", c: "#b03a2e", name: "3연속 정답", hint: "미니 게임 3문제 연속 맞히기" },
    { id: "report", ico: "📮", c: "#24364a", name: "여행 일기", hint: "④ 해석 4칸 모두 쓰기" },
  ];
  // 등급 기준은 전체 미션 수의 비율 (v9에서 미션이 늘어도 맞게)
  const LEVELS = [[0, "새내기 여행자"], [0.25, "동네 탐험가"], [0.5, "서울 산책가"], [0.75, "서울 고수"], [1, "서울 마스터 👑"]];
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
  const S = Object.assign({ got: {}, cards: [], gus: [], best: 0 }, load());
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* 저장 못 해도 진행 */ } };
  const count = () => MISSIONS.filter((m) => S.got[m.id]).length;
  const level = () => LEVELS.filter(([q]) => count() >= q * MISSIONS.length).pop()[1];
  const rot = (i) => ((i * 37) % 23) - 11; // 스탬프마다 조금씩 다르게 기울임
  let fresh = new Set();

  function unlock(id) {
    if (S.got[id]) return;
    const m = MISSIONS.find((x) => x.id === id); if (!m) return;
    const d = new Date();
    S.got[id] = `${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")}`;
    save(); fresh.add(id);
    toast(m); passBtn();
    const b = $("#fx-pass-btn"); if (b) { b.classList.remove("fx-bump"); void b.offsetWidth; b.classList.add("fx-bump"); }
    if (count() === MISSIONS.length) setTimeout(() => confetti(innerWidth / 2, innerHeight / 3, 140), 500);
  }
  function toast(m) {
    const box = $("#fx-toasts"); if (!box) return;
    const t = document.createElement("div");
    t.className = "fx-toast"; t.style.setProperty("--c", m.c);
    t.innerHTML = `<div class="seal">${m.ico}</div><div><small>STAMP!</small><b>${T(m.name)}</b><span>${T(m.hint)} — ${T("여권")} ${count()}/${MISSIONS.length}</span></div>`;
    t.addEventListener("click", () => openPass());
    box.appendChild(t);
    const r = t.getBoundingClientRect(); confetti(r.left + 30, r.top + 30, 28);
    setTimeout(() => { t.classList.add("out"); setTimeout(() => t.remove(), 400); }, 3600);
  }
  function passBtn() {
    const b = $("#fx-pass-btn"); if (!b) return;
    const n = count();
    b.querySelector(".ring").style.setProperty("--p", Math.round((n / MISSIONS.length) * 100));
    b.querySelector(".n").textContent = `${n}/${MISSIONS.length}`;
    b.querySelector("small").textContent = T(level());
  }
  function openPass() {
    const p = $("#fx-pass"), n = count();
    p.innerHTML = `<div class="book" role="dialog" aria-label="여행 여권">
      <div class="cover"><small>SEOUL TRAVEL PASSPORT</small><h3>🛂 ${T("나의 서울 여행 여권")}</h3>
        <div class="lv">${T("지금 등급")}: <b>${T(level())}</b> · ${T("스탬프")} ${n} / ${MISSIONS.length}</div><div class="bar"><i style="width:0"></i></div>
        <button type="button" class="x" aria-label="닫기">✕</button></div>
      <div class="pages">${MISSIONS.map((m, i) => S.got[m.id]
        ? `<div class="fx-stamp got ${fresh.has(m.id) ? "new" : ""}" style="--c:${m.c};--r:${rot(i)}deg"><div class="seal" data-date="${S.got[m.id]}">${m.ico}</div><b>${T(m.name)}</b><span>${T(m.hint)}</span></div>`
        : `<div class="fx-stamp no"><div class="seal">?</div><b>${T(m.name)}</b><span>${T(m.hint)}</span></div>`).join("")}</div>
      <div class="foot"><span>${T("스탬프는 이 브라우저에만 저장돼요. 앱을 쓰다 보면 저절로 모여요!")}</span><button type="button" class="reset">${T("처음부터 다시")}</button></div></div>`;
    p.classList.add("open");
    requestAnimationFrame(() => requestAnimationFrame(() => { p.querySelector(".bar i").style.width = (n / MISSIONS.length) * 100 + "%"; }));
    fresh = new Set();
  }
  function closePass() { $("#fx-pass").classList.remove("open"); }

  // 지금 화면 상태로 미션 확인 (가벼운 검사라 자주 불러도 됨)
  function check() {
    const have = ["shop", "pop", "museum", "store"].filter((k) => DATA[k]).length;
    if (have >= 1) unlock("load1");
    if (have === 4) unlock("load4");
    if (!S.cards.includes(UI.card)) { S.cards.push(UI.card); save(); }
    if (S.cards.length >= 3) unlock("cards");
    if (UI.view === "3d") unlock("d3");
    if (UI.gu && !S.gus.includes(UI.gu)) { S.gus.push(UI.gu); save(); }
    if (S.gus.length >= 3) unlock("gu3");
    if (STEPS.cur === 2 && (UI.hour >= 22 || UI.hour <= 4)) unlock("night");
    const n = TRIP.items.length;
    if (n >= 1) unlock("pick1");
    if (n >= 5) unlock("pick5");
  }

  // 다른 파일(v9)에서 쓰도록 열어 둠
  window.FX = {
    unlock: (id) => unlock(id),
    addMissions(list) { list.forEach((m) => { if (!MISSIONS.some((x) => x.id === m.id)) MISSIONS.push(m); }); passBtn(); },
    confetti: (x, y, n) => confetti(x, y, n),
    has: (id) => !!S.got[id],
    count: () => count(),
  };

  // ===================================================================
  // 2. 꽃가루 · 날아가는 핀
  // ===================================================================
  const COLORS = ["#f08a4b", "#f7c548", "#2f6f8f", "#1a6e3a", "#e85d75", "#24364a"];
  function confetti(x, y, n = 40) {
    if (calm() || !document.body.animate) return;
    for (let i = 0; i < n; i++) {
      const b = document.createElement("i");
      b.className = "fx-bit";
      b.style.left = x + "px"; b.style.top = y + "px"; b.style.background = COLORS[i % COLORS.length];
      document.body.appendChild(b);
      const a = Math.random() * Math.PI * 2, v = 60 + Math.random() * 160, dx = Math.cos(a) * v, dy = Math.sin(a) * v - 80;
      b.animate([
        { transform: "translate(-50%,-50%) rotate(0)", opacity: 1 },
        { transform: `translate(${dx}px, ${dy}px) rotate(${Math.random() * 360}deg)`, opacity: 1, offset: 0.5 },
        { transform: `translate(${dx * 1.3}px, ${dy + 220}px) rotate(${Math.random() * 720}deg)`, opacity: 0 },
      ], { duration: 1100 + Math.random() * 700, easing: "cubic-bezier(.2,.6,.4,1)" }).onfinish = () => b.remove();
    }
  }
  function fly(from, toEl, ico = "📍") {
    if (!toEl) return;
    const bump = () => { toEl.classList.remove("fx-bump"); void toEl.offsetWidth; toEl.classList.add("fx-bump");
      const nb = $("#nav-trip"); if (nb) { nb.classList.remove("fx-pop"); void nb.offsetWidth; nb.classList.add("fx-pop"); } };
    if (calm() || !from || !document.body.animate) return bump();
    const r = toEl.getBoundingClientRect(), tx = r.left + r.width / 2 - from.x, ty = r.top + r.height / 2 - from.y;
    const f = document.createElement("span");
    f.className = "fx-fly"; f.textContent = ico; f.style.left = from.x - 13 + "px"; f.style.top = from.y - 13 + "px";
    document.body.appendChild(f);
    f.animate([
      { transform: "translate(0,0) scale(1)" },
      { transform: `translate(${tx * 0.5}px, ${Math.min(ty, 0) * 0.5 - 120}px) scale(1.6) rotate(-20deg)`, offset: 0.45 },
      { transform: `translate(${tx}px, ${ty}px) scale(.5)`, opacity: 0.4 },
    ], { duration: 800, easing: "cubic-bezier(.4,0,.3,1)" }).onfinish = () => { f.remove(); bump(); };
  }
  let lastClick = null;
  document.addEventListener("pointerdown", (e) => { lastClick = { x: e.clientX, y: e.clientY }; }, true);

  // ===================================================================
  // 3. 미니 게임: 4개 동 중에서 가장 붐비는(또는 시설이 많은) 곳 고르기
  // ===================================================================
  const Q = { cur: null, score: 0, tries: 0, streak: 0 };
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
  function makeQ() {
    const cat = CATS.find((c) => c.id === UI.cat), types = [];
    if (DATA.pop) types.push("pop");
    if (DATA[cat.src]) types.push("fac");
    for (const type of shuffle(types)) {
      let rows, ask, unit;
      const when = `${T(UI.wk ? "주말" : "평일")} ${hourT(UI.hour)}`;
      if (type === "pop") {
        rows = analysis1(UI.gu, UI.hour, UI.wk).rows.map((r) => ({ d: r.d, v: r.dens }));
        ask = T("{when}, 이 중 사람이 가장 <b>붐비는</b> 동은?", { when }); unit = "명/km²";
      } else {
        rows = analysis2(UI.gu, UI.cat, UI.sub).rows.map((r) => ({ d: r.d, v: r.n }));
        ask = T("{cat} 시설이 가장 <b>많은</b> 동은?", { cat: `${ICON[UI.cat]} ${escH(T(catLabel()))}` }); unit = "곳";
      }
      if (!UI.gu) rows = rows.slice(0, 40); // 서울 전체면 이름이 익숙한 상위 동 위주로
      const pick = [], seen = new Set();
      for (const r of shuffle(rows.slice())) { const k = Math.round(r.v); if (seen.has(k)) continue; seen.add(k); pick.push(r); if (pick.length === 4) break; }
      if (pick.length < 2) continue;
      const best = pick.reduce((a, b) => (b.v > a.v ? b : a));
      return { type, ask, unit, pick, best, done: false, cond: `${T(guLabel())} · ${when}${type === "fac" ? " · " + T(catLabel()) : ""}` };
    }
    return null;
  }
  function scoreHtml() {
    return `<span class="score">${T("맞힌 문제")} <b>${Q.score}</b> / ${Q.tries}${Q.streak >= 2 ? ` · <span class="fire">🔥</span> ${T("{n}연속", { n: Q.streak })}` : ""}${S.best ? ` · ${T("최고 {n}연속", { n: S.best })}` : ""}</span>`;
  }
  function quizBox() { return $("#fx-quiz"); }
  function renderQuiz() {
    const box = quizBox(); if (!box) return;
    const ok = DATA.pop || DATA[CATS.find((c) => c.id === UI.cat).src];
    const head = `<div class="qh"><h4>🎮 ${T("미니 게임 — 어디가 1등일까?")}</h4>${scoreHtml()}</div>`;
    if (!ok) { box.innerHTML = head + `<p class="lock">🔒 ${T("생활인구나 시설 파일을 넣으면 게임이 열려요. 지도를 보기 전에 감으로 맞혀 봐요!")}</p>`; return; }
    if (!Q.cur) Q.cur = makeQ();
    const q = Q.cur;
    if (!q) { box.innerHTML = head + `<p class="lock">${T("이 조건에서는 문제를 만들 동이 부족해요. 구나 분류를 바꿔 보세요.")}</p>`; return; }
    box.innerHTML = head + `<p class="ask">${q.ask}</p>
      <div class="choices">${q.pick.map((r, i) => `<button type="button" data-q="${i}"><span class="bar"></span><span class="t">${escH(r.d.name)}</span><span class="v">${UI.gu ? "" : escH(r.d.gu)}</span></button>`).join("")}</div>
      <div class="res"></div>
      <p class="cond">${T("문제 조건")}: ${escH(q.cond)} · ${T("위에서 조건을 바꾸면 다음 문제에 반영돼요")}</p>`;
  }
  function countUp(el, to, unit) {
    if (calm()) { el.textContent = `${fmtN(Math.round(to))}${unit}`; return; }
    const t0 = performance.now(), dur = 900;
    const step = (t) => { const k = Math.min(1, (t - t0) / dur), e = 1 - (1 - k) ** 3; el.textContent = `${fmtN(Math.round(to * e))}${unit}`; if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }
  function answer(i) {
    const q = Q.cur; if (!q || q.done) return;
    q.done = true;
    const box = quizBox(), btns = [...box.querySelectorAll("[data-q]")], max = Math.max(...q.pick.map((r) => r.v), 1);
    const right = q.pick[i] === q.best;
    Q.tries++;
    if (right) { Q.score++; Q.streak++; } else Q.streak = 0;
    if (Q.streak > S.best) { S.best = Q.streak; save(); }
    btns.forEach((b, j) => {
      const r = q.pick[j];
      b.disabled = true;
      b.querySelector(".bar").style.width = (r.v / max) * 100 + "%";
      countUp(b.querySelector(".v"), r.v, " " + q.unit);
      if (r === q.best) b.classList.add("right"); else if (j === i) b.classList.add("wrong");
    });
    const res = box.querySelector(".res");
    res.innerHTML = (right
      ? `<span class="ok">${T("정답! 🎉")}</span> ${Q.streak >= 2 ? T("{n}문제 연속이에요!", { n: Q.streak }) : T("감이 좋은데요?")}`
      : `<span class="no">${T("아쉬워요 😅")}</span> ${T("1등은 <b>{name}</b>이었어요.", { name: escH(q.best.d.name) })}`) +
      ` <a href="#map" class="go" data-di="${q.best.d.i}">${T("지도에서 보기")}</a> &nbsp;<button type="button" class="go" data-qnext>${T("다음 문제 →")}</button>`;
    box.querySelector(".score").outerHTML = scoreHtml();
    if (right) {
      const r = btns[i].getBoundingClientRect(); confetti(r.left + r.width / 2, r.top + r.height / 2, 36);
      unlock("quiz1"); if (Q.streak >= 3) unlock("quiz3"); window.FXEV && FXEV.emit("quiz");
    }
  }
  document.addEventListener("click", (e) => {
    const c = e.target.closest("#fx-quiz [data-q]"); if (c) return answer(+c.dataset.q);
    if (e.target.closest("#fx-quiz [data-qnext]")) { Q.cur = null; renderQuiz(); }
  });

  // ===================================================================
  // 4. 시간 고르기 옆 하늘: 시간에 따라 해·달이 움직이고 하늘색이 바뀜
  // ===================================================================
  const SKY = [[0, "#141d33", "#24364a"], [5, "#3b3a6b", "#e9967a"], [7, "#8fc9ef", "#fde2b8"], [10, "#5fb3ea", "#bfe3fa"], [16, "#69b2e3", "#ffd9a0"],
    [18, "#f08a4b", "#f7c548"], [20, "#33325e", "#7a5a8c"], [22, "#141d33", "#24364a"]];
  function sky() {
    const el = $(".fx-sky"); if (!el) return;
    const h = UI.hour, c = SKY.filter(([x]) => h >= x).pop(), day = h >= 6 && h < 19;
    el.style.background = `linear-gradient(180deg, ${c[1]}, ${c[2]})`;
    el.classList.toggle("night", !day);
    const t = day ? (h - 6) / 13 : ((h + 24 - 19) % 24) / 11; // 0..1 하늘을 가로지름
    const orb = el.querySelector(".orb");
    orb.textContent = day ? (h <= 7 || h >= 17 ? "🌅" : "☀️") : "🌙";
    orb.style.left = 10 + t * 76 + "%"; orb.style.top = 70 - Math.sin(t * Math.PI) * 48 + "%";
  }

  // ===================================================================
  // 5. 기존 함수 감싸기
  // ===================================================================
  let quietT = 0;
  const origRender = renderAll;
  renderAll = function () { // eslint-disable-line no-global-assign
    origRender.apply(this, arguments);
    sky(); check();
  };
  const origData = onDataChanged;
  onDataChanged = function () { // eslint-disable-line no-global-assign
    origData.apply(this, arguments);
    if (!Q.cur || Q.cur.done) Q.cur = null;
    renderQuiz();
  };
  // 자료 넣기: 활주로 진행 막대
  let prevHave = -1;
  const origStatus = STEPS.status.bind(STEPS);
  STEPS.status = function () {
    origStatus();
    const el = $("#load-status"); if (!el) return;
    const have = ["shop", "pop", "museum", "store"].filter((k) => DATA[k]).length, from = prevHave < 0 ? have : prevHave;
    const pos = (n) => 6 + (n / 4) * 88;
    const w = document.createElement("div");
    w.className = "fx-runway";
    w.innerHTML = `<div class="track"><div class="fill" style="width:${pos(from)}%"></div><span class="plane" style="left:${pos(from)}%">✈️</span></div>
      <div class="marks">${["출발", "1", "2", "3", "이륙!"].map((x, i) => `<span class="${i <= have ? "on" : ""}">${T(x)}</span>`).join("")}</div>`;
    el.appendChild(w);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      w.querySelector(".fill").style.width = pos(have) + "%"; w.querySelector(".plane").style.left = pos(have) + "%";
      if (have === 4) w.classList.add("done");
    }));
    if (have === 4 && prevHave >= 0 && prevHave < 4) { const r = w.getBoundingClientRect(); setTimeout(() => confetti(r.right - 40, r.top, 90), 900); }
    prevHave = have;
    check();
  };
  // 단계 바꾸기: 밤 산책 미션은 ②를 볼 때만
  const origShow = STEPS.show.bind(STEPS);
  STEPS.show = function (n, scroll) { origShow(n, scroll); if (n === 2) { renderQuiz(); check(); } };
  // 여행계획: 담을 때 핀이 ③ 탭으로 날아감, 새 줄 반짝, 경로 점이 차례로
  let prevN = 0;
  const origAdd = TRIP.add.bind(TRIP);
  TRIP.add = function (s) {
    const n0 = this.items.length;
    origAdd(s);
    if (this.items.length > n0) fly(lastClick, $('#stepnav [data-step="3"]'), "📍");
  };
  const origAuto = TRIP.autoDraft.bind(TRIP);
  TRIP.autoDraft = function () { origAuto(); if (this.items.length) { unlock("auto"); const b = $("#trip-auto .bigbtn"); if (b && !calm()) { const r = b.getBoundingClientRect(); confetti(r.left + r.width / 2, r.top, 40); } } };
  const origTrip = TRIP.render.bind(TRIP);
  TRIP.render = function () {
    origTrip();
    const n = this.items.length;
    if (n !== prevN) {
      const svg = $("#trip-route svg.routesvg");
      if (svg && !calm()) {
        svg.classList.add("fx-draw");
        svg.querySelectorAll("circle").forEach((c, i) => { c.style.animationDelay = i * 0.12 + "s"; if (c.nextElementSibling) c.nextElementSibling.style.animationDelay = i * 0.12 + "s"; });
      }
      if (n > prevN) { const rows = document.querySelectorAll(".triptab tbody tr:not(.whyrow)"); const last = rows[rows.length - 1]; if (last && n - prevN === 1) last.classList.add("fx-new"); }
      prevN = n;
    }
    check();
  };

  // ===================================================================
  // 6. 화면 붙이기
  // ===================================================================
  document.addEventListener("DOMContentLoaded", () => {
    // 여권 버튼·창·알림 자리
    document.body.insertAdjacentHTML("beforeend", `
      <button type="button" id="fx-pass-btn" title="여행 여권 — 미션 스탬프 보기"><span class="ring"><span>🛂</span></span><span class="lbl">여권 <span class="n"></span><small></small></span></button>
      <div id="fx-pass"></div><div id="fx-toasts" aria-live="polite"></div>`);
    $("#fx-pass-btn").addEventListener("click", openPass);
    $("#fx-pass").addEventListener("click", (e) => {
      if (e.target.id === "fx-pass" || e.target.closest(".x")) closePass();
      if (e.target.closest(".reset") && confirm(T("여권 스탬프를 모두 지우고 처음부터 다시 모을까요?"))) {
        S.got = {}; S.cards = []; S.gus = []; S.best = 0; save(); passBtn(); openPass();
      }
    });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") closePass(); });
    passBtn();

    document.addEventListener("fx-lang", () => { passBtn(); if (!Q.cur || !Q.cur.done) { Q.cur = null; renderQuiz(); } }); // v11: 언어를 바꾸면 다시 그림
    // 미니 게임 상자 (② 둘러보기 오른쪽, 결과 설명 아래)
    const ex = $("#explain");
    if (ex) { ex.insertAdjacentHTML("afterend", `<div id="fx-quiz"></div>`); renderQuiz(); }

    // 하늘 그림 (시간 글자 옆)
    const ht = $("#c-hour-t");
    if (ht) {
      ht.insertAdjacentHTML("afterend", `<span class="fx-sky" aria-hidden="true"><span class="star" style="left:18%;top:20%"></span><span class="star" style="left:42%;top:12%"></span>
        <span class="star" style="left:64%;top:30%"></span><span class="star" style="left:84%;top:16%"></span><span class="orb"></span><span class="city"></span></span>`);
      sky();
      // 시간 막대를 끄는 동안 그래프 움직임을 멈춤 (매번 다시 자라면 어지러움)
      $("#c-hour").addEventListener("input", () => { document.body.classList.add("fx-quiet"); clearTimeout(quietT); quietT = setTimeout(() => document.body.classList.remove("fx-quiet"), 600); });
    }

    // ④ 해석 4칸을 모두 쓰면 스탬프
    const ids = ["r-fact", "r-ans", "r-lim", "r-use"];
    const rep = () => { if (ids.every((id) => ($("#" + id)?.value || "").trim().length >= 5)) unlock("report"); };
    ids.forEach((id) => $("#" + id)?.addEventListener("input", rep));
    $("#r-example")?.addEventListener("click", () => setTimeout(rep, 50));

    // 머리글 비행기: 동작 줄이기면 멈춤
    if (calm()) { document.querySelectorAll("header.hero animateMotion").forEach((a) => a.remove()); $("header.hero .fx-plane")?.setAttribute("transform", "translate(232 58) rotate(-28)"); }

    STEPS.status();
    check();
  });
})();
