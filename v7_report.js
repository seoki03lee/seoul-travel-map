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
});
