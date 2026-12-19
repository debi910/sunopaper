import { RULES, SOURCES, checkBlocks, toBlocksFromText, summarize, autoFix } from "./checker.js";
import { parsePaper } from "./paper.js";
import { store } from "./store.js";

const $ = (id) => document.getElementById(id);
const SEV_WORD = { blocker: "Blocker", warning: "Warning", info: "Note" };
const RULE = Object.fromEntries(RULES.map((r) => [r.id, r]));
const plural = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;
const PICTURE_RULES = new Set(["image-no-description", "figure-reference", "maths-as-picture"]);
let importNotes = []; // findings about the file itself (Word equations), kept until a new file is opened

function link(src) {
  const a = document.createElement("a");
  a.href = SOURCES[src].url; a.textContent = SOURCES[src].label; a.rel = "noopener";
  return a;
}

function renderRules() {
  const ul = document.createElement("ul");
  for (const r of RULES) {
    const li = document.createElement("li");
    const b = document.createElement("strong"); b.textContent = r.title + " (" + SEV_WORD[r.severity].toLowerCase() + "). ";
    li.append(b, document.createTextNode("Fix: " + r.fix + " Based on: "));
    r.sources.forEach((s, k) => { if (k) li.append(document.createTextNode("; ")); li.append(link(s)); });
    li.append(document.createTextNode("."));
    ul.append(li);
  }
  $("rules").append(ul);
}

const lines = () => $("src").value.split("\n");
function setLines(arr) { $("src").value = arr.join("\n"); }

// Small editor under a finding: change the line, or describe a picture.
function editorFor(f, idx) {
  const wrap = document.createElement("div"); wrap.className = "fixer"; wrap.hidden = true; wrap.id = "fixer-" + idx;
  const all = lines();
  const lineIdx = f.line - 1;
  const original = all[lineIdx] ?? "";
  if (PICTURE_RULES.has(f.rule)) {
    const lab = document.createElement("label"); lab.htmlFor = "desc-" + idx;
    lab.textContent = f.rule === "maths-as-picture" ? "Type the maths in the picture (use $...$)" : "Describe the picture in words a candidate can answer from";
    const ta = document.createElement("textarea"); ta.id = "desc-" + idx; ta.rows = 3;
    const hint = document.createElement("p"); hint.className = "hint";
    hint.textContent = f.rule === "maths-as-picture"
      ? "The picture is replaced by what you type."
      : "Your words are added as a 'Diagram:' line under this line, and the picture is taken out of the text. Example: Triangle PQR with angle P = 50 degrees and angle Q = 85 degrees; angle x is at R.";
    const save = document.createElement("button"); save.type = "button"; save.textContent = "Save and check again";
    save.addEventListener("click", () => {
      const words = ta.value.trim();
      if (!words) { ta.focus(); return; }
      const arr = lines();
      const cur = arr[lineIdx] ?? "";
      const hasPic = /!\[[^\]]*\]\([^)]*\)/.test(cur);
      if (f.rule === "maths-as-picture") arr[lineIdx] = cur.replace(/!\[[^\]]*\]\([^)]*\)/, words.includes("$") ? words : `$${words}$`);
      else if (hasPic) {
        const rest = cur.replace(/!\[[^\]]*\]\([^)]*\)/g, "").trim();
        arr.splice(lineIdx, 1, ...(rest ? [rest] : []), "Diagram: " + words);
      } else arr.splice(lineIdx + 1, 0, "Diagram: " + words);
      setLines(arr);
      runCheck({ note: `Line ${f.line} updated.` });
    });
    wrap.append(lab, ta, hint, save);
  } else {
    const lab = document.createElement("label"); lab.htmlFor = "line-" + idx; lab.textContent = `Line ${f.line}`;
    const inp = document.createElement("textarea"); inp.id = "line-" + idx; inp.rows = 2; inp.value = original;
    const save = document.createElement("button"); save.type = "button"; save.textContent = "Save and check again";
    save.addEventListener("click", () => {
      const arr = lines();
      arr.splice(lineIdx, 1, ...inp.value.split("\n"));
      setLines(arr);
      runCheck({ note: `Line ${f.line} updated.` });
    });
    wrap.append(lab, inp, save);
  }
  return wrap;
}

