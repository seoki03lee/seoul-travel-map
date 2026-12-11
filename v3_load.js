// v3: 자료 넣기 · 구조 확인 (v2) + 분석에 쓸 값 담기 (INGEST, v3_app.js)
// 파일 4개를 각 칸에 넣으면 인코딩·열 이름·앞 10행·행 수·필수 열·빈 값을 보여준다.
// 큰 CSV(상가 약 300MB)는 4MB씩 나눠 읽는다. 읽으면서 분석에 쓰는 열만 v3_app.js의 INGEST로 넘긴다.
"use strict";

// ---------- 자료 정의 (계획표 5장 '쓰는 열') ----------
const DATASETS = {
  shop: {
    label: "상가(상권)정보",
    hint: "소상공인시장진흥공단_상가(상권)정보_서울_202609.csv",
    kinds: ["csv"],
    sig: ["상가업소번호", "상권업종대분류명"],
    required: ["상가업소번호", "상호명", "상권업종대분류명", "상권업종중분류명", "상권업종소분류명",
               "시군구명", "행정동코드", "행정동명", "경도", "위도"],
    optional: ["도로명주소"],
  },
  pop: {
    label: "생활인구",
    hint: "LOCAL_PEOPLE_DONG_202607.csv (zip 파일을 풀어서 나온 CSV)",
    kinds: ["csv"],
    sig: ["기준일ID", "총생활인구수"],
    required: ["기준일ID", "시간대구분", "행정동코드", "총생활인구수"],
    optional: [],
  },
  museum: {
    label: "박물관·미술관",
    hint: "전국박물관미술관정보표준데이터-20261208.xls (CSV도 가능)",
    kinds: ["csv", "sheet"],
    sig: ["박물관미술관구분"],
    required: ["시설명", "위도", "경도"],
    optional: ["소재지도로명주소", "소재지지번주소"],
  },
  store: {
    label: "대형점포·시장 (대규모점포)",
    hint: "서울시 대규모점포 인허가 정보.csv",
    kinds: ["csv"],
    sig: ["점포구분명", "좌표정보(X)"],
    required: ["사업장명", "영업상태명", "점포구분명", "업태구분명", "좌표정보(X)", "좌표정보(Y)"],
    optional: ["도로명주소", "지번주소"],
  },
};
const ORDER = ["shop", "pop", "museum", "store"];
const state = {}; // key -> { status: 'none'|'reading'|'ok'|'error', ... }

// ---------- 작은 도구 ----------
const $ = (sel, el = document) => el.querySelector(sel);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const fmt = (n) => n.toLocaleString("ko-KR");
const sizeText = (b) => (b >= 1e6 ? (b / 1e6).toFixed(1) + "MB" : (b / 1e3).toFixed(0) + "KB");
// 열 이름 비교용: 앞뒤 공백·BOM·따옴표 제거
const normHead = (s) => String(s ?? "").replace(/^﻿/, "").replace(/^"+|"+$/g, "").trim();

function extKind(name) {
  const ext = (name.split(".").pop() || "").toLowerCase();
  if (ext === "csv") return "csv";
  if (ext === "xls" || ext === "xlsx") return "sheet";
  if (ext === "zip") return "zip";
  return "other:" + ext;
}

// 머리글로 어떤 자료인지 판단 (sig 열이 모두 있으면 그 자료)
function identify(header) {
  const set = new Set(header.map(normHead));
  return ORDER.find((k) => DATASETS[k].sig.every((c) => set.has(c))) || null;
}

// ---------- 인코딩 판단 ----------
async function detectEncoding(file) {
  const head = new Uint8Array(await file.slice(0, 65536).arrayBuffer());
  if (head[0] === 0xef && head[1] === 0xbb && head[2] === 0xbf) return "utf-8";
  try {
    new TextDecoder("utf-8", { fatal: true }).decode(head, { stream: true });
    return "utf-8";
  } catch (e) {
    return "euc-kr"; // 브라우저의 euc-kr 디코더 = CP949(확장 완성형) 포함
  }
}

