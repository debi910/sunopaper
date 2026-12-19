// The live demo on the home page. It uses the same modules as the real app:
// the paper parser, the maths renderer, the voice and the checker.
import { parsePaper } from "./paper.js";
import { renderInto, plainOf } from "./render.js";
import { Voice } from "./speech.js";
import { checkBlocks, toBlocksFromText, summarize, autoFix } from "./checker.js";

const $ = (id) => document.getElementById(id);
const plural = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;

// ---------- tabs (WAI-ARIA tabs pattern; switching is instant: it is a keyboard action) ----------
const tabs = [$("tab-cand"), $("tab-teach")];
function selectTab(t, focus = false) {
  for (const x of tabs) {
    const on = x === t;
    x.setAttribute("aria-selected", String(on));
    x.tabIndex = on ? 0 : -1;
    $(x.getAttribute("aria-controls")).hidden = !on;
  }
  if (focus) t.focus();
  if (t === tabs[1]) runCheck();
  if (t !== tabs[0]) setLights(false);
}
tabs.forEach((t, i) => {
  t.addEventListener("click", () => selectTab(t));
  t.addEventListener("keydown", (e) => {
    const k = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (k) { e.preventDefault(); selectTab(tabs[(i + k + tabs.length) % tabs.length], true); }
    if (e.key === "Home") { e.preventDefault(); selectTab(tabs[0], true); }
    if (e.key === "End") { e.preventDefault(); selectTab(tabs[tabs.length - 1], true); }
  });
});

// ---------- candidate demo ----------
const voice = new Voice();
voice.onSay = (t) => { $("demo-cap").textContent = t; };
let questions = [];
let current = 0;
let pending = null;
const saved = [];

function optionsSpeech(q) { return "Options. " + q.options.map((o, k) => `${k + 1}, ${o.key}: ${plainOf(o.text)}.`).join(" "); }
function questionSpeech(i) {
  const q = questions[i];
  return `Question ${i + 1} of ${questions.length}. ${plainOf(q.text)} ${optionsSpeech(q)} Press 1 to ${q.options.length} to choose, then Enter to save.`;
}

function show(i) {
  current = i; pending = null;
  const q = questions[i];
  $("demo-qh").textContent = `Question ${i + 1} of ${questions.length}`;
  $("demo-meta").textContent = `Quantitative aptitude · ${plural(q.marks, "mark")}`;
  renderInto($("demo-q"), q.text, "words");
  const box = $("demo-options"); box.textContent = "";
  q.options.forEach((o) => {
    const label = document.createElement("label"); label.className = "option";
    const input = document.createElement("input"); input.type = "radio"; input.name = "demo-ans"; input.value = o.key;
    input.setAttribute("aria-label", `${o.key}) ${plainOf(o.text)}`);
    input.checked = saved[i] === o.key;
    input.addEventListener("change", () => { pending = o.key; status(`Option ${o.key} chosen, not saved yet.`); });
    const key = document.createElement("span"); key.className = "key"; key.textContent = o.key + ")"; key.setAttribute("aria-hidden", "true");
    const txt = document.createElement("span"); txt.setAttribute("aria-hidden", "true"); renderInto(txt, o.text, "words");
    label.append(input, key, txt);
    box.append(label);
  });
  $("demo-save").textContent = i < questions.length - 1 ? "Save and next" : "Save";
  drawPalette();
}

function drawPalette() {
  const pal = $("demo-pal"); pal.textContent = "";
  for (let k = 0; k < 8; k++) {
    const s = document.createElement("span"); s.textContent = k + 1;
    s.dataset.s = k === current ? "current" : saved[k] ? "answered" : "";
    pal.append(s);
  }
}

function status(t, speak = true) {
  $("demo-status").textContent = t;
  if (speak && voice.enabled) voice.say(t);
}

function save() {
  const q = questions[current];
  if (!pending) { status("Nothing chosen yet. Choose an option first."); return; }
  saved[current] = pending;
  const o = q.options.find((x) => x.key === pending);
  const said = `Saved: option ${o.key}, ${plainOf(o.text)}.`;
  if (current < questions.length - 1) {
    show(current + 1);
    $("demo-status").textContent = said + " Now on question 2.";
    if (voice.enabled) voice.say(said + " " + questionSpeech(current));
  } else {
    drawPalette();
    const right = questions.filter((qq, k) => qq.options.find((x) => x.correct)?.key === saved[k]).length;
    status(`${said} Demo done: ${right} of ${questions.length} correct. The full exam has 8 questions, a timer and a results review.`);
  }
}

