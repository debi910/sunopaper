// Render question text with maths into DOM nodes.
// mode "words" (default): maths is drawn for sighted readers, but screen readers get
//   unambiguous words instead (the drawing is aria-hidden). Works with any screen reader.
// mode "mathml": real MathML is exposed, for screen readers that read and navigate maths
//   (for example NVDA with MathCAT, JAWS, VoiceOver).
import temml from "../vendor/temml.mjs";
import { segments } from "./paper.js";
import { speakMath } from "./mathspeech.js";

// Pictures left in a paper as Markdown are never shown as raw markup.
function pictureText(text) {
  return String(text).replace(/!\[([^\]]*)\]\([^)]*\)/g, (_, alt) => alt.trim() ? `[Picture: ${alt.trim()}]` : "[Picture with no description]");
}

const TABLE_ROW = /^\s*\|.*\|\s*$/;
const SEP_ROW = /^\s*\|(?:\s*:?-{3,}:?\s*\|)+\s*$/;

// Split text into runs of plain lines and pipe tables ("| a | b |" lines).
export function blocksOf(text) {
  const out = [];
  for (const line of String(text).split("\n")) {
    const isRow = TABLE_ROW.test(line);
    const last = out[out.length - 1];
    if (isRow && last?.table) last.rows.push(line);
    else if (isRow) out.push({ table: true, rows: [line] });
    else if (last && !last.table) last.text += "\n" + line;
    else out.push({ table: false, text: line });
  }
  return out.map(b => {
    if (!b.table) return b;
    const header = b.rows.length > 2 && SEP_ROW.test(b.rows[1]);
    const cells = b.rows.filter(r => !SEP_ROW.test(r)).map(r => r.trim().slice(1, -1).split("|").map(c => c.trim()));
    return { table: true, header, head: header ? cells[0] : null, body: header ? cells.slice(1) : cells };
  });
}

function tableSpeech(t) {
  const n = t.body.length;
  let s = `Table with ${n} ${n === 1 ? "row" : "rows"}. `;
  if (t.head) s += `Columns: ${t.head.map(plainInline).join(", ")}. `;
  t.body.forEach((row, i) => {
    s += `Row ${i + 1}: ` + row.map((c, k) => t.head && t.head[k] ? `${plainInline(t.head[k])} ${plainInline(c)}` : plainInline(c)).join(", ") + ". ";
  });
  return s + "End of table. ";
}

function renderTable(t, mode) {
  const table = document.createElement("table");
  table.className = "qtable";
  if (t.head) {
    const thead = document.createElement("thead"); const tr = document.createElement("tr");
    for (const c of t.head) { const th = document.createElement("th"); th.scope = "col"; renderInline(th, c, mode); tr.append(th); }
    thead.append(tr); table.append(thead);
  }
  const tbody = document.createElement("tbody");
  for (const row of t.body) {
    const tr = document.createElement("tr");
    for (const c of row) { const td = document.createElement("td"); renderInline(td, c, mode); tr.append(td); }
    tbody.append(tr);
  }
  table.append(tbody);
  return table;
}

export function renderInto(el, text, mode = "words") {
  el.textContent = "";
  for (const b of blocksOf(text)) {
    if (b.table) { el.append(renderTable(b, mode)); continue; }
    const span = document.createElement("span");
    renderInline(span, b.text.replace(/^\n+|\n+$/g, ""), mode);
    el.append(span);
  }
}

function renderInline(el, text, mode) {
  for (const seg of segments(pictureText(text))) {
    if (seg.t !== undefined) { el.append(document.createTextNode(seg.t)); continue; }
    const words = speakMath(seg.m);
    const holder = document.createElement("span");
    let drawn = false;
    try {
      temml.render("\\displaystyle " + seg.m, holder, { throwOnError: true });
      drawn = Boolean(holder.querySelector("math"));
    } catch { drawn = false; }
    if (!drawn) { const s = document.createElement("span"); s.textContent = words; el.append(s); continue; }
    if (mode === "mathml") {
      holder.querySelector("math").setAttribute("alttext", words);
      el.append(...holder.childNodes);
    } else {
      const vis = document.createElement("span");
      vis.setAttribute("aria-hidden", "true");
      vis.append(...holder.childNodes);
      const sr = document.createElement("span");
      sr.className = "sr-only";
      sr.textContent = words;
      el.append(vis, sr);
    }
  }
}

function plainInline(text) {
  return segments(pictureText(text)).map(s => s.t !== undefined ? s.t : speakMath(s.m)).join("").replace(/\s+/g, " ").trim();
}

// Plain spoken form of a string with $...$ maths, pictures and tables.
export function plainOf(text) {
  return blocksOf(text).map(b => b.table ? tableSpeech(b) : plainInline(b.text)).join(" ").replace(/\s+/g, " ").trim();
}