// ---------- CSV 나눠 읽기 (따옴표·줄바꿈 처리) ----------
async function streamCSV(file, encoding, onRow, onProgress) {
  const CHUNK = 4 << 20;
  const dec = new TextDecoder(encoding);
  const U = 0, Q = 1, QQ = 2; // 따옴표 밖 / 안 / 따옴표 하나 본 직후
  let st = U, field = "", row = [], first = true;
  for (let pos = 0; pos < file.size; pos += CHUNK) {
    const buf = await file.slice(pos, pos + CHUNK).arrayBuffer();
    let t = dec.decode(buf, { stream: pos + CHUNK < file.size });
    if (first) { t = t.replace(/^﻿/, ""); first = false; }
    let s = 0;
    for (let i = 0, n = t.length; i < n; i++) {
      const c = t.charCodeAt(i);
      if (st === Q) {
        if (c === 34) { field += t.slice(s, i); st = QQ; }
        continue;
      }
      if (st === QQ) {
        if (c === 34) { field += '"'; s = i + 1; st = Q; continue; }
        st = U; s = i;
      }
      if (c === 44) { field += t.slice(s, i); row.push(field); field = ""; s = i + 1; }
      else if (c === 10) { field += t.slice(s, i); row.push(field); field = ""; s = i + 1; onRow(row); row = []; }
      else if (c === 13) { field += t.slice(s, i); s = i + 1; }
      else if (c === 34 && i === s && field === "") { st = Q; s = i + 1; }
    }
    if (st !== QQ) field += t.slice(s);
    onProgress(Math.min(1, (pos + CHUNK) / file.size));
    await new Promise((r) => setTimeout(r, 0)); // 화면이 멈추지 않게
  }
  if (field !== "" || row.length) { row.push(field); onRow(row); }
}

// ---------- 표 모양 자료를 한 줄씩 넘기는 공통 처리 ----------
function makeCollector(key) {
  const ds = DATASETS[key];
  return {
    header: null, idx: {}, preview: [], rows: 0, widthBad: 0, trailExtra: 0, blank: {}, emptyLines: 0,
    push(r) {
      if (!this.header) {
        if (r.every((v) => String(v).trim() === "")) return; // 머리글 앞 빈 줄
        this.header = r.map(normHead);
        this.header.forEach((h, i) => { if (!(h in this.idx)) this.idx[h] = i; });
        ds.required.forEach((c) => (this.blank[c] = 0));
        const f = identify(this.header);
        const ok = ds.required.every((c) => c in this.idx) && (f === null || f === key);
        this.ing = ok && window.INGEST ? window.INGEST[key].start(this.idx) : null;
        return;
      }
      if (r.length === 1 && String(r[0]).trim() === "") { this.emptyLines++; return; }
      this.rows++;
      if (r.length !== this.header.length) {
        // 머리글보다 칸이 많지만 늘어난 칸이 모두 비어 있으면(줄 끝 쉼표) 내용에는 영향 없음 → 따로 셈
        if (r.length > this.header.length && r.slice(this.header.length).every((v) => v === "")) this.trailExtra++;
        else this.widthBad++;
      }
      if (this.preview.length < 10) this.preview.push(r);
      if (this.ing) this.ing.row(r);
      for (const c of ds.required) {
        const i = this.idx[c];
        if (i !== undefined && String(r[i] ?? "").trim() === "") this.blank[c]++;
      }
    },
  };
}

