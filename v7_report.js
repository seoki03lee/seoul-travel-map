// v7: PDF 저장 (v5와 같고, 인쇄 전에 지도가 다 그려질 때까지 기다림)
// v5: PDF 저장 — 화면에 안 보이는 '보고서' 영역(#report)을 인쇄 직전에 채워 그것만 인쇄한다. 구성은 계획표 6-4.
"use strict";

const REPORT = {
  pad2: (n) => String(n).padStart(2, "0"),
  teamName() { const t = document.querySelector("header .team .todo"); return t ? "팀명" : (document.querySelector("header .team")?.textContent.split("·")[0].trim() || "팀명"); },

  // 학생 해석 칸의 값 (줄바꿈 유지, 비면 '작성하지 않음')
  txt(id) { const v = (document.getElementById(id)?.value || "").trim(); return v ? escH(v).replace(/\n/g, "<br>") : `<span class="dim">(작성하지 않음)</span>`; },

  table(head, rows) {
    return `<table class="rt"><thead><tr>${head.map((h) => `<th${h.n ? ' class="num"' : ""}>${h.t}</th>`).join("")}</tr></thead><tbody>` +
      rows.map((r) => `<tr>${r.map((c, i) => `<td${head[i].n ? ' class="num"' : ""}>${c}</td>`).join("")}</tr>`).join("") + `</tbody></table>`;
  },
  // 화면의 분석 상자를 복사하되, 펼치는 표와 안내 문구는 빼고 같은 값의 표를 붙임
  block(id, tableHTML) {
    const el = document.getElementById(id).cloneNode(true);
    el.querySelectorAll("details, .sub").forEach((x) => x.remove());
    el.removeAttribute("id");
    return `<div class="r-block">${el.innerHTML}${tableHTML || ""}</div>`;
  },

  build() {
    const now = new Date(), P = this.pad2;
    const stamp = `${now.getFullYear()}-${P(now.getMonth() + 1)}-${P(now.getDate())} ${P(now.getHours())}:${P(now.getMinutes())}`;
    const A1 = analysis1(UI.gu, UI.hour, UI.wk), A2 = analysis2(UI.gu, UI.cat, UI.sub), A3 = analysis3(A1, A2);
    const files = ["shop", "pop", "museum", "store"].map((k) => DATA[k] && DATA[k].meta ? `${{ shop: "상가", pop: "생활인구", museum: "박물관·미술관", store: "대형점포·시장" }[k]}: ${escH(DATA[k].meta.file || "")} (${fmtN(DATA[k].meta.rows || 0)}행)` : null).filter(Boolean);
    const img = MAP.snapshot();
    const legend = document.getElementById("legend").innerHTML;

    let t1 = "", t2 = "", t3 = "";
    if (A1) { const s = UI.gu ? A1.rows : A1.rows.slice(0, 10); t1 = this.table([{ t: "순위" }, { t: "행정동" }, { t: "구" }, { t: "평균 생활인구(명)", n: 1 }, { t: "면적(km²)", n: 1 }, { t: "밀집도(명/km²)", n: 1 }], s.map((r, i) => [i + 1, escH(r.d.name), escH(r.d.gu), fmtN(r.avg, 2), fmtN(r.d.area, 3), fmtN(r.dens)])); }
    if (A2) { const s = UI.gu ? A2.rows : A2.rows.slice(0, 10); t2 = this.table([{ t: "순위" }, { t: "행정동" }, { t: "구" }, { t: "시설 수(곳)", n: 1 }], s.map((r, i) => [i + 1, escH(r.d.name), escH(r.d.gu), fmtN(r.n)])); }
    if (A3) { const s = UI.gu ? A3.rows : A3.both; t3 = (UI.gu ? "" : `<p class="src">서울 전체는 둘 다 상위인 ${A3.both.length}개 동만 표로 싣습니다.</p>`) + this.table([{ t: "행정동" }, { t: "구" }, { t: "밀집도(명/km²)", n: 1 }, { t: "밀집 순위", n: 1 }, { t: "시설 수(곳)", n: 1 }, { t: "시설 순위", n: 1 }, { t: "둘 다 상위" }], s.map((r) => [escH(r.d.name), escH(r.d.gu), fmtN(r.dens), r.rd, fmtN(r.n), r.rn, r.rd <= A3.K && r.rn <= A3.K ? "●" : ""])); }

    // 여행계획표: 화면 표에서 조작 버튼 칸만 뺌
    let trip = `<p class="dim">담은 장소가 없습니다.</p>`;
    if (TRIP.items.length) {
      const el = document.getElementById("trip").cloneNode(true);
      el.querySelectorAll(".tripset, .tripbtn, .note").forEach((x) => x.remove());
      el.querySelectorAll("table tr").forEach((tr) => tr.lastElementChild && tr.lastElementChild.remove());
      const h4 = el.querySelector("h4"); if (h4) h4.remove();
      trip = `<p>출발 ${escH(TRIP.start)} · 장소당 ${TRIP.stay}분 · 이동 속도 ${TRIP.speed}km/h · ${UI.wk ? "주말" : "평일"} 기준</p>` +
        `<div class="r-block">${TRIP.svg()}</div>` + el.innerHTML;
    }

    const R = document.getElementById("report");
    R.innerHTML = `
      <h1>${document.querySelector("header h1").innerHTML} — 결과 보고서</h1>
      <p>${document.querySelector("header .team").innerHTML} · 저장한 때 ${stamp}</p>
      <div class="r-block cond"><b>선택 조건</b> — 구: ${escH(guLabel())} · 여행 분류: ${escH(catLabel())} · 시간대: ${UI.wk ? "주말" : "평일"} ${UI.hour}시 · 지도: ${UI.view === "3d" ? "3D" : "2D"}
        <br><b>넣은 파일</b> — ${files.length ? files.join(" / ") : "없음"}</div>

      <h2>1. 질문</h2>
      <div class="r-block">${document.querySelector("#intro .question").outerHTML}${document.querySelector("#intro ol").outerHTML}</div>

      <h2>2. 자료와 출처</h2>
      ${document.querySelector("#sources .tablewrap").innerHTML}
      ${document.querySelector("#sources .warn").outerHTML}

      <h2>3. 결과</h2>
      <div class="r-block">${img ? `<img class="mapimg" src="${img}" alt="지도">` : `<p class="dim">지도 그림을 만들지 못했습니다.</p>`}<div class="legend">${legend}</div></div>
      ${A1 ? this.block("a1", t1) : `<p class="dim">분석 1: 생활인구 파일이 없어 계산하지 않음</p>`}
      ${A2 ? this.block("a2", t2) : `<p class="dim">분석 2: 고른 분류의 파일이 없어 계산하지 않음</p>`}
      ${A3 ? this.block("a3", t3) : `<p class="dim">분석 3: 분석 1·2가 모두 있어야 계산됨</p>`}
      <div class="r-block">${document.getElementById("explain").innerHTML.replace("결과 설명 (조건을 바꾸면 함께 바뀜)", "앱이 계산한 설명 문장")}</div>

      <h2>4. 우리의 해석</h2>
      <div class="r-block">
        <p><span class="tag">확인한 사실</span> ${this.txt("r-fact")}</p>
        <p><span class="tag">질문에 대한 답</span> ${this.txt("r-ans")}</p>
        <p><span class="tag">해석의 범위</span> ${this.txt("r-lim")}</p>
        <p><span class="tag">인사이트·활용 방안</span> ${this.txt("r-use")}</p>
      </div>

      <h2>5. 여행계획표</h2>
      ${trip}

      <h2>6. 이 자료로 말할 수 없는 것</h2>
      ${document.querySelector("#limits ul").outerHTML}

      <h2>7. 계산에서 뺀 행</h2>
      ${document.getElementById("excluded").innerHTML}

      <p class="src">${document.querySelector("footer").innerHTML}</p>`;
    return !!(A1 && A2 && A3);
  },

  // v7: ④ 해석 '예시로 채우기' — 지금 조건의 분석 숫자로 만든 예시 초안 (규칙 기반, 계획표 7장 v7)
  example() {
    const msg = document.getElementById("r-exmsg");
    const A1 = analysis1(UI.gu, UI.hour, UI.wk), A2 = analysis2(UI.gu, UI.cat, UI.sub), A3 = analysis3(A1, A2);
    if (!A1 || !A2 || !A3) { msg.innerHTML = `<p class="msg err">예시를 만들려면 분석 1·2·3이 모두 계산되어야 합니다. ① 자료 넣기에서 파일을 넣어 주세요.</p>`; return; }
    const ids = ["r-fact", "r-ans", "r-lim", "r-use"], els = ids.map((id) => document.getElementById(id));
    if (els.some((e) => e.value.trim()) && !confirm("이미 쓴 내용이 있습니다. 예시 문장으로 바꿀까요? (지금 쓴 내용은 지워집니다)")) return;
    const wkT = UI.wk ? "주말" : "평일", when = `${wkT} ${UI.hour}시`, cl = catLabel(), gu = guLabel();
    const t1 = A1.rows[0], t2 = A2.rows[0], n1 = A1.rows.length, K = A3.K;
    const avg = A1.rows.reduce((a, r) => a + r.dens, 0) / n1;
    const ratio = t1.dens / A1.rows[n1 - 1].dens;
    const top3 = A1.rows.slice(0, 3).map((r) => `${r.d.name}(${fmtN(r.dens)}명/km²)`).join(", ");
    const fact = `2026년 7월 생활인구로 ${gu} ${n1}개 행정동의 ${when} 인구 밀집도(평균 생활인구 ÷ 면적)를 계산하니, ${top3} 순으로 높았다. ` +
      `가장 높은 ${josa(t1.d.name, "은", "는")} 가장 낮은 ${A1.rows[n1 - 1].d.name}의 약 ${fmtN(ratio, 1)}배이고, ${gu} 평균(${fmtN(avg)}명/km²)보다 높다. ` +
      (t2.n ? `${cl} 시설은 ${gu}에 있는 ${fmtN(A2.total)}곳 가운데 ${josa(t2.d.name, "이", "가")} ${fmtN(t2.n)}곳으로 가장 많았다.` : `${cl} 시설은 ${gu}에 기록된 곳이 없었다.`);
    const same = A1.rows[0].d.i === A2.rows[0].d.i;
    const ans = (A3.both.length
      ? `완전히 같지는 않지만 일부 겹친다. 밀집도 상위 ${K}개 동과 ${cl} 시설 수 상위 ${K}개 동을 비교하면 ${A3.both.length}곳(${A3.both.slice(0, 5).map((r) => r.d.name).join(", ")}${A3.both.length > 5 ? " 등" : ""})이 두 목록에 모두 들어 있다. ` +
      (A3.cutN === 0 ? `단, ${cl} 시설이 0곳인 동이 많아 0곳인 동도 공동 순위로 상위 ${K}위 안에 들어가므로, 이 겹침은 크게 보면 안 된다. ` : "")
      : `같지 않다고 볼 수 있다. 밀집도 상위 ${K}개 동 가운데 ${cl} 시설 수도 상위 ${K}개 안에 드는 동은 한 곳도 없었다. `) +
      (same ? `특히 ${josa(t1.d.name, "은", "는")} 밀집도와 시설 수 모두 1위였다.` : `다만 밀집도 1위(${t1.d.name})와 시설 수 1위(${t2.d.name})는 서로 다른 동이었다.`);
    const lim = `생활인구는 통신 자료로 만든 내국인 추정값이라 외국인 관광객은 빠져 있고, ${wkT} ${A1.nDays}일의 평균이다. 시설 수는 등록된 기록의 개수라서 시설의 크기나 인기, 실제로 영업 중인지는 알 수 없다. ` +
      `그래서 '사람이 많아서 시설이 많다'처럼 원인을 말하거나, 시설이 많은 동이 여행하기 좋은 곳이라고 단정할 수는 없다.` + (A1.noData.length ? ` 또 인구 자료가 없는 ${A1.noData.length}개 동은 비교에서 빠졌다.` : "");
    const pick = A3.both[0] || A3.rows[0], q = quietHour(pick.d, UI.wk);
    let use = q ? `${pick.d.name}처럼 ${A3.both.length ? "사람과 시설이 함께 몰린" : "붐비는"} 동은 ${wkT} 9~21시 중 ${q.h}시 무렵이 가장 덜 붐볐다(${fmtN(q.dens)}명/km²). 이런 동은 덜 붐비는 시간에 방문하도록 순서를 짜면 좋겠다. ` : "";
    if (TRIP.items.length) {
      const R = TRIP.compute(), last = R[R.length - 1], busy = R.filter((r) => r.crowd);
      use += `우리 여행계획표는 ${R.length}곳을 ${TRIP.start}에 출발해 둘러보는 일정으로, 직선거리 합계 약 ${fmtN(last.total, 1)}km이다. ` +
        (busy.length ? `이 중 ${busy.map((r) => r.s.n).join(", ")}에는 그 동이 붐비는 시간대에 도착하므로 순서를 바꾸는 것을 고려할 수 있다.` : `도착 시간대에 특히 붐비는 동은 없었다.`);
    } else use += `③ 여행계획에서 장소를 담으면 도착 시간대의 붐빔까지 함께 확인할 수 있다.`;
    [fact, ans, lim, use].forEach((v, i) => { const e = els[i]; e.value = v; e.classList.remove("filled"); void e.offsetWidth; e.classList.add("filled"); e.style.height = "auto"; e.style.height = Math.max(58, e.scrollHeight + 4) + "px"; });
    msg.innerHTML = `<p class="msg ok">${escH(gu)} · ${escH(cl)} · ${when} 기준 예시를 채웠습니다. 조건을 바꾸고 다시 누르면 새 숫자로 바뀝니다. 그대로 내지 말고 팀의 말로 다듬어 주세요.</p>`;
  },

  async print() {
    MAP.shot = await MAP.snapshotAsync();
    const ok = this.build();
    const msg = document.getElementById("r-msg");
    msg.innerHTML = ok ? "" : `<p class="msg warn">분석 1·2·3 중 계산되지 않은 것이 있습니다. 파일 4개를 넣었는지 확인하세요 (그대로 저장하면 빈 부분이 표시됩니다).</p>`;
    const now = new Date(), P = this.pad2, old = document.title;
    document.title = `${this.teamName()}_결과_${now.getFullYear()}${P(now.getMonth() + 1)}${P(now.getDate())}`; // 저장 창의 기본 파일 이름
    window.addEventListener("afterprint", () => { document.title = old; }, { once: true });
    window.print();
  },
};

document.addEventListener("DOMContentLoaded", () => {
  document.getElementById("r-print").addEventListener("click", () => REPORT.print());
  document.getElementById("r-example").addEventListener("click", () => REPORT.example());
});