function renderFinding(f, idx, editable) {
  const art = document.createElement("article"); art.className = "finding"; art.dataset.sev = f.severity;
  const h = document.createElement("h3"); h.style.margin = "0";
  const sev = document.createElement("span"); sev.className = "sev"; sev.textContent = SEV_WORD[f.severity] + ": ";
  h.append(sev, document.createTextNode(f.line ? `${f.title}, line ${f.line}` : f.title));
  art.append(h);
  if (f.excerpt) { const q = document.createElement("blockquote"); q.textContent = f.excerpt; art.append(q); }
  const fix = document.createElement("p"); fix.style.margin = ".3rem 0"; fix.textContent = "Fix: " + f.fix;
  const src = document.createElement("p"); src.className = "hint"; src.style.margin = "0";
  src.append(document.createTextNode("Based on: "));
  f.sources.forEach((s2, k) => { if (k) src.append(document.createTextNode("; ")); src.append(link(s2)); });
  art.append(fix, src);
  if (editable && f.line) {
    const ed = editorFor(f, idx);
    const btn = document.createElement("button"); btn.type = "button"; btn.className = "secondary";
    btn.textContent = PICTURE_RULES.has(f.rule) ? (f.rule === "maths-as-picture" ? "Type this maths" : "Describe this picture") : "Fix this line";
    btn.setAttribute("aria-expanded", "false"); btn.setAttribute("aria-controls", ed.id);
    btn.addEventListener("click", () => {
      ed.hidden = !ed.hidden; btn.setAttribute("aria-expanded", String(!ed.hidden));
      if (!ed.hidden) ed.querySelector("textarea").focus();
    });
    art.append(btn, ed);
  }
  return art;
}

function runCheck({ focus = true, note = "" } = {}) {
  const text = $("src").value;
  const findings = [...importNotes, ...checkBlocks(toBlocksFromText(text)).sort((a, b) => a.line - b.line)];
  const s = summarize(findings);
  const box = $("findings"); box.textContent = "";
  $("summary").textContent = (note ? note + " " : "") + (findings.length
    ? `${plural(s.blocker, "blocker")}, ${plural(s.warning, "warning")}, ${plural(s.info, "note")}. Blockers make a question impossible to answer without help.`
    : "No problems found by these checks. That does not prove the paper is fully accessible; try it as a practice exam with a screen reader.");
  findings.forEach((f, i) => box.append(renderFinding(f, i, f.rule !== "word-equation")));
  const paper = parsePaper(text);
  $("exam-ready").hidden = false;
  if (paper.questions.length && !paper.errors.length) {
    $("parse-status").textContent = `${plural(paper.questions.length, "question")} read correctly.` + (s.blocker ? " It still has blockers: a blind candidate could not answer every question." : "");
    $("try-btn").disabled = false;
  } else {
    $("parse-status").textContent = "Before it can run as an exam, fix these: " + (paper.errors.slice(0, 4).join(" ") || "add questions.");
    $("try-btn").disabled = true;
  }
  if (focus) $("out-h").focus();
}

// ---------- Word files ----------
// Read one file out of a .docx (a zip) using the browser's own decompressor.
async function readZipEntry(buf, name) {
  const v = new DataView(buf);
  let eocd = -1;
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 65557); i--) if (v.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) return null;
  const count = v.getUint16(eocd + 10, true);
  let p = v.getUint32(eocd + 16, true);
  const dec = new TextDecoder();
  for (let k = 0; k < count && v.getUint32(p, true) === 0x02014b50; k++) {
    const method = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true);
    const nLen = v.getUint16(p + 28, true), eLen = v.getUint16(p + 30, true), cLen = v.getUint16(p + 32, true);
    const local = v.getUint32(p + 42, true);
    if (dec.decode(new Uint8Array(buf, p + 46, nLen)) === name) {
      const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
      const data = new Uint8Array(buf, start, size);
      if (method === 0) return dec.decode(data);
      if (method !== 8 || typeof DecompressionStream === "undefined") return null;
      const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
      return await new Response(stream).text();
    }
    p += 46 + nLen + eLen + cLen;
  }
  return null;
}

// For each Word paragraph that holds an equation, its text with "[EQUATION MISSING]"
// where each equation was, and the same text without the equations (what mammoth gives).
function equationParagraphs(xml) {
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
  const M = "http://schemas.openxmlformats.org/officeDocument/2006/math";
  const out = [];
  for (const p of doc.getElementsByTagNameNS(W, "p")) {
    if (!p.getElementsByTagNameNS(M, "oMath").length) continue;
    let marked = "", plain = "";
    (function walk(n) {
      for (const c of n.childNodes) {
        if (c.namespaceURI === M && (c.localName === "oMath" || c.localName === "oMathPara")) { marked += " [EQUATION MISSING] "; continue; }
        if (c.namespaceURI === W && c.localName === "t") { marked += c.textContent; plain += c.textContent; continue; }
        if (c.namespaceURI === W && c.localName === "tab") { marked += "\t"; plain += "\t"; continue; }
        if (c.nodeType === 1) walk(c);
      }
    })(p);
    out.push({ marked: marked.replace(/\s+/g, " ").trim(), plain: plain.replace(/\s+/g, " ").trim(), count: p.getElementsByTagNameNS(M, "oMath").length });
  }
  return out;
}