// ---------- 파일 하나 읽기 ----------
async function readFile(key, file) {
  const ds = DATASETS[key];
  const box = $("#res-" + key);
  const kind = extKind(file.name);
  const info = { file: file.name, size: file.size };
  state[key] = { status: "reading", ...info };
  renderSummary();

  const fail = (msg) => {
    if (window.INGEST) window.INGEST[key].clear();
    state[key] = { status: "error", ...info, msg };
    box.innerHTML = `<p class="msg err">${msg}</p>`;
    renderSummary();
  };

  if (file.size === 0) return fail(`<b>${esc(file.name)}</b>은(는) 빈 파일입니다. 내려받기가 끝났는지 확인해 주세요.`);
  if (kind === "zip")
    return fail(`zip 압축 파일은 바로 읽을 수 없습니다. 압축을 푼 뒤 안에 있는 <b>CSV 파일</b>을 넣어 주세요.<br>예: ${esc(ds.hint)}`);
  if (!ds.kinds.includes(kind))
    return fail(`<b>${esc(file.name)}</b>은(는) 이 칸에서 읽을 수 없는 형식입니다. `
      + `${ds.kinds.includes("sheet") ? "CSV, XLS, XLSX" : "CSV"} 파일을 넣어 주세요.<br>예: ${esc(ds.hint)}`);

  const col = makeCollector(key);
  let encoding = "", sheetNote = "";
  const t0 = performance.now();
  try {
    if (kind === "csv") {
      encoding = await detectEncoding(file);
      box.innerHTML = `<p class="fileline">읽는 중… <progress max="1" value="0"></progress> <span class="pct">0%</span></p>`;
      const bar = $("progress", box), pct = $(".pct", box);
      await streamCSV(file, encoding, (r) => col.push(r), (p) => { bar.value = p; pct.textContent = Math.round(p * 100) + "%"; });
    } else {
      if (typeof XLSX === "undefined") return fail("엑셀 파일을 읽는 도구(SheetJS)를 불러오지 못했습니다. lib 폴더가 함께 있는지 확인해 주세요.");
      box.innerHTML = `<p class="fileline">읽는 중…</p>`;
      await new Promise((r) => setTimeout(r, 0));
      const wb = XLSX.read(new Uint8Array(await file.arrayBuffer()), { type: "array" });
      const name = wb.SheetNames[0];
      sheetNote = wb.SheetNames.length > 1
        ? `시트 ${wb.SheetNames.length}개 중 첫 시트 "${esc(name)}"를 읽었습니다.`
        : `시트 "${esc(name)}"`;
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, defval: "", raw: false, blankrows: true });
      encoding = "엑셀 파일";
      // 머리글 행 찾기: 처음 10행 안에서 자료 판정이 되는 행, 없으면 첫 비어 있지 않은 행
      let h = rows.slice(0, 10).findIndex((r) => identify(r));
      if (h < 0) h = rows.findIndex((r) => r.some((v) => String(v).trim() !== ""));
      if (h > 0) sheetNote += ` · 머리글은 ${h + 1}번째 행 (위 ${h}행은 비어 있거나 제목)`;
      rows.slice(Math.max(h, 0)).forEach((r) => col.push(r));
    }
  } catch (e) {
    return fail(`파일을 읽다가 문제가 생겼습니다: ${esc(e.message)}<br>파일이 손상되지 않았는지, 올바른 형식인지 확인해 주세요.`);
  }
  const secs = ((performance.now() - t0) / 1000).toFixed(1);

  if (!col.header) return fail("파일 안에 내용이 없습니다.");
  const found = identify(col.header);
  if (found && found !== key)
    return fail(`이 파일은 <b>${DATASETS[found].label}</b> 자료로 보입니다. <b>${DATASETS[found].label}</b> 칸에 넣어 주세요.`);
  const missing = ds.required.filter((c) => !(c in col.idx));
  const hangulOk = /[가-힣]/.test(col.header.join(""));

  state[key] = {
    status: missing.length ? "error" : "ok", ...info, encoding, rows: col.rows, cols: col.header.length,
    missing, msg: missing.length ? "필수 열 없음" : "",
  };
  box.innerHTML = renderResult(key, col, { encoding, sheetNote, secs, missing, hangulOk, found });
  if (!missing.length && col.ing) window.INGEST[key].finish(col.ing, { file: file.name, rows: col.rows });
  else if (window.INGEST) window.INGEST[key].clear();
  renderSummary();
}

