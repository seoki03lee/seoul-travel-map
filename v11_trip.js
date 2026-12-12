/* v11: 여행 도우미 대화창 · 시간대별 계획 · 도착 알림과 미니게임 · 여행 수첩(포인트·일일 퀘스트·장소 도장)
   · ② 분석창 PDF 버튼 · 3D 지도 내 위치
   - 모든 숫자는 앱에 넣은 자료(생활인구·시설 파일)로 계산합니다. 도우미는 AI가 아니라 정해진 규칙으로 움직입니다.
   - 위치 정보는 이 브라우저 안에서만 쓰고 저장하거나 어디로도 보내지 않습니다. */
"use strict";
(function () {
  const $ = (s) => document.querySelector(s);
  const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const wkT = (wk) => T(wk ? "주말" : "평일");
  const catT = (id) => { const c = CATS.find((x) => x.id === id); return c ? `${ICON[c.id]} ${T(c.label)}` : ""; };
  const store = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || "null"); localStorage.setItem(k, JSON.stringify(v)); } catch (e) { return null; } };
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  const densAt = (di, h, wk) => { const P = DATA.pop; if (!P || di < 0) return null; const d = DONG.list[di], j = (di * 24 + h) * 2 + wk; return P.cnt[j] ? P.sum[j] / P.cnt[j] / d.area : null; };

  // ===================================================================
  // 1. 여행 수첩: 포인트 · 일일 퀘스트 · 장소 도장
  // ===================================================================
  const PTS = { quiz: 5, mission: 15, draw: 10, vs: 5, dex: 3, busdong: 2, pick: 3, sim: 10, arrive: 5, game: 10, play: 5, chat: 5, type: 5 };
  const POOL = [
    ["quiz", 2, "퀴즈 {n}문제 맞히기"], ["mission", 1, "탐험 미션 {n}개 성공하기"], ["draw", 1, "그려서 맞히기 {n}번 하기"],
    ["vs", 1, "동네 대결 {n}번 하기"], ["dex", 3, "도감 카드 {n}장 모으기"], ["busdong", 5, "3D 지도에서 동 {n}곳 지나가기"],
    ["pick", 3, "여행계획에 장소 {n}곳 담기"], ["sim", 1, "하루 따라가기 {n}번 끝까지 보기"], ["arrive", 2, "장소 {n}곳에 도착하기"],
    ["game", 2, "도착 미니게임 {n}번 맞히기"], ["play", 1, "하루 재생 {n}번 끝까지 보기"], ["chat", 1, "여행 도우미와 계획 {n}번 세우기"],
  ];
  const EVN = { quiz: "퀴즈 정답", mission: "미션 성공", draw: "그려서 맞히기", vs: "동네 대결", dex: "새 도감 카드", busdong: "새 동 지나가기", pick: "장소 담기", sim: "하루 따라가기", arrive: "도착", game: "미니게임 정답", play: "하루 재생", chat: "도우미 계획", type: "성향 테스트" };
  const QBONUS = 30;
  const NB = Object.assign({ p: 0, day: "", q: [], st: {}, game: true, noti: false }, store("kyk-note-v11") || {});
  const saveNB = () => store("kyk-note-v11", NB);
  function seedQuests() {
    const d = today(); if (NB.day === d && NB.q.length) return;
    let h = 0; for (const c of d) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    const idx = POOL.map((_, i) => i);
    for (let i = idx.length - 1; i > 0; i--) { h = (h * 1103515245 + 12345) >>> 0; const j = h % (i + 1); [idx[i], idx[j]] = [idx[j], idx[i]]; }
    NB.day = d; NB.q = idx.slice(0, 3).map((i) => ({ k: POOL[i][0], n: POOL[i][1], c: 0, done: false }));
    saveNB();
  }
  const qText = (q) => T(POOL.find((x) => x[0] === q.k)[2], { n: q.n });
  const qDone = () => NB.q.filter((q) => q.done).length;

  function ptoast(html, cls = "") {
    const box = $("#fx-toasts"); if (!box) return;
    const t = document.createElement("div"); t.className = "fx-toast fx-ptoast " + cls; t.innerHTML = html;
    t.addEventListener("click", () => openNote());
    box.appendChild(t);
    setTimeout(() => { t.classList.add("out"); setTimeout(() => t.remove(), 400); }, 3200);
  }
  function emit(name) {
    seedQuests();
    const add = PTS[name] || 0;
    NB.p += add;
    for (const q of NB.q) {
      if (q.done || q.k !== name) continue;
      q.c++;
      if (q.c >= q.n) {
        q.done = true; NB.p += QBONUS;
        ptoast(`<div class="seal">📅</div><div><small>${T("오늘의 퀘스트 완료!")}</small><b>${qText(q)}</b><span>+${QBONUS}P · ${qDone()}/3</span></div>`, "q");
        const b = $("#fx-note-btn"); if (b && window.FX) { const r = b.getBoundingClientRect(); FX.confetti(r.left + 30, r.top, 30); }
      }
    }
    saveNB(); chip(add);
    if ($("#fx-note.open")) openNote();
  }
  window.FXEV = { emit, points: () => NB.p };

  function chip(add) {
    const b = $("#fx-note-btn"); if (!b) return;
    seedQuests();
    b.innerHTML = `<span class="ico">🎒</span><span><b>${NB.p.toLocaleString()}P</b><small>📅 ${T("오늘")} ${qDone()}/3</small></span>`;
    b.title = T("여행 수첩");
    if (add) {
      const f = document.createElement("span"); f.className = "fx-plus"; f.textContent = `+${add}P`; b.appendChild(f);
      setTimeout(() => f.remove(), 1100);
      b.classList.remove("fx-bump"); void b.offsetWidth; b.classList.add("fx-bump");
    }
  }
  function stamp(s, info) {
    const key = `${s.n}|${(+s.lon).toFixed(5)}|${(+s.lat).toFixed(5)}`, d = new Date(), di = info && info.di != null ? info.di : s.di;
    const D = di != null && di >= 0 ? DONG.list[di] : null;
    const o = NB.st[key] || { n: s.n, k: s.k || "", gu: D ? D.gu : "", dong: D ? D.name : "", c: 0 };
    o.c++; o.d = `${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")}`; o.t = Date.now();
    NB.st[key] = o; saveNB();
    return o.c === 1;
  }
  function openNote() {
    seedQuests();
    const box = $("#fx-note"); if (!box) return;
    const st = Object.values(NB.st).sort((a, b) => b.t - a.t);
    const lv = [[0, "새내기 여행자"], [100, "골목 탐험가"], [300, "동네 박사"], [700, "서울 마스터"]].filter(([p]) => NB.p >= p).pop()[1];
    box.innerHTML = `<div class="book" role="dialog" aria-label="${T("여행 수첩")}">
      <div class="cover"><small>SEOUL TRAVEL NOTEBOOK</small><h3>🎒 ${T("여행 수첩")}</h3>
        <div class="pts"><b>${NB.p.toLocaleString()}</b> P · ${T(lv)}</div>
        <button type="button" class="x" data-note="x" aria-label="${T("닫기")}">✕</button></div>
      <div class="sec"><h4>📅 ${T("오늘의 퀘스트")} <span class="dim">${NB.day} · ${T("하나에 +{n}P", { n: QBONUS })}</span></h4>
        ${NB.q.map((q) => `<div class="fx-q ${q.done ? "done" : ""}"><span class="ck">${q.done ? "✅" : "⬜"}</span><span class="t">${qText(q)}</span>
          <span class="bar"><i style="width:${Math.min(100, (q.c / q.n) * 100)}%"></i></span><b>${Math.min(q.c, q.n)}/${q.n}</b></div>`).join("")}
        <p class="dim">${T("퀘스트는 날짜마다 바뀌어요. 포인트는 이 브라우저에만 저장돼요.")}</p></div>
      <div class="sec"><h4>📍 ${T("장소 도장")} <span class="dim">${T("{n}곳", { n: st.length })}</span></h4>
        ${st.length ? `<div class="fx-stamps">${st.map((o, i) => `<div class="fx-stamp" style="--r:${((i * 37) % 11) - 5}deg"><b>${escH(o.n)}</b><small class="fx-keep">${escH(o.gu)} ${escH(o.dong)}</small><span>${o.d}${o.c > 1 ? ` · ×${o.c}` : ""}</span></div>`).join("")}</div>`
          : `<p class="dim">${T("③ 여행계획의 장소에 도착하면(하루 따라가기·3D 지도로 이동·내 위치 따라가기) 도장이 찍혀요.")}</p>`}</div>
      <div class="sec"><h4>⚙️ ${T("설정")}</h4>
        <label class="fx-set"><input type="checkbox" data-note="game" ${NB.game ? "checked" : ""}> ${T("도착하면 미니게임 열기")}</label>
        <label class="fx-set"><input type="checkbox" data-note="noti" ${NB.noti ? "checked" : ""}> 🔔 ${T("도착 알림을 휴대폰·PC 알림으로도 받기")}</label>
        <p class="dim">${T("점수 표")}: ${Object.entries(PTS).map(([k, v]) => `${T(EVN[k])} +${v}`).join(" · ")}</p>
        <button type="button" class="ghost" data-note="reset">${T("수첩 처음부터")}</button></div></div>`;
    box.classList.add("open");
  }

  // ===================================================================
  // 2. 도착 알림 + 미니게임 (하루 따라가기 · 3D 지도 이동 · 내 위치 따라가기에서 부름)
  // ===================================================================
  const G = { cur: null, timer: 0 };
  function notify(title, body) {
    if (navigator.vibrate && !calm()) try { navigator.vibrate([80, 60, 80]); } catch (e) { /* 진동 없는 기기 */ }
    if (NB.noti && "Notification" in window && Notification.permission === "granted" && document.hidden) {
      try { new Notification(title, { body, tag: "kyk-arrive" }); } catch (e) { /* 알림을 못 띄우는 환경 */ }
    }
  }
  function makeGame(info) {
    const di = info.di != null ? info.di : -1, D = di >= 0 ? DONG.list[di] : null;
    const wk = UI.wk, h = info.at != null ? Math.floor(info.at / 60) % 24 : UI.hour;
    const games = [];
    if (D && DATA.pop) {
      const day = []; for (let x = 9; x <= 21; x++) { const v = densAt(di, x, wk); if (v !== null) day.push({ x, v }); }
      const now = densAt(di, h, wk);
      if (day.length >= 6 && now !== null) {
        const med = [...day].sort((a, b) => a.v - b.v)[Math.floor(day.length / 2)].v;
        games.push({
          q: T("지금 <b>{dong}</b>은 {wk} {h}에 하루(9~21시) 중 붐비는 편일까요?", { dong: escH(D.name), wk: wkT(wk), h: hourT(h) }),
          opts: [T("🧍 붐비는 편"), T("😌 한산한 편")], ans: now >= med ? 0 : 1,
          why: T("이 시각 밀집도 {v}명/km², 9~21시 가운데값 {m}명/km²", { v: fmtN(now), m: fmtN(med) }),
        });
      }
      if (day.length >= 6) {
        const a = day[Math.floor(Math.random() * day.length)]; let b; do { b = day[Math.floor(Math.random() * day.length)]; } while (b.x === a.x);
        const [p, q] = a.x < b.x ? [a, b] : [b, a];
        if (p.v !== q.v) games.push({
          q: T("<b>{dong}</b>, {wk}에 언제가 더 붐빌까요?", { dong: escH(D.name), wk: wkT(wk) }),
          opts: [hourT(p.x), hourT(q.x)], ans: p.v > q.v ? 0 : 1,
          why: `${hourT(p.x)} ${fmtN(p.v)} · ${hourT(q.x)} ${fmtN(q.v)} (${T("명/km²")})`,
        });
      }
    }
    const cat = CATS.find((c) => c.id === UI.cat);
    if (D && cat && DATA[cat.src]) {
      const A2 = analysis2(D.gu, cat.id, -1), row = A2 && A2.rows.find((r) => r.d.i === di);
      if (row) {
        const n = row.n, step = Math.max(2, Math.round(n * 0.4));
        const set = new Set([n]); const cand = [n + step, Math.max(0, n - step), n + 2 * step, n + step + 1];
        for (const c of cand) { if (set.size >= 3) break; set.add(c); }
        const opts = [...set].sort((x, y) => x - y);
        games.push({
          q: T("<b>{dong}</b>에 {cat} 시설은 몇 곳일까요?", { dong: escH(D.name), cat: catT(cat.id) }),
          opts: opts.map((x) => T("{n}곳", { n: fmtN(x) })), ans: opts.indexOf(n),
          why: T("{gu} 안에서 {r}위 (자료에 등록된 기록 수)", { gu: D.gu, r: A2.rows.indexOf(row) + 1 }),
        });
      }
    }
    if (!games.length) return { tap: true, need: 6 };
    return games[Math.floor(Math.random() * games.length)];
  }
  function renderGame() {
    const box = $("#fx-game"), g = G.cur; if (!box || !g) return;
    const s = g.s, D = g.info.di != null && g.info.di >= 0 ? DONG.list[g.info.di] : null;
    const head = `<div class="top"><span class="big">${g.newStamp ? "📍" : "🎉"}</span><div><small>${T("도착!")} · ${T(g.via)}</small>
      <b>${g.idx >= 0 ? T("{n}번째 장소", { n: g.idx + 1 }) + " · " : ""}${escH(s.n || "")}</b>
      ${D ? `<span class="fx-keep">${escH(D.gu)} ${escH(D.name)}</span>` : ""}${g.newStamp ? ` <em>${T("새 도장!")}</em>` : ""} <em class="pt">+${PTS.arrive}P</em></div></div>`;
    let body;
    const m = g.m;
    if (!NB.game) body = "";
    else if (m.tap) {
      body = `<p class="q">${T("도장 쾅! {s}초 안에 도장을 {n}번 눌러요", { s: 5, n: m.need })}</p>
        <button type="button" class="fx-tap" data-g="tap" ${g.done ? "disabled" : ""}>🔖 <b>${g.taps || 0}</b>/${m.need}</button>`;
    } else {
      body = `<p class="q">${m.q}</p><div class="opts">${m.opts.map((o, i) => `<button type="button" data-g="${i}" class="${g.done ? (i === m.ans ? "ok" : i === g.pick ? "no" : "") : ""}" ${g.done ? "disabled" : ""}><kbd>${i + 1}</kbd> ${o}</button>`).join("")}</div>`;
    }
    const res = g.done ? `<p class="res ${g.win ? "ok" : "no"}">${g.win ? T("정답! +{n}P 🎉", { n: PTS.game }) : g.timeout ? T("시간이 다 됐어요 ⏰") : T("아쉬워요 😅")}${m.why ? ` <span class="dim">— ${m.why}</span>` : ""}</p>` : "";
    box.innerHTML = `<div class="card" role="dialog" aria-label="${T("도착!")}">${head}
      ${NB.game && !g.done ? `<div class="timer"><i style="animation-duration:${g.sec}s"></i></div>` : ""}${body}${res}
      <div class="foot"><button type="button" class="go" data-g="close">${T("계속 가기 →")}</button>${NB.game ? "" : `<span class="dim">${T("미니게임은 여행 수첩 설정에서 켤 수 있어요.")}</span>`}</div></div>`;
    box.classList.add("open");
  }
  function finish(win, extra) {
    const g = G.cur; if (!g || g.done) return;
    clearTimeout(G.timer); g.done = true; g.win = win; Object.assign(g, extra || {});
    if (win) { emit("game"); const c = $("#fx-game .card"); if (c && window.FX) { const r = c.getBoundingClientRect(); FX.confetti(r.left + r.width / 2, r.top + 40, 40); } }
    renderGame();
  }
  function closeGame() {
    clearTimeout(G.timer); G.cur = null; FXGAME.busy = false;
    const box = $("#fx-game"); if (box) { box.classList.remove("open"); box.innerHTML = ""; }
    if (FXGAME.queue.length) setTimeout(() => { const a = FXGAME.queue.shift(); FXGAME.arrive(...a); }, 250);
  }
  const FXGAME = {
    busy: false, queue: [],
    arrive(s, idx, info = {}) {
      if (!s) return;
      if (this.busy) { this.queue.push([s, idx, info]); return; }
      const newStamp = stamp(s, info);
      emit("arrive");
      const via = { sim: "하루 따라가기", bus: "3D 지도 이동", gps: "내 위치" }[info.via] || "도착";
      notify(T("도착!") + " " + (s.n || ""), T("{n}번째 장소", { n: idx + 1 }));
      this.busy = true;
      G.cur = { s, idx, info, via, newStamp, m: makeGame(info), sec: 10, taps: 0 };
      if (G.cur.m.tap) G.cur.sec = 5;
      if (!NB.game) { G.cur.done = true; G.cur.win = false; G.cur.m = {}; }
      renderGame();
      if (NB.game) G.timer = setTimeout(() => finish(false, { timeout: true }), G.cur.sec * 1000);
    },
  };
  window.FXGAME = FXGAME;

  // ===================================================================
  // 3. 시간대별 계획 (③): 장소마다 8~22시 붐빔 띠 + 도착 시각 고정(📌) + 하루 시간표
  // ===================================================================
  const H0 = 8, H1 = 22;
  const hhmm = (m) => `${m >= 1440 ? "+1 " : ""}${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(Math.round(m) % 60).padStart(2, "0")}`;
  const shade = (f) => { // 0(한산) ~ 1(붐빔): 연한 초록 → 노랑 → 주황 → 빨강
    const st = [[0, [222, 241, 226]], [0.45, [247, 221, 140]], [0.75, [240, 150, 80]], [1, [208, 72, 60]]];
    let i = 1; while (i < st.length - 1 && f > st[i][0]) i++;
    const [a, ca] = st[i - 1], [b, cb] = st[i], t = Math.max(0, Math.min(1, (f - a) / (b - a)));
    return `rgb(${ca.map((c, k) => Math.round(c + (cb[k] - c) * t)).join(",")})`;
  };
  function renderTL() {
    let box = $("#fx-tl");
    if (!box) { $("#plan .plancols")?.insertAdjacentHTML("afterend", `<div id="fx-tl"></div>`); box = $("#fx-tl"); if (!box) return; }
    const items = TRIP.items;
    if (!items.length) { box.innerHTML = ""; return; }
    const R = TRIP.compute(), wk = UI.wk, P = DATA.pop;
    const rows = R.map((r) => {
      const vals = []; for (let h = H0; h <= H1; h++) vals.push(densAt(r.d.i, h, wk));
      const ok = vals.filter((v) => v !== null), mx = Math.max(...ok, 1), mn = Math.min(...ok, mx);
      const cells = vals.map((v, k) => {
        const h = H0 + k, isArr = r.h === h && r.at < 1440, isPin = r.s.pin != null && Math.floor(r.s.pin / 60) === h;
        const f = v === null ? null : mx === mn ? 0.5 : (v - mn) / (mx - mn);
        const tip = `${hourT(h)} · ${v === null ? T("인구 자료 없음") : fmtN(v) + " " + T("명/km²")}${isPin ? " · 📌" : ""} — ${T("눌러서 이 시각에 도착하도록 고정")}`;
        return `<button type="button" class="c ${isArr ? "arr" : ""} ${isPin ? "pin" : ""} ${v === null ? "na" : ""}" data-pin="${r.i}" data-h="${h}" style="${f === null ? "" : `background:${shade(f)}`}" title="${escH(tip)}" aria-label="${escH(tip)}">${isPin ? "📌" : isArr ? "▼" : ""}</button>`;
      }).join("");
      const q = r.quiet ? `<span class="dim">😌 ${T("가장 한산: {h}", { h: hourT(r.quiet.h) })}</span>` : "";
      return `<div class="row"><div class="nm"><b>${r.i + 1}</b> <span class="fx-keep">${escH(r.s.n)}</span><small><span class="fx-keep">${escH(r.d.name)}</span> · ${T("도착")} ${hhmm(r.at)}${r.wait ? ` · ⏳ ${T("{n}분 기다림", { n: r.wait })}` : ""}${r.late ? ` · <b class="bad">${T("고정 시각보다 늦음")}</b>` : ""}</small></div>
        <div class="strip">${cells}</div>
        <div class="act">${r.s.pin != null ? `<button type="button" class="ghost" data-unpin="${r.i}">📌 ${T("고정 풀기")}</button>` : q}</div></div>`;
    }).join("");
    // 하루 시간표 막대
    const [sh, sm] = TRIP.start.split(":").map(Number), t0 = sh * 60 + sm, last = R[R.length - 1], t1 = last.at + TRIP.stay;
    const span = Math.max(60, t1 - t0), X = (t) => ((t - t0) / span) * 100;
    let segs = "", prevEnd = t0;
    R.forEach((r) => {
      const moveEnd = r.at - r.wait;
      if (r.i > 0 && moveEnd > prevEnd) segs += `<i class="mv" style="left:${X(prevEnd)}%;width:${X(moveEnd) - X(prevEnd)}%" title="${T("이동")} ${Math.round(moveEnd - prevEnd)}${T("분")}"></i>`;
      if (r.wait) segs += `<i class="wt" style="left:${X(moveEnd)}%;width:${X(r.at) - X(moveEnd)}%" title="${T("기다림")} ${r.wait}${T("분")}"></i>`;
      segs += `<i class="st" style="left:${X(r.at)}%;width:${X(r.at + TRIP.stay) - X(r.at)}%" title="${escH(r.s.n)} ${hhmm(r.at)}–${hhmm(r.at + TRIP.stay)}"><b>${r.i + 1}</b></i>`;
      prevEnd = r.at + TRIP.stay;
    });
    let ticks = ""; for (let t = Math.ceil(t0 / 60) * 60; t <= t1; t += span > 600 ? 120 : 60) ticks += `<span style="left:${X(t)}%">${String(Math.floor(t / 60) % 24).padStart(2, "0")}</span>`;
    const pins = items.some((s) => s.pin != null);
    box.innerHTML = `<h4>🕒 ${T("시간대별 계획 — 언제 도착하면 덜 붐빌까?")}</h4>
      <p class="note">${T("칸 색 = 그 동의 하루(8~22시) 중 붐비는 정도 (초록 한산 → 빨강 붐빔). ▼ = 지금 계획의 도착 시각. 칸을 누르면 그 시각에 도착하도록 📌 고정해요 — 일찍 도착하면 기다리는 시간이 생겨요.")}
        ${P ? "" : `<b>${T("생활인구 파일을 넣으면 색이 보여요.")}</b>`} <span class="dim">(${wkT(wk)})</span></p>
      <div class="fx-tlgrid"><div class="row hd"><div class="nm"></div><div class="strip">${Array.from({ length: H1 - H0 + 1 }, (_, k) => `<span>${H0 + k}</span>`).join("")}</div><div class="act"></div></div>${rows}</div>
      <div class="fx-day"><div class="lab">${T("하루 시간표")} <span class="dim">${hhmm(t0)} → ${hhmm(t1)}</span></div><div class="bar">${segs}</div><div class="ticks">${ticks}</div>
        <div class="lg"><span><i class="st"></i>${T("머무름")}</span><span><i class="mv"></i>${T("이동")}</span><span><i class="wt"></i>${T("기다림")}</span>
        ${pins ? `<button type="button" class="ghost" data-unpin="all">${T("고정 모두 풀기")}</button>` : ""}</div></div>`;
  }
  document.addEventListener("click", (e) => {
    const c = e.target.closest("#fx-tl [data-pin]");
    if (c) { const s = TRIP.items[+c.dataset.pin], h = +c.dataset.h; if (!s) return; s.pin = s.pin != null && Math.floor(s.pin / 60) === h ? null : h * 60; TRIP.msg = ""; TRIP.render(); return; }
    const u = e.target.closest("#fx-tl [data-unpin]");
    if (u) { if (u.dataset.unpin === "all") TRIP.items.forEach((s) => { s.pin = null; }); else { const s = TRIP.items[+u.dataset.unpin]; if (s) s.pin = null; } TRIP.render(); }
  });

  // ===================================================================
  // 4. 여행 도우미 대화창 (규칙으로 움직임, AI 아님)
  // ===================================================================
  const CH = { open: false, step: 0, a: {}, log: [] };
  const say = (who, f) => CH.log.push({ who, f });
  function chatReset() {
    CH.step = 0; CH.a = {}; CH.log = [];
    say("bot", () => T("안녕! 나는 여행 도우미야 🧭 (AI가 아니라 정해진 규칙으로 움직여요). 어떤 여행을 하고 싶어?"));
  }
  function bestGu(catId) {
    const A2 = analysis2("", catId, -1); if (!A2) return null;
    const by = new Map(); for (const r of A2.rows) by.set(r.d.gu, (by.get(r.d.gu) || 0) + r.n);
    return [...by].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "ko"))[0];
  }
  function chatOpts() {
    const a = CH.a;
    switch (CH.step) {
      case 0: return CATS.map((c) => `<button type="button" data-ch="cat" data-v="${c.id}">${catT(c.id)}</button>`).join("");
      case 1: return `<button type="button" data-ch="wk" data-v="0">${T("평일")}</button><button type="button" data-ch="wk" data-v="1">${T("주말")}</button>`;
      case 2: return [9, 10, 11, 13, 15, 17, 19].map((h) => `<button type="button" data-ch="hour" data-v="${h}">${hourT(h)}</button>`).join("");
      case 3: return `<select data-ch="gu" class="fx-keep"><option value="">${T("구 고르기…")}</option>${DONG.gus.map((g) => `<option value="${g}">${g}</option>`).join("")}</select>
        <button type="button" data-ch="gu" data-v="?">🤔 ${T("모르겠어 — 자료로 골라 줘")}</button>`;
      case 4: return [2, 3, 4, 5].map((n) => `<button type="button" data-ch="n" data-v="${n}">${T("{n}곳", { n })}</button>`).join("");
      case 5: return `${a.noDraft ? "" : `<button type="button" class="go" data-ch="draft">🪄 ${T("일정 초안 만들기 (③)")}</button>`}<button type="button" data-ch="view">🗺️ ${T("지도로 보기 (②)")}</button><button type="button" class="ghost" data-ch="again">↻ ${T("처음부터")}</button>`;
      default: return `<button type="button" class="ghost" data-ch="again">↻ ${T("처음부터")}</button>`;
    }
  }
  function mix(cat, n) { // 고른 목적이 절반 넘게, 남은 자리는 먹기 → 쇼핑 → 놀거리 → 박물관 순 (한 분류 최대 3곳, 자료 파일이 있는 분류만)
    const has = (id) => { const c = CATS.find((x) => x.id === id); return !!(c && DATA[c.src]); };
    const A = { museum: 0, eat: 0, buy: 0, stay: 0, play: 0, store: 0 };
    if (!has(cat)) return null;
    A[cat] = Math.min(3, Math.max(1, Math.ceil(n * 0.6)));
    let left = n - A[cat];
    for (const k of ["eat", "buy", "play", "museum", "store"]) { if (!left) break; if (k === cat || !has(k)) continue; const add = Math.min(left, 3 - A[k], k === "eat" ? 2 : 1); A[k] += add; left -= add; }
    if (left) A[cat] = Math.min(3, A[cat] + left);
    return A;
  }
  function renderChat() {
    const p = $("#fx-chat"); if (!p) return;
    p.classList.toggle("open", CH.open);
    $("#fx-chat-btn")?.classList.toggle("on", CH.open);
    if (!CH.open) return;
    p.innerHTML = `<div class="hd"><b>💬 ${T("여행 도우미")}</b><span class="dim">${T("규칙 기반 · 인터넷 안 씀")}</span><button type="button" data-ch="x" aria-label="${T("닫기")}">✕</button></div>
      <div class="log">${CH.log.map((m) => `<div class="m ${m.who}">${m.f()}</div>`).join("")}</div>
      <div class="opts">${chatOpts()}</div>`;
    const lg = p.querySelector(".log"); lg.scrollTop = lg.scrollHeight;
  }
  function setFilters(f) {
    const g = $("#c-gu"); if (g && f.gu !== undefined && g.value !== f.gu) { g.value = f.gu; g.dispatchEvent(new Event("change")); }
    if (f.cat) $(`#controls [data-cat="${f.cat}"]`)?.click();
    if (f.wk !== undefined) $(`#controls [data-wk="${f.wk}"]`)?.click();
    if (f.hour !== undefined) { const r = $("#c-hour"); if (r) { r.value = f.hour; r.dispatchEvent(new Event("input")); } }
  }
  function chatPick(k, v) {
    const a = CH.a;
    if (k === "cat") { a.cat = v; say("me", () => catT(v)); say("bot", () => T("좋아! 평일에 갈까, 주말에 갈까?")); CH.step = 1; }
    else if (k === "wk") { a.wk = +v; say("me", () => wkT(+v)); say("bot", () => T("몇 시에 출발할까?")); CH.step = 2; }
    else if (k === "hour") { a.hour = +v; say("me", () => hourT(+v)); say("bot", () => T("어느 구로 갈까? 모르겠으면 자료로 골라 줄게.")); CH.step = 3; }
    else if (k === "gu") {
      if (v === "?") {
        const b = bestGu(a.cat);
        say("me", () => T("모르겠어"));
        if (!b) { say("bot", () => T("{cat} 자료 파일이 없어서 고를 수 없어. ① 자료 넣기에서 넣거나, 구를 직접 골라 줘.", { cat: catT(a.cat) })); return renderChat(); }
        a.gu = b[0];
        say("bot", () => T("자료로 보면 <b>{gu}</b>에 {cat} 시설이 가장 많아 ({n}곳). 여기로 할게! (추천이 아니라 개수로 고른 거야)", { gu: b[0], cat: catT(a.cat), n: fmtN(b[1]) }));
      } else { if (!v) return; a.gu = v; say("me", () => v); }
      say("bot", () => T("몇 곳 들를까?")); CH.step = 4;
    } else if (k === "n") {
      a.n = +v; a.mix = mix(a.cat, a.n);
      say("me", () => T("{n}곳", { n: v }));
      if (!a.mix) { say("bot", () => T("{cat} 자료 파일이 없어서 일정 초안은 못 만들어. 지도로 보기는 할 수 있어!", { cat: catT(a.cat) })); CH.step = 5; a.noDraft = true; return renderChat(); }
      say("bot", () => T("정리하면: <b>{gu}</b> · {wk} {h} 출발 · {mix}. 여행계획 초안은 도착 시각에 덜 붐비는 동을 골라서 짜 줘.", {
        gu: a.gu, wk: wkT(a.wk), h: hourT(a.hour),
        mix: Object.entries(a.mix).filter(([, n]) => n).map(([c, n]) => `${catT(c)} ${n}`).join(" + "),
      }));
      CH.step = 5;
    } else if (k === "view") {
      setFilters({ gu: a.gu, cat: a.cat, wk: a.wk, hour: a.hour });
      STEPS.go(2); emit("chat"); CH.open = false;
    } else if (k === "draft") {
      setFilters({ gu: a.gu, cat: a.cat, wk: a.wk, hour: a.hour });
      Object.assign(TRIP.auto, a.mix); TRIP.start = `${String(a.hour).padStart(2, "0")}:00`;
      const had = TRIP.items.length;
      STEPS.go(3);
      setTimeout(() => { TRIP.autoDraft(); }, 50);
      say("bot", () => (had ? T("③ 여행계획에 초안을 만들었어! 원래 담겨 있던 첫 장소에서 출발했어. 칸을 눌러 도착 시각을 📌 고정해 봐.") : T("③ 여행계획에 초안을 만들었어! 아래 '시간대별 계획'에서 칸을 눌러 도착 시각을 📌 고정해 봐.")));
      emit("chat"); CH.step = 6; CH.open = false;
    } else if (k === "again") chatReset();
    else if (k === "x") CH.open = false;
    renderChat();
  }
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-ch]"); if (!b || b.tagName === "SELECT") return;
    chatPick(b.dataset.ch, b.dataset.v);
  });
  document.addEventListener("change", (e) => { if (e.target.matches("select[data-ch]")) chatPick("gu", e.target.value); });

  // ===================================================================
  // 5. 내 위치 (지도 위 📍 버튼): 한 번 찾기 + 계속 따라가기, 계획한 장소 80m 안에 오면 도착
  // ===================================================================
  const SEOUL = [126.76, 37.41, 127.19, 37.72];
  const LOC = { pos: null, mk: null, watch: null, di: -1, hit: new Set() };
  const FXLOC = { get pos() { return LOC.pos; }, inSeoul: () => !!LOC.pos && LOC.pos.lon > SEOUL[0] && LOC.pos.lon < SEOUL[2] && LOC.pos.lat > SEOUL[1] && LOC.pos.lat < SEOUL[3] };
  window.FXLOC = FXLOC;
  function locInfo(html, cls = "") { const b = $("#fx-locinfo"); if (!b) return; b.className = "fx-locinfo on " + cls; b.innerHTML = html + `<button type="button" data-loc="hide" aria-label="${T("닫기")}">✕</button>`; }
  function locLabel() {
    const b = $("#fx-loc"); if (!b) return;
    b.textContent = LOC.watch !== null ? "📍 " + T("따라가는 중 · 끄기") : "📍 " + T("내 위치");
    b.classList.toggle("on", LOC.watch !== null);
  }
  function onPos(p) {
    const first = !LOC.pos;
    LOC.pos = { lon: p.coords.longitude, lat: p.coords.latitude, acc: Math.round(p.coords.accuracy || 0) };
    if (MAP.ready) {
      if (!LOC.mk) { const el = document.createElement("div"); el.className = "fx-me"; el.innerHTML = "<i></i>"; LOC.mk = new maplibregl.Marker({ element: el }).setLngLat([LOC.pos.lon, LOC.pos.lat]).addTo(MAP.map); }
      else LOC.mk.setLngLat([LOC.pos.lon, LOC.pos.lat]);
    }
    if (!FXLOC.inSeoul()) { locInfo(`📍 ${T("서울 밖이에요 — 이 앱의 자료는 서울 427개 동만 있어요.")} <span class="dim">(±${LOC.pos.acc}m)</span>`, "warn"); return; }
    const di = findDong(LOC.pos.lon, LOC.pos.lat);
    if (di < 0) { locInfo(`📍 ${T("동 경계 밖이에요 (강·산일 수 있어요).")}`); return; }
    const d = DONG.list[di], now = new Date(), h = now.getHours(), wk = now.getDay() === 0 || now.getDay() === 6 ? 1 : 0;
    if (di !== LOC.di) {
      LOC.di = di;
      const v = densAt(di, h, wk), A1 = DATA.pop ? analysis1(d.gu, h, wk) : null, rk = A1 ? A1.rows.findIndex((r) => r.d.i === di) : -1;
      locInfo(`<b>📍 <span class="fx-keep">${escH(d.gu)} ${escH(d.name)}</span></b> <span class="dim">(±${LOC.pos.acc}m)</span><br>
        ${v === null ? T(DATA.pop ? "인구 자료 없음" : "생활인구 파일을 넣으면 붐빔이 보여요") : T("2026년 7월 {wk} {h} 평균: {v}명/km² · 구 안 {r}/{n}위", { wk: wkT(wk), h: hourT(h), v: fmtN(v), r: rk + 1, n: A1.rows.length })}
        <br><button type="button" data-loc="now">${T("지금 시각으로 지도 보기")}</button>`);
      if (first || UI.gu !== d.gu) { const g = $("#c-gu"); if (g) { g.value = d.gu; g.dispatchEvent(new Event("change")); } }
      if (first && MAP.ready) MAP.map.easeTo({ center: [LOC.pos.lon, LOC.pos.lat], zoom: Math.max(MAP.map.getZoom(), 14.5), duration: calm() ? 0 : 700 });
    }
    // 계획한 장소 가까이 오면 도착 (80m)
    TRIP.items.forEach((s, i) => {
      const k = `${s.n}|${s.lon}|${s.lat}`; if (LOC.hit.has(k)) return;
      if (dist(LOC.pos, s) * 1000 <= Math.max(80, Math.min(LOC.pos.acc, 150))) { LOC.hit.add(k); FXGAME.arrive(s, i, { di: s.di, via: "gps" }); }
    });
  }
  function onErr(err) {
    const m = { 1: "위치 권한을 허용하지 않았어요. 브라우저 주소창 옆 설정에서 바꿀 수 있어요.", 2: "위치를 찾지 못했어요 (GPS·와이파이 확인).", 3: "위치를 찾는 데 시간이 너무 걸렸어요. 다시 눌러 보세요." }[err && err.code] || "위치를 찾지 못했어요.";
    locInfo("📍 " + T(m), "warn");
    if (LOC.watch !== null) { navigator.geolocation.clearWatch(LOC.watch); LOC.watch = null; locLabel(); }
  }
  function locToggle() {
    if (!navigator.geolocation) { locInfo("📍 " + T("이 브라우저는 위치 기능이 없어요."), "warn"); return; }
    if (LOC.watch !== null) { navigator.geolocation.clearWatch(LOC.watch); LOC.watch = null; if (LOC.mk) { LOC.mk.remove(); LOC.mk = null; } LOC.pos = null; LOC.di = -1; locLabel(); $("#fx-locinfo")?.classList.remove("on"); return; }
    locInfo("📍 " + T("위치를 찾는 중… (위치는 이 브라우저 안에서만 쓰고 저장하거나 보내지 않아요)"));
    LOC.watch = navigator.geolocation.watchPosition(onPos, onErr, { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 });
    locLabel();
  }
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-loc]"); if (!b) return;
    if (b.dataset.loc === "hide") $("#fx-locinfo")?.classList.remove("on");
    if (b.dataset.loc === "now") { const n = new Date(); setFilters({ wk: n.getDay() === 0 || n.getDay() === 6 ? 1 : 0, hour: n.getHours() }); }
  });

  // ===================================================================
  // 6. 화면 붙이기
  // ===================================================================
  document.addEventListener("DOMContentLoaded", () => {
    seedQuests();
    document.body.insertAdjacentHTML("beforeend", `<button type="button" id="fx-note-btn"></button><div id="fx-note"></div><div id="fx-game"></div>
      <button type="button" id="fx-chat-btn" aria-label="여행 도우미">💬<span>${T("여행 도우미")}</span></button><div id="fx-chat" aria-live="polite"></div>`);
    chip(0); chatReset();
    $("#fx-note-btn").addEventListener("click", openNote);
    $("#fx-chat-btn").addEventListener("click", () => { CH.open = !CH.open; renderChat(); });
    $("#fx-note").addEventListener("click", (e) => {
      if (e.target.id === "fx-note" || e.target.closest('[data-note="x"]')) { $("#fx-note").classList.remove("open"); return; }
      if (e.target.closest('[data-note="reset"]') && confirm(T("포인트·퀘스트·장소 도장을 모두 지울까요?"))) { NB.p = 0; NB.st = {}; NB.day = ""; NB.q = []; seedQuests(); saveNB(); chip(0); openNote(); }
    });
    $("#fx-note").addEventListener("change", async (e) => {
      const k = e.target.dataset.note;
      if (k === "game") { NB.game = e.target.checked; saveNB(); }
      if (k === "noti") {
        NB.noti = e.target.checked;
        if (NB.noti && "Notification" in window && Notification.permission === "default") { try { await Notification.requestPermission(); } catch (er) { /* 무시 */ } }
        if (NB.noti && (!("Notification" in window) || Notification.permission !== "granted")) { NB.noti = false; e.target.checked = false; alert(T("이 브라우저에서는 알림을 켤 수 없어요. 앱 안의 도착 알림은 그대로 나와요.")); }
        saveNB();
      }
    });
    $("#fx-game").addEventListener("click", (e) => {
      const b = e.target.closest("[data-g]"); if (!b || !G.cur) return;
      const k = b.dataset.g;
      if (k === "close") return closeGame();
      if (G.cur.done) return;
      if (k === "tap") { G.cur.taps++; if (G.cur.taps >= G.cur.m.need) finish(true); else renderGame(); return; }
      finish(+k === G.cur.m.ans, { pick: +k });
    });
    document.addEventListener("keydown", (e) => {
      if (!G.cur) return;
      if (e.key === "Escape" || (e.key === "Enter" && G.cur.done)) { e.preventDefault(); closeGame(); return; }
      if (!G.cur.done && G.cur.m && G.cur.m.opts && /^[1-4]$/.test(e.key) && +e.key <= G.cur.m.opts.length) { e.preventDefault(); finish(+e.key - 1 === G.cur.m.ans, { pick: +e.key - 1 }); }
      if (!G.cur.done && G.cur.m && G.cur.m.tap && e.key === " ") { e.preventDefault(); G.cur.taps++; if (G.cur.taps >= G.cur.m.need) finish(true); else renderGame(); }
    }, true);
    // ② 분석창 PDF 저장 버튼
    $("#explain")?.insertAdjacentHTML("afterend", `<div class="fx-pdfbar"><button type="button" id="fx-pdf2">📄 ${T("이 분석을 PDF로 저장")}</button>
      <span class="dim">${T("지금 고른 조건 그대로 보고서를 만들어요. ④에서 쓴 해석도 함께 들어가요.")}</span></div>`);
    $("#fx-pdf2")?.addEventListener("click", () => REPORT.print());
    // 내 위치
    $(".mapwrap")?.insertAdjacentHTML("beforeend", `<button type="button" id="fx-loc"></button><div id="fx-locinfo" class="fx-locinfo"></div>`);
    locLabel();
    $("#fx-loc")?.addEventListener("click", locToggle);
    // 담기 = 포인트
    const origAdd = TRIP.add.bind(TRIP);
    TRIP.add = function (s) { const n = this.items.length; origAdd(s); if (this.items.length > n) emit("pick"); };
    // 계획표가 다시 그려질 때 시간대별 계획도
    const origRender = TRIP.render.bind(TRIP);
    TRIP.render = function () { origRender(); renderTL(); };
    renderTL();
    document.addEventListener("fx-lang", () => {
      chip(0); renderChat(); renderTL(); locLabel();
      const b2 = $("#fx-chat-btn span"); if (b2) b2.textContent = T("여행 도우미");
      const p2 = $("#fx-pdf2"); if (p2) { p2.textContent = "📄 " + T("이 분석을 PDF로 저장"); p2.nextElementSibling.textContent = T("지금 고른 조건 그대로 보고서를 만들어요. ④에서 쓴 해석도 함께 들어가요."); }
      if ($("#fx-note.open")) openNote();
      if (G.cur) renderGame();
    });
  });
})();
