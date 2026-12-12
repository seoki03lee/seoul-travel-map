/* v11: 언어 선택 (한국어 · 中文 · 日本語 · English)
   - 화면 안내(탭·버튼·조작 안내·놀이터·버스·여권·대화창)만 바꿉니다.
   - 분석 결과 문장, 출처표, 계산 방법, 여행계획표 내용, PDF 보고서, 동·구 이름은 한국어 그대로 둡니다
     (계획표 D12: 숫자와 출처 문장을 번역하다 뜻이 바뀌는 것을 막기 위해).
   - 사전은 v11_dict.js (I18N.add). 사전에 없는 말은 한국어로 그대로 보입니다.
   - 인터넷 번역을 쓰지 않습니다. 모든 번역은 이 파일과 사전 파일 안에 있습니다. */
"use strict";
const I18N = {
  langs: [["ko", "한국어"], ["zh", "中文"], ["ja", "日本語"], ["en", "English"]],
  lang: (() => { try { const l = localStorage.getItem("kyk-lang-v11"); return ["ko", "zh", "ja", "en"].includes(l) ? l : "ko"; } catch (e) { return "ko"; } })(),
  D: { zh: new Map(), ja: new Map(), en: new Map() },
  P: [], // 패턴 번역 [정규식, {en,zh,ja: 함수}]
  // 행: [한국어, English, 中文, 日本語]
  add(rows) { for (const [ko, en, zh, ja] of rows) { if (en) this.D.en.set(ko, en); if (zh) this.D.zh.set(ko, zh); if (ja) this.D.ja.set(ko, ja); } },
  pat(re, f) { this.P.push([re, f]); },
  get(ko) {
    if (this.lang === "ko") return null;
    const d = this.D[this.lang], v = d.get(ko);
    if (v !== undefined) return v;
    for (const [re, f] of this.P) { const m = ko.match(re); if (m && f[this.lang]) return f[this.lang](...m.slice(1)); }
    return null;
  },
};

// 템플릿 번역: T("{n}곳", {n: 3}) — 사전에 없으면 한국어 원문에 값만 넣음
function T(ko, vars) {
  let s = I18N.get(ko);
  if (s === null) s = ko;
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? vars[k] : m));
  return s;
}
// 시각: 오후 2시 / 2 PM / 下午2点 / 午後2時
function hourT(h) {
  const k = h % 12 === 0 ? 12 : h % 12, pm = h >= 12;
  switch (I18N.lang) {
    case "en": return `${k} ${pm ? "PM" : "AM"}`;
    case "zh": return `${pm ? "下午" : "上午"}${k}点`;
    case "ja": return `${pm ? "午後" : "午前"}${k}時`;
    default: return hourText(h);
  }
}