// ---------- 결과 그리기 ----------
function renderResult(key, col, o) {
  const ds = DATASETS[key];
  const chips = ds.required.map((c) => `<li class="${c in col.idx ? "ok" : "no"}">${esc(c)}</li>`).join("")
    + ds.optional.map((c) => `<li class="${c in col.idx ? "opt" : "opt miss"}">${esc(c)} (선택)</li>`).join("");
  const req = new Set(ds.required);
  const head = col.header.map((h) => `<th class="${req.has(h) ? "role" : ""}">${esc(h)}</th>`).join("");
  const body = col.preview.map((r, i) =>
    `<tr><td class="dim num">${i + 1}</td>${col.header.map((_, j) => `<td>${esc(r[j] ?? "")}</td>`).join("")}</tr>`).join("");
  const blanks = ds.required.filter((c) => col.blank[c] > 0);
  const lines = [];
  if (o.missing.length)
    lines.push(`<p class="msg err"><b>필수 열이 없어 이 자료로는 계산할 수 없습니다:</b> ${o.missing.map(esc).join(", ")}<br>
      원본 파일을 고치지 말고, 올바른 파일(예: ${esc(ds.hint)})을 넣었는지 확인해 주세요.</p>`);
  else
    lines.push(`<p class="msg ok">필수 열 ${ds.required.length}개가 모두 있습니다.${o.found ? "" : " (자료 종류를 확정할 열 이름은 찾지 못했지만, 필요한 열은 모두 있습니다.)"}</p>`);
  if (!o.hangulOk) lines.push(`<p class="msg err">열 이름에 한글이 보이지 않습니다. 인코딩이 맞지 않거나 다른 파일일 수 있습니다.</p>`);
  return `
    <dl class="meta">
      <dt>파일</dt><dd>${esc(state[key].file)} (${sizeText(state[key].size)})</dd>
      <dt>읽은 방식</dt><dd>${o.encoding === "euc-kr" ? "CP949(EUC-KR) 한글 인코딩" : o.encoding === "utf-8" ? "UTF-8" : esc(o.encoding)}${o.sheetNote ? " · " + o.sheetNote : ""} · ${o.secs}초</dd>
      <dt>크기</dt><dd>자료 <b>${fmt(col.rows)}행</b> × <b>${col.header.length}열</b> (머리글 제외)</dd>
      <dt>필수 값이 빈 행</dt><dd>${blanks.length ? blanks.map((c) => `${esc(c)} ${fmt(col.blank[c])}행`).join(", ") + " → 계산할 때 빼고 수를 기록합니다" : "없음"}</dd>
      ${col.widthBad ? `<dt>열 수가 다른 행</dt><dd class="warn-t">${fmt(col.widthBad)}행 (머리글은 ${col.header.length}열) → 내용이 밀렸을 수 있어 확인 필요</dd>` : ""}
      ${col.trailExtra ? `<dt>줄 끝 빈 칸</dt><dd>${fmt(col.trailExtra)}행의 끝에 빈 칸이 더 붙어 있습니다 (원본 파일의 형식, 내용에는 영향 없음)</dd>` : ""}
    </dl>
    ${lines.join("")}
    <h4>필요한 열</h4><ul class="cols">${chips}</ul>
    <h4>앞 10행 미리보기 <small>(노란 칸 = 분석에 쓰는 열)</small></h4>
    <div class="tablewrap preview"><table><thead><tr><th class="dim">#</th>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
}

function renderSummary() {
  const rows = ORDER.map((k) => {
    const s = state[k];
    const st = !s ? `<span class="dim">아직 안 넣음</span>`
      : s.status === "reading" ? "읽는 중…"
      : s.status === "ok" ? `<span class="good">✓ 확인됨</span>`
      : `<span class="bad">✗ ${esc(s.msg ? s.msg.replace(/<[^>]+>/g, "").slice(0, 40) : "문제 있음")}</span>`;
    return `<tr><th>${DATASETS[k].label}</th><td>${s ? esc(s.file) : "—"}</td>
      <td class="num">${s && s.rows !== undefined ? fmt(s.rows) : "—"}</td><td>${st}</td></tr>`;
  }).join("");
  const ok = ORDER.filter((k) => state[k] && state[k].status === "ok").length;
  $("#load-summary").innerHTML = `<table><thead><tr><th>자료</th><th>파일</th><th>행 수</th><th>상태</th></tr></thead><tbody>${rows}</tbody></table>
    <p class="note">${ok}개 / 4개 확인됨. 파일은 하나씩 따로 넣을 수 있고, 넣은 자료로 할 수 있는 분석만 다음 단계에서 켜집니다.</p>`;
}

// ---------- 칸 만들기 ----------
function buildSlots() {
  $("#slots").innerHTML = ORDER.map((k) => {
    const ds = DATASETS[k];
    const accept = ds.kinds.includes("sheet") ? ".csv,.xls,.xlsx" : ".csv";
    return `<div class="card" id="card-${k}">
      <h3>${ds.label}</h3>
      <p class="hint">넣을 파일: ${esc(ds.hint)}</p>
      <input type="file" id="in-${k}" accept="${accept},.zip">
      <div id="res-${k}"></div>
    </div>`;
  }).join("");
  ORDER.forEach((k) => {
    $("#in-" + k).addEventListener("change", (e) => {
      const f = e.target.files[0];
      if (f) readFile(k, f);
    });
  });
  renderSummary();
}

document.addEventListener("DOMContentLoaded", buildSlots);
