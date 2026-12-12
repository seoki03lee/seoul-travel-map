// v10: 3D 지도에서 버스 몰기 — W/S 앞뒤, A/D 방향, Shift 빨리, Space 경적, Esc 내리기 (방향키도 됨)
//  - 카메라가 버스 뒤를 따라가고, 지나가는 동의 이름과 '지금 시간대 붐빔'을 보여 줌
//  - 다른 구로 넘어가면 '어디?'가 그 구로 바뀌어 건물·그래프도 따라 바뀜
//  - 여행계획에 담은 장소가 있으면 순서대로 '정류장'이 되어 방향 화살표로 안내
//  - 속도는 게임용 (실제 버스 속도 아님). 건물·길과 부딪히지 않고 자유롭게 다님
"use strict";
(() => {
  const $ = (s) => document.querySelector(s);
  const M_LAT = 111320, BOUND = [126.76, 37.41, 127.19, 37.72];
  const BUS = { on: false, lon: 0, lat: 0, head: 0, v: 0, keys: new Set(), raf: 0, t: 0, di: -1, gu: "", seen: new Set(), stop: 0, mk: null, horn: 0, checkT: 0 };
  window.FX && FX.addMissions([{ id: "bus", ico: "🚌", c: "#1a6e3a", name: "버스 기사", hint: "3D 지도에서 버스로 동 5곳 지나기" }]);

  // 위에서 내려다본 버스 그림 (앞이 위쪽)
  const BUS_SVG = `<svg viewBox="0 0 40 84" width="40" height="84" aria-hidden="true">
    <rect x="3" y="3" width="34" height="78" rx="8" fill="#3aa14a" stroke="#1d5f28" stroke-width="2.5"/>
    <rect x="7" y="6" width="26" height="12" rx="4" fill="#bfe6ff" stroke="#1d5f28" stroke-width="1.5"/>
    <rect x="7" y="22" width="26" height="50" rx="3" fill="#56c062"/>
    <rect x="9" y="27" width="22" height="6" rx="2" fill="#fff" opacity=".85"/><rect x="9" y="38" width="22" height="6" rx="2" fill="#fff" opacity=".85"/>
    <rect x="9" y="49" width="22" height="6" rx="2" fill="#fff" opacity=".85"/><rect x="9" y="60" width="22" height="6" rx="2" fill="#fff" opacity=".85"/>
    <circle cx="9" cy="5" r="2.2" fill="#fff6b0"/><circle cx="31" cy="5" r="2.2" fill="#fff6b0"/>
    <rect x="6" y="78" width="6" height="3" rx="1" fill="#e74c3c"/><rect x="28" y="78" width="6" height="3" rx="1" fill="#e74c3c"/>
  </svg><span class="fx-honk">빵빵!</span>`;

  // v11: 탈것 고르기 (속도는 게임용, m/s)
  const MODES = { bus: { ico: "🚌", name: "버스", max: 70, fast: 160, acc: 45, turn: 95 }, bike: { ico: "🚲", name: "자전거", max: 22, fast: 45, acc: 30, turn: 130 }, walk: { ico: "🚶", name: "걷기", max: 7, fast: 16, acc: 20, turn: 170 } };
  BUS.mode = "bus";
  const MD = () => MODES[BUS.mode];
  const keyMap = { KeyW: "f", ArrowUp: "f", KeyS: "b", ArrowDown: "b", KeyA: "l", ArrowLeft: "l", KeyD: "r", ArrowRight: "r", ShiftLeft: "fast", ShiftRight: "fast" };
  const typing = (e) => e.target.closest && e.target.closest("input, textarea, select, [contenteditable]");
  document.addEventListener("keydown", (e) => {
    if (!BUS.on || typing(e) || (window.FXGAME && FXGAME.busy)) return;
    if (e.code === "Escape") { stop(); e.preventDefault(); return; }
    if (e.code === "Space") { honk(); e.preventDefault(); return; }
    const k = keyMap[e.code]; if (!k) return; // 한글 입력 상태여도 e.code로 받음
    BUS.keys.add(k); e.preventDefault();
  });
  document.addEventListener("keyup", (e) => { const k = keyMap[e.code]; if (k) BUS.keys.delete(k); });
  window.addEventListener("blur", () => BUS.keys.clear());

  function honk() {
    const h = BUS.mk && BUS.mk.getElement().querySelector(".fx-honk"); if (!h) return;
    h.classList.remove("on"); void h.offsetWidth; h.classList.add("on");
  }
  const bearingTo = (a, b) => { const y = (b.lon - a.lon) * Math.cos((a.lat * Math.PI) / 180), x = b.lat - a.lat; return (Math.atan2(y, x) * 180) / Math.PI; };
  const meters = (a, b) => Math.hypot((b.lon - a.lon) * M_LAT * Math.cos((a.lat * Math.PI) / 180), (b.lat - a.lat) * M_LAT);
  const densNow = (di) => { const P = DATA.pop; if (!P || di < 0) return null; const d = DONG.list[di], j = (di * 24 + UI.hour) * 2 + UI.wk; return P.cnt[j] ? P.sum[j] / P.cnt[j] / d.area : null; };

  // 지금 있는 동이 '어디?'에 고른 구 안에서 몇 번째로 붐비는지 → 표정
  function crowdFace(di) {
    const v = densNow(di); if (v === null) return DATA.pop ? "❔ " + T("인구 자료 없음") : "🔒 " + T("생활인구 파일을 넣으면 붐빔이 보여요");
    const A = analysis1(DONG.list[di].gu, UI.hour, UI.wk), i = A.rows.findIndex((r) => r.d.i === di), q = (i + 1) / A.rows.length;
    const f = q <= 0.25 ? "😵 " + T("북적북적") : q <= 0.6 ? "😐 " + T("보통") : "😌 " + T("한산");
    return `${f} <span class="dim">${fmtN(v)}${I18N.lang === "ko" ? "" : " "}${T("명/km²")} · ${T("구 안 {a}/{b}위", { a: i + 1, b: A.rows.length })}</span>`;
  }

  function hud() {
    const el = $(".fx-bushud"); if (!el) return;
    const d = BUS.di >= 0 ? DONG.list[BUS.di] : null, kmh = Math.round(Math.abs(BUS.v) * 3.6);
    let nav = "";
    if (TRIP.items.length) {
      if (BUS.stop >= TRIP.items.length) nav = `<div class="nav">🏁 ${T("모든 정류장 도착!")} <button type="button" data-busstop="0">${T("처음부터")}</button></div>`;
      else {
        const s = TRIP.items[BUS.stop], m = meters(BUS, s), rel = bearingTo(BUS, s) - BUS.head;
        nav = `<div class="nav"><span class="arrow" style="transform:rotate(${rel}deg)">⬆</span> ${T("다음 정류장")} <b>${BUS.stop + 1}. ${escH(s.n)}</b> · ${m >= 1000 ? fmtN(m / 1000, 1) + "km" : Math.round(m) + "m"}</div>`;
      }
    } else nav = `<div class="nav dim">${T("③ 여행계획에 장소를 담으면 정류장으로 안내해요")}</div>`;
    el.innerHTML = `<div class="top"><b>${MD().ico} ${d ? `${escH(d.gu)} ${escH(d.name)}` : T("서울 밖이에요")}</b><span class="spd">${kmh}<small>km/h</small></span></div>
      ${d ? `<div class="crowd">${T(UI.wk ? "주말" : "평일")} ${hourT(UI.hour)} ${T("붐빔")}: ${crowdFace(BUS.di)}</div>` : ""}${nav}
      <div class="keys"><kbd>W</kbd><kbd>S</kbd> ${T("앞뒤")} · <kbd>A</kbd><kbd>D</kbd> ${T("방향")} · <kbd>Shift</kbd> ${T("빨리")} · <kbd>Space</kbd> ${T("경적")} · <kbd>Esc</kbd> ${T("내리기")} <span class="dim">· ${T("동 {n}곳 지남", { n: BUS.seen.size })}</span></div>`;
  }

  // 지금 위치의 동 확인 (0.25초마다)
  function where() {
    const di = findDong(BUS.lon, BUS.lat);
    if (di !== BUS.di) {
      BUS.di = di;
      if (di >= 0) {
        const d = DONG.list[di];
        if (!BUS.seen.has(di)) { BUS.seen.add(di); window.FXEV && FXEV.emit("busdong"); window.FXPLAY && FXPLAY.collect(di); if (BUS.seen.size >= 5) window.FX && FX.unlock("bus"); }
        // 다른 구로 넘어가면 '어디?'도 그 구로 (건물·그래프·동 이름이 따라 바뀜, 카메라는 버스가 잡고 있음)
        if (d.gu !== UI.gu) { UI.gu = d.gu; const s = $("#c-gu"); if (s) s.value = d.gu; renderAll(); }
        const tag = $(".fx-busdong"); if (tag) { tag.textContent = `📍 ${d.name}`; tag.classList.remove("on"); void tag.offsetWidth; tag.classList.add("on"); }
      }
    }
    // 정류장 도착 (40m 안)
    if (TRIP.items.length && BUS.stop < TRIP.items.length && meters(BUS, TRIP.items[BUS.stop]) < 40) {
      const s = TRIP.items[BUS.stop]; BUS.stop++; honk();
      BUS.v = 0; BUS.keys.clear();
      window.FXGAME && FXGAME.arrive(s, BUS.stop - 1, { di: s.di, via: "bus" }); // v11: 도착 알림 + 게임
      const tag = $(".fx-busdong"); if (tag) { tag.textContent = `🛎️ ${s.n} ${T("도착!")}`; tag.classList.remove("on"); void tag.offsetWidth; tag.classList.add("on"); }
      const r = $("#map").getBoundingClientRect(); window.FX && FX.confetti(r.left + r.width / 2, r.top + r.height / 2, 40);
    }
    hud();
  }

  function frame(now) {
    const dt = Math.min(0.05, (now - (BUS.t || now)) / 1000); BUS.t = now;
    const K = BUS.keys, M = MD(), max = K.has("fast") ? M.fast : M.max; // m/s (게임 속도)
    if (window.FXGAME && FXGAME.busy) K.clear();
    if (K.has("f")) BUS.v = Math.min(max, BUS.v + (BUS.v < 0 ? 140 : M.acc) * dt);
    else if (K.has("b")) BUS.v = Math.max(-Math.min(25, M.max), BUS.v - (BUS.v > 0 ? 140 : 30) * dt);
    else BUS.v -= Math.sign(BUS.v) * Math.min(Math.abs(BUS.v), 35 * dt); // 저절로 서서히 멈춤
    if (BUS.v > max) BUS.v = Math.max(max, BUS.v - 90 * dt);
    const turn = (K.has("r") ? 1 : 0) - (K.has("l") ? 1 : 0);
    BUS.head = (BUS.head + turn * M.turn * dt * Math.min(1, Math.abs(BUS.v) / Math.min(12, M.max)) * Math.sign(BUS.v || 1) + 360) % 360;
    const h = (BUS.head * Math.PI) / 180;
    BUS.lat += (BUS.v * dt * Math.cos(h)) / M_LAT;
    BUS.lon += (BUS.v * dt * Math.sin(h)) / (M_LAT * Math.cos((BUS.lat * Math.PI) / 180));
    BUS.lon = Math.max(BOUND[0], Math.min(BOUND[2], BUS.lon)); BUS.lat = Math.max(BOUND[1], Math.min(BOUND[3], BUS.lat));
    BUS.mk.setLngLat([BUS.lon, BUS.lat]).setRotation(BUS.mode === "bus" ? BUS.head : 0);
    // 카메라: 버스 뒤에서 따라감 (빠를수록 조금 멀리)
    MAP.map.jumpTo({ center: [BUS.lon, BUS.lat], bearing: BUS.head, pitch: 62, zoom: Math.max(14.6, BUS.zoom - Math.abs(BUS.v) / 160 + (BUS.mode === "walk" ? 0.8 : BUS.mode === "bike" ? 0.4 : 0)),
      padding: { top: MAP.map.getContainer().clientHeight * 0.38, bottom: 0, left: 0, right: 0 } }); // 버스를 화면 아래쪽에 두고 앞을 넓게 보여 줌
    if (now - BUS.checkT > 250) { BUS.checkT = now; where(); }
    BUS.raf = requestAnimationFrame(frame);
  }

  function start() {
    if (BUS.on || !MAP.ready) return;
    const go = () => {
      const map = MAP.map, me = window.FXLOC && FXLOC.inSeoul() ? FXLOC.pos : null, c = me ? { lng: me.lon, lat: me.lat } : map.getCenter(); // v11: 내 위치가 서울 안이면 거기서 출발
      Object.assign(BUS, { on: true, lon: c.lng, lat: c.lat, head: map.getBearing(), v: 0, t: 0, di: -2, stop: 0, zoom: 16.2 });
      BUS.keys.clear();
      const el = document.createElement("div"); el.className = "fx-busmk fx-mode-" + BUS.mode;
      el.innerHTML = BUS.mode === "bus" ? BUS_SVG : `<span class="fx-rider">${MD().ico}</span><span class="fx-honk">${BUS.mode === "bike" ? T("따릉따릉!") : T("안녕!")}</span>`;
      BUS.mk = new maplibregl.Marker({ element: el, rotationAlignment: BUS.mode === "bus" ? "map" : "viewport", pitchAlignment: BUS.mode === "bus" ? "map" : "viewport" }).setLngLat([c.lng, c.lat]).addTo(map);
      ["dragPan", "dragRotate", "keyboard", "doubleClickZoom", "touchZoomRotate"].forEach((k) => map[k] && map[k].disable());
      // 휠로 확대·축소는 버스 카메라 거리로
      BUS.wheel = (e) => { e.preventDefault(); BUS.zoom = Math.max(14.8, Math.min(18, BUS.zoom - e.deltaY / 400)); };
      map.getCanvasContainer().addEventListener("wheel", BUS.wheel, { passive: false });
      map.scrollZoom.disable();
      $(".mapwrap").classList.add("fx-driving");
      $("#fx-busbtn").textContent = "🚏 " + T("내리기"); $("#fx-mode").disabled = true;
      if (MAP.pop) MAP.pop.remove();
      $("#map").scrollIntoView({ behavior: "smooth", block: "center" });
      document.activeElement && document.activeElement.blur && document.activeElement.blur(); // 버튼에 남은 포커스 때문에 Space가 버튼을 누르지 않게
      where();
      BUS.raf = requestAnimationFrame(frame);
    };
    // 2D면 3D로 바꾼 뒤 출발 (구를 안 골랐으면 지도 가운데의 구로)
    if (!UI.gu) { const c = MAP.map.getCenter(), di = findDong(c.lng, c.lat), gu = di >= 0 ? DONG.list[di].gu : "중구"; UI.gu = gu; $("#c-gu").value = gu; renderAll(); MAP.fit(); }
    if (UI.view !== "3d") { $('#maptools [data-vw="3d"]').click(); setTimeout(go, 750); } else setTimeout(go, UI.gu ? 0 : 750);
  }
  function busLabel() {
    const b = $("#fx-busbtn"), m = $("#fx-mode"); if (!b) return;
    if (!BUS.on) b.textContent = `${MD().ico} ${T(MD().name + " 타기")}`;
    if (m) m.textContent = `${T("탈것")}: ${MD().ico}`;
  }
  function stop() {
    if (!BUS.on) return;
    BUS.on = false; cancelAnimationFrame(BUS.raf); BUS.keys.clear();
    const map = MAP.map;
    if (BUS.mk) BUS.mk.remove(); BUS.mk = null;
    ["dragPan", "dragRotate", "keyboard", "doubleClickZoom", "touchZoomRotate", "scrollZoom"].forEach((k) => map[k] && map[k].enable());
    map.getCanvasContainer().removeEventListener("wheel", BUS.wheel);
    $(".mapwrap").classList.remove("fx-driving");
    busLabel(); $("#fx-mode").disabled = false;
    map.easeTo({ pitch: 55, zoom: Math.min(map.getZoom(), 15), padding: { top: 0, bottom: 0, left: 0, right: 0 }, duration: 600 });
  }

  document.addEventListener("DOMContentLoaded", () => {
    const w = $(".mapwrap"); if (!w) return;
    w.insertAdjacentHTML("beforeend", `<button type="button" id="fx-busbtn" title="W·A·S·D"></button><button type="button" id="fx-mode" title="🚌 / 🚲 / 🚶"></button>
      <div class="fx-bushud"></div><div class="fx-busdong"></div>`);
    busLabel();
    $("#fx-busbtn").addEventListener("click", () => (BUS.on ? stop() : start()));
    $("#fx-mode").addEventListener("click", () => { if (BUS.on) return; const k = Object.keys(MODES); BUS.mode = k[(k.indexOf(BUS.mode) + 1) % k.length]; busLabel(); });
    document.addEventListener("fx-lang", busLabel);
    // 2D 버튼을 누르거나 다른 단계로 가면 내림
    $("#maptools").addEventListener("click", (e) => { if (e.target.closest('[data-vw="2d"]')) stop(); });
    document.addEventListener("click", (e) => {
      if (e.target.closest("#stepnav [data-step], .go-step") && BUS.on) stop();
      const b = e.target.closest("[data-busstop]"); if (b) { BUS.stop = +b.dataset.busstop; hud(); }
    });
  });
})();