function setLights(on) {
  $("demo-dark").classList.toggle("on", on);
  if (on) {
    voice.enabled = true;
    $("demo-lights-off").focus();
    voice.say(questionSpeech(current));
  } else {
    voice.stop();
    if (document.activeElement === $("demo-lights-off")) $("demo-lights").focus();
  }
}

$("demo-save").addEventListener("click", save);
$("demo-hear").addEventListener("click", () => { voice.enabled = true; voice.say(questionSpeech(current)); });
$("demo-lights").addEventListener("click", () => setLights(true));
$("demo-lights-off").addEventListener("click", () => setLights(false));
$("panel-cand").addEventListener("keydown", (e) => {
  if (!$("demo-dark").classList.contains("on") || e.ctrlKey || e.metaKey || e.altKey) return;
  const q = questions[current];
  if (/^[1-4]$/.test(e.key) && q.options[Number(e.key) - 1]) {
    e.preventDefault();
    const o = q.options[Number(e.key) - 1];
    pending = o.key;
    const r = $("demo-options").querySelector(`input[value="${o.key}"]`); if (r) r.checked = true;
    voice.say(`Option ${o.key}, ${plainOf(o.text)}. Chosen. Press Enter to save.`);
  } else if (e.key === "Enter") { e.preventDefault(); save(); }
  else if (e.key.toLowerCase() === "r") { e.preventDefault(); voice.say(questionSpeech(current)); }
  else if (e.key === "Escape" || e.key.toLowerCase() === "l") { e.preventDefault(); setLights(false); }
});

// A quiet countdown, only for the look of the exam bar (the real exam has the real timer).
let secs = 14 * 60 + 59;
setInterval(() => { if (document.hidden) return; secs = Math.max(0, secs - 1); $("demo-timer").textContent = `${String(Math.floor(secs / 60)).padStart(2, "0")}:${String(secs % 60).padStart(2, "0")}`; }, 1000);

fetch("papers/aptitude-1.txt").then((r) => r.text()).then((src) => {
  questions = parsePaper(src).questions.filter((q) => q.type === "MCQ").slice(0, 2);
  show(0);
}).catch(() => { $("demo-q").textContent = "The demo could not load. Try the full exam instead."; });

// ---------- teacher demo ----------
const SAMPLE = `Q [MCQ] [1]
Using the graph on the right, find x² + 3x when x = ½.
![](graph.png)
(a) 1¾ (b) 2 (c) 2¼ (d) 3

Q [MCQ] [1]
Which of these is NOT a prime number? ______
A) 2
B) 9 *
C) 11`;

function runCheck() {
  const text = $("demo-src").value;
  const findings = checkBlocks(toBlocksFromText(text));
  const s = summarize(findings);
  const tally = $("demo-tally"); tally.textContent = "";
  for (const [n, w] of [[s.blocker, "blocker"], [s.warning, "warning"]]) {
    const p = document.createElement("span"); p.className = "pill";
    const b = document.createElement("b"); b.textContent = n;
    p.append(b, document.createTextNode(" " + (n === 1 ? w : w + "s")));
    tally.append(p);
  }
  const box = $("demo-findings"); box.textContent = "";
  findings.sort((a, b) => (a.severity === "blocker" ? 0 : 1) - (b.severity === "blocker" ? 0 : 1) || a.line - b.line);
  for (const f of findings) {
    const art = document.createElement("article"); art.className = "finding"; art.dataset.sev = f.severity;
    const h = document.createElement("h3");
    const sev = document.createElement("span"); sev.className = "sev"; sev.textContent = f.severity + " ";
    h.append(sev, document.createTextNode(`${f.title}, line ${f.line}`));
    const fix = document.createElement("p"); fix.className = "hint"; fix.style.margin = ".2rem 0 0"; fix.textContent = f.fix;
    art.append(h, fix);
    box.append(art);
  }
  if (!findings.length) { const p = document.createElement("p"); p.className = "hint"; p.textContent = "No problems found by these checks."; box.append(p); }
}
let debounce;
$("demo-src").value = SAMPLE;
$("demo-src").addEventListener("input", () => { clearTimeout(debounce); debounce = setTimeout(runCheck, 150); });
$("demo-fix").addEventListener("click", () => { $("demo-src").value = autoFix($("demo-src").value); runCheck(); });
$("demo-reset").addEventListener("click", () => { $("demo-src").value = SAMPLE; runCheck(); });