// ---------------------------------------------------------------------
// 화면 글자 바꾸기 (사전에 있는 글자만, 제외 구역은 건드리지 않음)
// ---------------------------------------------------------------------
(function () {
  // 한국어로 남기는 구역 (분석 결과·출처·계산 방법·계획표 내용·보고서)
  const SKIP = ["#a1", "#a2", "#a3", "#explain", "#sources", "#guide", "#intro", "#limits", "#report", "#load-summary",
    "#slots", "#excluded", "footer", "#legend", "#trip .triptab tbody", "#trip p.src", "#trip-route p.src", "#interp label",
    "#interp textarea", "#r-msg", "#r-exmsg", ".fx-logrow", ".maplibregl-popup-content > b", ".maplibregl-ctrl-attrib",
    "script", "style", "svg text", ".fx-keep", "[data-i18n-skip]"].join(",");
  // 조각이 여러 개인 문단은 통째로 바꿈: [선택자, 사전 키, 값 뽑기(선택)]
  const bt = (el, sel) => { const x = el.querySelector(sel); return x ? x.textContent : ""; };
  const BLOCK = [
    ["header.hero .lead", "lead"], ["#load > p", "loadp"], ["#explore > .dash .mapcol > p.note", "mapnote"],
    ["#interp > p:not(.note)", "interp1"], ["#interp .exbar > span", "interp2"], ["#interp > p.note", "interp3"],
    ["#trip-auto p.note", "autonote", (el) => ({ gu: T(bt(el, "b")) })],
    ["#trip > p.msg.info", "tripempty"], ["#trip > p:has(> .go-step)", "tripempty2"],
    [".fx-intro", "intro"],
    ["#load-status", "loadstatus", (el) => {
      const b = el.querySelector("b"); if (!b) return null;
      const m = el.textContent.match(/\(([^)]*)\)/), rest = el.textContent.split("아직 넣지 않은 것:")[1] || "";
      const tr = (list) => list.split(",").map((x) => T(x.trim())).filter(Boolean).join(", ");
      return { n: b.textContent, have: m ? ` (${tr(m[1])})` : "", miss: tr(rest) };
    }],
  ];
  I18N.SKIP = SKIP; I18N.BLOCK = BLOCK;
  const orig = new WeakMap(); // 글자 칸 → 원래 한국어
  const mine = new WeakMap(); // 글자 칸 → 내가 넣은 번역
  const HAN = /[가-힣]/;
  let busy = false;

  function skip(el) { return el && el.closest && el.closest(SKIP); }
  function trText(node) {
    const cur = node.nodeValue;
    let src;
    if (mine.has(node) && mine.get(node) === cur) src = orig.get(node); // 지난번에 내가 바꾼 글자
    else { if (!HAN.test(cur)) { mine.delete(node); return; } src = cur; orig.set(node, cur); mine.delete(node); }
    if (I18N.lang === "ko") { if (cur !== src) node.nodeValue = src; mine.delete(node); return; }
    const m = src.match(/^(\s*)([\s\S]*?)(\s*)$/), core = m[2];
    let tr = I18N.get(core);
    if (tr === null) { // 앞뒤 기호(— · ▶ 등)를 떼고 한 번 더
      const mm = core.match(/^([^가-힣]*)([가-힣][\s\S]*?)([^가-힣.!?)]*)$/);
      if (mm && (mm[1] || mm[3])) { const t2 = I18N.get(mm[2]); if (t2 !== null) tr = mm[1] + t2 + mm[3]; }
    }
    const out = tr === null ? src : m[1] + tr + m[3];
    mine.set(node, out);
    if (cur !== out) node.nodeValue = out;
  }
  function trAttr(el) {
    for (const a of ["title", "placeholder", "aria-label"]) {
      if (!el.hasAttribute || !el.hasAttribute(a)) continue;
      const key = "i18nO" + a.replace("-", ""), cur = el.getAttribute(a);
      if (el.dataset[key + "t"] !== undefined && el.dataset[key + "t"] === cur) {
        if (I18N.lang === "ko") { el.setAttribute(a, el.dataset[key]); delete el.dataset[key + "t"]; }
        else { const t = I18N.get(el.dataset[key]); if (t !== null && t !== cur) { el.setAttribute(a, t); el.dataset[key + "t"] = t; } }
        continue;
      }
      if (!HAN.test(cur)) continue;
      el.dataset[key] = cur;
      const t = I18N.lang === "ko" ? null : I18N.get(cur);
      if (t !== null) { el.setAttribute(a, t); el.dataset[key + "t"] = t; }
    }
  }
  function trBlocks() {
    for (const [sel, k, fn] of BLOCK) document.querySelectorAll(sel).forEach((el) => {
      if (el._i18nKo === undefined || el.innerHTML !== el._i18nTr) el._i18nKo = el.innerHTML; // 앱이 새로 그렸으면 그게 원문
      let html = el._i18nKo, done = I18N.lang === "ko";
      if (I18N.lang !== "ko") {
        const tmp = document.createElement("div"); tmp.innerHTML = el._i18nKo;
        const vars = fn ? fn(tmp) : null;
        const t = fn && vars === null ? null : I18N.get("@" + k);
        if (t !== null) { html = vars ? t.replace(/\{(\w+)\}/g, (m0, v) => (vars[v] !== undefined ? vars[v] : m0)) : t; done = true; }
      }
      if (el.innerHTML !== html) el.innerHTML = html;
      if (!done) { // 통째 번역이 없으면 조각마다
        const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let n;
        while ((n = w.nextNode())) trText(n);
      }
      el._i18nTr = el.innerHTML;
    });
  }
  function isBlock(el) { return el.closest && el.closest(BLOCK.map((b) => b[0]).join(",")); }
  function walk(root) {
    if (root.nodeType === 3) { const p = root.parentElement; if (p && !skip(p) && !isBlock(p)) trText(root); return; }
    if (root.nodeType !== 1 || skip(root) || isBlock(root)) return;
    trAttr(root);
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
      acceptNode: (n) => (n.nodeType === 1 ? (n.matches(SKIP) || isBlock(n) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP) : NodeFilter.FILTER_ACCEPT),
    });
    // 요소 속성은 따로
    root.querySelectorAll("[title],[placeholder],[aria-label]").forEach((el) => { if (!skip(el)) trAttr(el); });
    let n; while ((n = w.nextNode())) trText(n);
  }
  function run(root) {
    if (busy) return; busy = true;
    try { walk(root || document.body); if (!root) trBlocks(); } finally { busy = false; }
  }
  I18N.run = run;

  const mo = new MutationObserver((list) => {
    if (busy) return;
    busy = true;
    try {
      for (const m of list) {
        if (m.type === "characterData") { const p = m.target.parentElement; if (p && !skip(p) && !isBlock(p)) trText(m.target); }
        else if (m.type === "attributes") { if (!skip(m.target)) trAttr(m.target); }
        else m.addedNodes.forEach((n) => walk(n));
      }
      trBlocks();
    } finally { busy = false; mo.takeRecords(); }
  });

  I18N.set = function (l) {
    if (!["ko", "zh", "ja", "en"].includes(l)) return;
    I18N.lang = l;
    try { localStorage.setItem("kyk-lang-v11", l); } catch (e) { /* 저장 못 해도 그대로 */ }
    document.documentElement.lang = { ko: "ko", zh: "zh-Hans", ja: "ja", en: "en" }[l];
    document.dispatchEvent(new CustomEvent("fx-lang", { detail: l }));
    // 다시 그려야 하는 화면 (v7 조작 칸의 시각 글자)
    const ht = document.getElementById("c-hour-t"); if (ht && typeof UI !== "undefined") ht.textContent = `${hourText(UI.hour)} (${UI.hour}시)`;
    run();
    picker();
  };

  // 언어 고르기 (머리글 오른쪽 위)
  function picker() {
    let box = document.getElementById("fx-lang");
    if (!box) {
      document.querySelector("header.hero")?.insertAdjacentHTML("beforeend", `<div id="fx-lang" class="fx-keep" role="group" aria-label="Language"></div>`);
      box = document.getElementById("fx-lang"); if (!box) return;
      box.addEventListener("click", (e) => { const b = e.target.closest("[data-lang]"); if (b) I18N.set(b.dataset.lang); });
    }
    box.innerHTML = `<span class="fx-lang-ico">🌐</span>${I18N.langs.map(([k, n]) => `<button type="button" data-lang="${k}" class="${k === I18N.lang ? "on" : ""}" lang="${k}">${n}</button>`).join("")}
      ${I18N.lang === "ko" ? "" : `<span class="fx-lang-note">${{ en: "Analysis results, sources and the PDF report stay in Korean.", zh: "分析结果、资料来源和PDF报告保持韩语。", ja: "分析結果・出典・PDFレポートは韓国語のままです。" }[I18N.lang]}</span>`}`;
  }

  document.addEventListener("DOMContentLoaded", () => {
    picker();
    document.documentElement.lang = { ko: "ko", zh: "zh-Hans", ja: "ja", en: "en" }[I18N.lang];
    // 다른 파일들이 화면을 다 붙인 뒤에 한 번 바꾸고, 그다음부터는 바뀌는 대로 따라감
    setTimeout(() => {
      run();
      mo.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["title", "placeholder", "aria-label"] });
    }, 0);
  });
  // 보고서(PDF)는 화면의 제목·표 머리 등을 복사해 만들기 때문에, 만드는 동안만 화면을 한국어로 돌려 둠
  I18N.withKo = function (fn) {
    if (I18N.lang === "ko") return fn();
    const l = I18N.lang; I18N.lang = "ko"; run();
    try { return fn(); } finally { I18N.lang = l; run(); }
  };
  if (typeof REPORT !== "undefined") for (const k of ["build", "teamName"]) {
    const f = REPORT[k]; REPORT[k] = function () { return I18N.withKo(() => f.apply(this, arguments)); };
  }
})();
