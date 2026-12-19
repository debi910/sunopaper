import { RULES, SOURCES, checkBlocks, toBlocksFromText, summarize, autoFix } from "./checker.js";
import { parsePaper } from "./paper.js";

const $ = (id) => document.getElementById(id);
const SEV_WORD = { blocker: "Blocker", warning: "Warning", info: "Note" };

function link(src) {
  const a = document.createElement("a");
  a.href = SOURCES[src].url; a.textContent = SOURCES[src].label; a.rel = "noopener";
  return a;
}

function renderRules() {
  const box = $("rules");
  const ul = document.createElement("ul");
  for (const r of RULES) {
    const li = document.createElement("li");
    const b = document.createElement("strong"); b.textContent = r.title + " (" + SEV_WORD[r.severity].toLowerCase() + "). ";
    li.append(b, document.createTextNode("Fix: " + r.fix + " Based on: "));
    r.sources.forEach((s, k) => { if (k) li.append(document.createTextNode("; ")); li.append(link(s)); });
    li.append(document.createTextNode("."));
    ul.append(li);
  }
  box.append(ul);
}

function runCheck({ focus = true } = {}) {
  const text = $("src").value;
  const findings = checkBlocks(toBlocksFromText(text));
  const s = summarize(findings);
  const box = $("findings"); box.textContent = "";
  $("summary").textContent = findings.length
    ? `${s.blocker} ${s.blocker === 1 ? "blocker" : "blockers"}, ${s.warning} ${s.warning === 1 ? "warning" : "warnings"}, ${s.info} ${s.info === 1 ? "note" : "notes"}. Blockers make a question impossible to answer without help.`
    : "No problems found by these checks. That does not prove the paper is fully accessible; try it as a practice exam with a screen reader.";
  findings.sort((a, b) => a.line - b.line);
  for (const f of findings) {
    const art = document.createElement("article"); art.className = "finding"; art.dataset.sev = f.severity;
    const h = document.createElement("h3"); h.style.margin = "0";
    const sev = document.createElement("span"); sev.className = "sev"; sev.textContent = SEV_WORD[f.severity] + ": ";
    h.append(sev, document.createTextNode(`${f.title}, line ${f.line}`));
    const q = document.createElement("blockquote"); q.textContent = f.excerpt;
    const fix = document.createElement("p"); fix.style.margin = ".3rem 0"; fix.textContent = "Fix: " + f.fix;
    const src = document.createElement("p"); src.className = "hint"; src.style.margin = "0";
    src.append(document.createTextNode("Based on: "));
    f.sources.forEach((s2, k) => { if (k) src.append(document.createTextNode("; ")); src.append(link(s2)); });
    art.append(h, q, fix, src);
    box.append(art);
  }
  const paper = parsePaper(text);
  const ready = $("exam-ready");
  ready.hidden = false;
  if (paper.questions.length && !paper.errors.length) {
    $("parse-status").textContent = `${paper.questions.length} questions read correctly.` + (s.blocker ? " It still has blockers: a blind candidate could not answer every question." : "");
    $("try-btn").disabled = false;
  } else {
    $("parse-status").textContent = "Before it can run as an exam: " + (paper.errors.slice(0, 4).join(" ") || "add questions.");
    $("try-btn").disabled = !paper.questions.length;
  }
  if (focus) $("out-h").focus();
}

async function readFile(file) {
  if (/\.docx$/i.test(file.name)) {
    const buf = await file.arrayBuffer();
    const result = await window.mammoth.convertToHtml({ arrayBuffer: buf }, {
      convertImage: window.mammoth.images.imgElement(() => Promise.resolve({ src: "picture" })),
    });
    return htmlToPaperText(result.value);
  }
  return file.text();
}

// Word HTML -> plain paper text, keeping what the checks need: pictures (with their alt text) and tables.
function htmlToPaperText(html) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const out = [];
  for (const el of doc.body.children) {
    if (el.tagName === "TABLE") {
      const rows = [...el.querySelectorAll("tr")];
      rows.forEach((tr, k) => {
        out.push("| " + [...tr.children].map(c => c.textContent.trim().replace(/\|/g, "/")).join(" | ") + " |");
        if (k === 0 && tr.querySelector("th")) out.push("|" + [...tr.children].map(() => " --- ").join("|") + "|");
      });
      continue;
    }
    const items = el.tagName === "UL" || el.tagName === "OL" ? [...el.children] : [el];
    for (const it of items) {
      let line = "";
      it.childNodes.forEach(function walk(n) {
        if (n.nodeType === 3) line += n.textContent;
        else if (n.tagName === "IMG") line += ` ![${(n.getAttribute("alt") || "").replace(/[\]\n]/g, " ")}](picture) `;
        else n.childNodes.forEach(walk);
      });
      out.push(line.replace(/\s+$/, ""));
    }
  }
  return out.join("\n");
}

$("check-btn").addEventListener("click", () => runCheck());
$("fix-btn").addEventListener("click", () => {
  const before = $("src").value;
  const after = autoFix(before);
  const changed = before.split("\n").filter((l, i) => l !== after.split("\n")[i]).length;
  $("src").value = after;
  runCheck({ focus: false });
  $("summary").textContent = `Changed ${changed} ${changed === 1 ? "line" : "lines"}. ` + $("summary").textContent;
});
$("load-messy").addEventListener("click", async () => {
  const res = await fetch("papers/messy-paper.txt");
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
  localStorage.setItem("sunopaper.custom", $("src").value);
  location.href = "exam.html?paper=custom";
});
renderRules();