async function readFile(file) {
  importNotes = [];
  if (/\.docx$/i.test(file.name)) {
    const buf = await file.arrayBuffer();
    let xml = null;
    try { xml = await readZipEntry(buf, "word/document.xml"); } catch { xml = null; }
    const result = await window.mammoth.convertToHtml({ arrayBuffer: buf }, {
      convertImage: window.mammoth.images.imgElement(() => Promise.resolve({ src: "picture" })),
    });
    const lines = htmlToPaperText(result.value).split("\n");
    if (xml) {
      // Put a marker where each equation was, so the checker can point at the line.
      let lost = 0;
      const used = new Set();
      for (const para of equationParagraphs(xml)) {
        const k = lines.findIndex((l, i) => !used.has(i) && l.replace(/\s+/g, " ").trim() === para.plain);
        if (k >= 0) { used.add(k); lines[k] = para.marked; } else lost += para.count;
      }
      if (lost) importNotes.push({ ...RULE["word-equation"], rule: "word-equation", line: 0, excerpt: "", title: `${RULE["word-equation"].title}: ${plural(lost, "equation")} that could not be placed` });
    }
    return lines.join("\n");
  }
  return file.text();
}

// Word HTML -> plain paper text, keeping what the checks need: pictures (with
// their alt text), tables, and lists. A short numbered list with no list inside
// it is treated as options and lettered A), B), C)...
function htmlToPaperText(html) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const out = [];
  const inline = (node) => {
    let line = "";
    node.childNodes.forEach(function walk(n) {
      if (n.nodeType === 3) line += n.textContent;
      else if (n.tagName === "IMG") line += ` ![${(n.getAttribute("alt") || "").replace(/[\]\n]/g, " ")}](picture) `;
      else if (n.tagName !== "OL" && n.tagName !== "UL") n.childNodes.forEach(walk);
    });
    return line.replace(/\s+$/, "");
  };
  const list = (el) => {
    const items = [...el.children].filter((c) => c.tagName === "LI");
    const asOptions = el.tagName === "OL" && items.length >= 2 && items.length <= 8 && !el.querySelector("ol,ul");
    items.forEach((li, k) => {
      const text = inline(li).trim();
      out.push(asOptions && !/^\(?[A-Ha-h][).]\s/.test(text) ? `${String.fromCharCode(65 + k)}) ${text}` : text);
      for (const sub of li.children) if (sub.tagName === "OL" || sub.tagName === "UL") list(sub);
    });
  };
  for (const el of doc.body.children) {
    if (el.tagName === "TABLE") {
      const rows = [...el.querySelectorAll("tr")];
      rows.forEach((tr, k) => {
        out.push("| " + [...tr.children].map((c) => c.textContent.trim().replace(/\|/g, "/")).join(" | ") + " |");
        if (k === 0 && tr.querySelector("th")) out.push("|" + [...tr.children].map(() => " --- ").join("|") + "|");
      });
    } else if (el.tagName === "OL" || el.tagName === "UL") list(el);
    else out.push(inline(el));
  }
  return out.join("\n");
}

// How many lines changed: lines of the old text that no longer appear in the new text.
function changedCount(before, after) {
  const left = new Map();
  for (const l of after.split("\n")) left.set(l, (left.get(l) || 0) + 1);
  let n = 0;
  for (const l of before.split("\n")) { const c = left.get(l); if (c) left.set(l, c - 1); else n++; }
  return n;
}

$("check-btn").addEventListener("click", () => runCheck());
$("fix-btn").addEventListener("click", () => {
  const before = $("src").value;
  const after = autoFix(before);
  $("src").value = after;
  const n = changedCount(before, after);
  runCheck({ focus: false, note: n ? `Changed ${plural(n, "line")}.` : "Nothing to change automatically." });
});
$("load-messy").addEventListener("click", async () => {
  const res = await fetch("papers/messy-paper.txt");
  importNotes = [];
  $("src").value = await res.text();
  runCheck();
});
$("file").addEventListener("change", async () => {
  const f = $("file").files[0];
  if (!f) return;
  try { $("src").value = await readFile(f); runCheck(); }
  catch (e) { $("summary").textContent = "That file could not be read: " + e.message; }
});
$("try-btn").addEventListener("click", () => {
  const src = $("src").value;
  if (store.set("sunopaper.custom", src)) location.href = "exam.html?paper=custom";
  else location.href = "exam.html?paper=custom#src=" + encodeURIComponent(src);
});
renderRules();
