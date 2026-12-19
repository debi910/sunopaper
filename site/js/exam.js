import { parsePaper, totalMarks } from "./paper.js";
import * as E from "./engine.js";
import { renderInto, plainOf } from "./render.js";
import { Voice } from "./speech.js";

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const paperId = params.get("paper") || "aptitude-1";
const voice = new Voice();
let paper = null, attempt = null, timerId = null, saidWarnings = new Set(), gotoBuffer = null;
const settings = Object.assign({ listen: false, lights: false, extra: "20", maths: "mathml", rate: "1", size: "", theme: "" },
  JSON.parse(localStorage.getItem("sunopaper.settings") || "{}"));

const TYPE_NAME = { MCQ: "Multiple choice, one answer", NUM: "Type a number", TEXT: "Written answer, not auto-marked" };
const storeKey = () => "sunopaper.attempt." + paperId;

// ---------- loading ----------
async function loadSource() {
  if (paperId === "custom") {
    const src = localStorage.getItem("sunopaper.custom");
    if (!src) throw new Error("No checked paper was found on this device. Open “Check a paper” first.");
    return src;
  }
  if (!/^[a-z0-9-]+$/.test(paperId)) throw new Error("Unknown paper.");
  const res = await fetch(`papers/${paperId}.txt`);
  if (!res.ok) throw new Error("The paper could not be loaded.");
  return res.text();
}

async function init() {
  applyLook();
  try {
    paper = parsePaper(await loadSource());
  } catch (e) {
    $("paper-title-start").textContent = e.message;
    $("start-btn").disabled = true;
    return;
  }
  document.title = paper.title + " · SunoPaper";
  voice.setLang(paper.language);
  $("paper-title-start").textContent = `${paper.title}. ${paper.questions.length} questions, ${totalMarks(paper)} marks, ${paper.minutes} minutes before compensatory time.`;
  if (paper.errors.length) {
    const box = $("paper-errors");
    const h = document.createElement("h2"); h.textContent = "Problems in this paper"; box.append(h);
    const ul = document.createElement("ul");
    for (const err of paper.errors) { const li = document.createElement("li"); li.textContent = err; ul.append(li); }
    box.append(ul);
  }
  const ins = $("instructions");
  if (paper.instructions.length) {
    const h = document.createElement("h2"); h.textContent = "Instructions"; ins.append(h);
    for (const t of paper.instructions) { const p = document.createElement("p"); p.textContent = t; ins.append(p); }
    if (paper.negative) { const p = document.createElement("p"); p.textContent = `Wrong multiple-choice answers lose ${paper.negative} of the question's marks.`; ins.append(p); }
  }
  // settings form
  $("opt-listen").checked = settings.listen || params.get("listen") === "1";
  $("opt-lights").checked = params.get("lights") === "1";
  $("opt-extra").value = settings.extra; $("opt-maths").value = settings.maths; $("opt-rate").value = settings.rate;
  $("opt-size").value = settings.size; $("opt-theme").value = settings.theme;
  $("opt-lights").addEventListener("change", () => { if ($("opt-lights").checked) $("opt-listen").checked = true; });
  for (const id of ["opt-size", "opt-theme"]) $(id).addEventListener("change", () => { readSettings(); applyLook(); });
  const saved = loadAttempt();
  if (saved) $("resume-wrap").hidden = false;
  $("resume-btn").addEventListener("click", () => { readSettings(); begin(saved); });
  $("setup").addEventListener("submit", (ev) => { ev.preventDefault(); readSettings(); begin(null); });
  // Browsers only allow speech after a key press or click on the page, so "autostart"
  // puts the focus on Start and asks for one key press instead of starting silently.
  if (params.get("autostart") === "1" && !paper.errors.length) {
    $("start-btn").textContent = "Press Enter to start (sound on)";
    $("start-btn").focus();
    $("start-btn").scrollIntoView({ block: "center" });
  }
}

function readSettings() {
  settings.listen = $("opt-listen").checked || $("opt-lights").checked;
  settings.lights = $("opt-lights").checked;
  settings.extra = $("opt-extra").value; settings.maths = $("opt-maths").value; settings.rate = $("opt-rate").value;
  settings.size = $("opt-size").value; settings.theme = $("opt-theme").value;
  const { lights, ...persist } = settings;
  localStorage.setItem("sunopaper.settings", JSON.stringify(persist));
}
function applyLook() {
  const r = document.documentElement;
  if (settings.size) r.dataset.size = settings.size; else delete r.dataset.size;
  if (settings.theme) r.dataset.theme = settings.theme; else delete r.dataset.theme;
}
function setLights(on) {
  settings.lights = on;
  document.documentElement.classList.toggle("lights-out", on);
  if (on && !voice.enabled) { voice.enabled = true; settings.listen = true; }
}

// ---------- persistence ----------
function saveAttempt() { if (attempt && !attempt.submitted) localStorage.setItem(storeKey(), JSON.stringify({ sig: paper.title + paper.questions.length, attempt })); }
function loadAttempt() {
  try {
    const d = JSON.parse(localStorage.getItem(storeKey()) || "null");
    if (d && d.sig === paper.title + paper.questions.length && !d.attempt.submitted) return d.attempt;
  } catch { /* ignore */ }
  return null;
}

// ---------- exam ----------
function begin(saved) {
  voice.enabled = settings.listen; voice.rate = Number(settings.rate);
  if (saved) {
    attempt = saved;
    // Resume keeps the time that was left, not the wall clock.
    attempt.startedAt = Date.now() - (attempt.durationSec - (attempt.remainingAtSave ?? attempt.durationSec)) * 1000;
  } else {
    attempt = E.newAttempt(paper, { extraMinutesPerHour: Number(settings.extra), now: Date.now() });
  }
  saidWarnings = new Set();
  $("start").hidden = true; $("results").hidden = true; $("exam").hidden = false;
  $("paper-title").textContent = paper.title;
  setLights(settings.lights);
  buildPalette();
  show(attempt.current, { speakIntro: true });
  tick();
  clearInterval(timerId);
  timerId = setInterval(tick, 1000);
}

function tick() {
  if (!attempt || attempt.submitted) return;
  const left = E.remaining(attempt, Date.now());
  attempt.remainingAtSave = left;
  attempt.items[attempt.current].secondsSpent++;
  const t = $("timer");
  t.textContent = E.formatDuration(left);
  t.setAttribute("aria-label", "Time left " + E.formatDuration(left, { spoken: true }));
  t.classList.toggle("low", left <= 300);
  for (const w of E.dueWarnings(attempt, left, saidWarnings)) {
    saidWarnings.add(w);
    announce(`${E.formatDuration(left, { spoken: true })} left.`, { speak: true, interrupt: false });
  }
  if (left % 10 === 0) saveAttempt();
  if (left <= 0) { announce("Time is up. Your answers have been submitted.", { speak: true }); finish(); }
}

function announce(text, { speak = true, interrupt = true } = {}) {
  const a = $("announce");
  a.textContent = "";
  // a fresh text node makes screen readers re-announce identical messages
  setTimeout(() => { a.textContent = text; }, 30);
  if (speak) voice.say(text, { interrupt });
}

function buildPalette() {
  const ol = $("palette");
  ol.textContent = "";
  paper.questions.forEach((q, i) => {
    const li = document.createElement("li");
    const b = document.createElement("button");
    b.type = "button";
    b.addEventListener("click", () => { show(i, { focus: true }); });
    li.append(b); ol.append(li);
  });
  refreshPalette();
}
const GLYPH = { "answered": "●", "not answered": "○", "marked for review": "◆", "answered and marked for review": "◆●", "not visited": "·" };
function refreshPalette() {
  const buttons = $("palette").querySelectorAll("button");
  attempt.items.forEach((it, i) => {
    const s = E.statusOf(it);
    const b = buttons[i];
    b.dataset.s = s;
    b.innerHTML = `${i + 1}<span class="mark" aria-hidden="true">${GLYPH[s]}</span>`;
    b.setAttribute("aria-label", `Question ${i + 1}, ${s}`);
    if (i === attempt.current) b.setAttribute("aria-current", "step"); else b.removeAttribute("aria-current");
  });
  const c = E.counts(attempt);
  $("counts").textContent = `${c["answered"] + c["answered and marked for review"]} answered, ${c["marked for review"] + c["answered and marked for review"]} marked for review, ${c["not answered"]} seen but not answered, ${c["not visited"]} not visited.`;
}

function show(i, { focus = true, speakIntro = false } = {}) {
  E.goTo(attempt, i);
  const q = paper.questions[i];
  const it = attempt.items[i];
  $("q-heading").textContent = `Question ${i + 1} of ${paper.questions.length}`;
  const neg = q.type === "MCQ" && paper.negative ? ` A wrong answer loses ${round(paper.negative * q.marks)} ${round(paper.negative * q.marks) === 1 ? "mark" : "marks"}.` : "";
  $("q-meta").textContent = `${q.marks} ${q.marks === 1 ? "mark" : "marks"}. ${TYPE_NAME[q.type]}.${neg}${it.marked ? " Marked for review." : ""}`;
  renderInto($("q-text"), q.text, settings.maths);
  const dg = $("q-diagrams"); dg.textContent = "";
  for (const d of q.diagrams) {
    const box = document.createElement("div"); box.className = "diagram";
    const strong = document.createElement("strong"); strong.textContent = "Diagram description: ";
    const span = document.createElement("span"); renderInto(span, d, settings.maths);
    box.append(strong, span); dg.append(box);
  }
  buildAnswer(q, it);
  $("prev").disabled = i === 0;
  $("save-next").textContent = i === paper.questions.length - 1 ? "Save" : "Save and next";
  $("mark-next").textContent = it.marked ? "Unmark review" + (i === paper.questions.length - 1 ? "" : " and next") : "Mark for review" + (i === paper.questions.length - 1 ? "" : " and next");
  refreshPalette();
  saveAttempt();
  if (focus) $("q-heading").focus();
  if (voice.enabled) {
    const intro = speakIntro ? `Exam started. ${paper.questions.length} questions. ${E.formatDuration(E.remaining(attempt, Date.now()), { spoken: true })} on the clock. Press H for help at any time. ` : "";
    voice.say(intro + questionSpeech(q, i));
  }
}
function round(n) { return Math.round(n * 100) / 100; }

function questionSpeech(q, i) {
  const it = attempt.items[i];
  let s = `Question ${i + 1} of ${paper.questions.length}. ${$("q-meta").textContent} ${q.text}. `;
  for (const d of q.diagrams) s += `Diagram description: ${d}. `;
  if (q.type === "MCQ") s += optionsSpeech(q) + " ";
  if (E.hasAnswer(it)) s += `Your current answer: ${answerSpeech(q, it.answer)}.`;
  else s += q.type === "MCQ" ? "Press 1 to " + q.options.length + " to answer." : "Type your answer, then press Enter.";
  return s;
}
function optionsSpeech(q) { return "Options. " + q.options.map((o, k) => `${k + 1}, ${o.key}: ${o.text}.`).join(" "); }
function answerSpeech(q, v) {
  if (q.type === "MCQ") { const o = q.options.find(o => o.key === v); return o ? `option ${o.key}, ${o.text}` : String(v); }
  return String(v);
}

function buildAnswer(q, it) {
  const f = $("answer-form");
  f.textContent = "";
  if (q.type === "MCQ") {
    const fs = document.createElement("fieldset");
    const lg = document.createElement("legend"); lg.textContent = "Choose one answer"; fs.append(lg);
    const wrap = document.createElement("div"); wrap.className = "options";
    q.options.forEach((o) => {
      const label = document.createElement("label"); label.className = "option";
      const input = document.createElement("input"); input.type = "radio"; input.name = "opt"; input.value = o.key;
      input.checked = it.answer === o.key;
      const key = document.createElement("span"); key.className = "key"; key.textContent = o.key + ")";
      const txt = document.createElement("span"); renderInto(txt, o.text, settings.maths);
      label.append(input, key, txt);
      input.addEventListener("change", () => { setAnswer(o.key); });
      input.addEventListener("focus", () => { if (voice.enabled) voice.say(`Option ${o.key}: ${o.text}. ${input.checked ? "Selected" : "Not selected"}.`); });
      wrap.append(label);
    });
    fs.append(wrap); f.append(fs);
  } else {
    const field = document.createElement("div"); field.className = "field";
    const id = "ans-input";
    const label = document.createElement("label"); label.htmlFor = id;
    label.textContent = q.type === "NUM" ? "Your answer, a number" : "Your answer";
    const input = q.type === "NUM" ? document.createElement("input") : document.createElement("textarea");
    input.id = id;
    if (q.type === "NUM") { input.type = "text"; input.inputMode = "decimal"; input.setAttribute("pattern", "-?[0-9]*[.]?[0-9]*"); }
    input.value = it.answer ?? "";
    const hint = document.createElement("span"); hint.className = "hint"; hint.id = "ans-hint";
    hint.textContent = q.type === "NUM" ? "Digits only, with a decimal point if needed. Press Enter to save." : "Your text is saved as you type.";
    input.setAttribute("aria-describedby", "ans-hint");
    input.addEventListener("input", () => { E.answer(attempt, input.value.trim()); refreshPalette(); saveAttempt(); });
    input.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter" && q.type === "NUM") { ev.preventDefault(); saveNext(); }
    });
    field.append(label, input, hint); f.append(field);
  }
  f.onsubmit = (ev) => { ev.preventDefault(); saveNext(); };
}

function setAnswer(v) {
  E.answer(attempt, v);
  refreshPalette(); saveAttempt();
  const q = paper.questions[attempt.current];
  announce(`Saved: ${answerSpeech(q, v)}.`);
  const r = $("answer-form").querySelector(`input[value="${v}"]`);
  if (r) r.checked = true;
}

function saveNext() {
  const i = attempt.current;
  const it = attempt.items[i];
  const q = paper.questions[i];
  if (q.type === "NUM" && E.hasAnswer(it) && !Number.isFinite(Number(it.answer))) {
    announce(`“${it.answer}” is not a number. Use digits and a decimal point.`);
    return;
  }
  if (i < paper.questions.length - 1) show(i + 1);
  else { announce(E.hasAnswer(it) ? "Saved. This is the last question. Submit when you are ready." : "This is the last question. Submit when you are ready."); refreshPalette(); }
}
function markNext() {
  const marked = E.toggleMark(attempt);
  const i = attempt.current;
  refreshPalette(); saveAttempt();
  if (i < paper.questions.length - 1) { show(i + 1); announce(marked ? `Question ${i + 1} marked for review.` : `Question ${i + 1} unmarked.`, { speak: false }); }
  else { show(i); announce(marked ? "Marked for review." : "Unmarked."); }
}
function clearAns() {
  E.clearAnswer(attempt);
  show(attempt.current, { focus: false });
  announce("Answer cleared.");
}

function summarySpeech() {
  const c = E.counts(attempt);
  const list = (pred) => attempt.items.map((it, i) => pred(it) ? i + 1 : null).filter(Boolean);
  const unanswered = list(it => !E.hasAnswer(it));
  const marked = list(it => it.marked);
  return `${$("counts").textContent} ${unanswered.length ? "Unanswered: questions " + unanswered.join(", ") + "." : "All questions answered."} ${marked.length ? "Marked for review: " + marked.join(", ") + "." : ""} Time left: ${E.formatDuration(E.remaining(attempt, Date.now()), { spoken: true })}.`;
}

function askSubmit() {
  $("confirm-body").textContent = summarySpeech();
  $("confirm").showModal();
  voice.say("Submit the exam? " + summarySpeech() + " Press Enter to go back, or Tab to Submit now.");
  $("confirm-no").focus();
}

function finish() {
  if (!attempt || attempt.submitted) return;
  attempt.submitted = true;
  clearInterval(timerId);
  localStorage.removeItem(storeKey());
  if ($("confirm").open) $("confirm").close();
  setLights(false);
  showResults();
}

function showResults() {
  const s = E.score(paper, attempt);
  $("exam").hidden = true; $("results").hidden = false;
  $("res-score").textContent = `${s.total} out of ${s.max}`;
  $("res-summary").textContent = `${s.correct} correct, ${s.wrong} wrong, ${s.skipped} skipped${s.unmarked ? `, ${s.unmarked} written ${s.unmarked === 1 ? "answer" : "answers"} for your teacher to mark` : ""}.${paper.negative ? ` Negative marking: ${paper.negative} of the marks per wrong multiple-choice answer.` : ""}`;
  const list = $("res-list"); list.textContent = "";
  paper.questions.forEach((q, i) => {
    const r = s.perQuestion[i];
    const it = attempt.items[i];
    const sec = document.createElement("section"); sec.className = "card"; sec.style.marginBottom = ".8rem";
    const h = document.createElement("h3");
    h.textContent = `Question ${i + 1}: ${r.result}${r.points ? ` (${r.points > 0 ? "+" : ""}${r.points})` : ""}`;
    h.className = r.result === "correct" ? "ok" : r.result === "wrong" ? "no" : "muted";
    const qt = document.createElement("p"); renderInto(qt, q.text, settings.maths);
    const yours = document.createElement("p");
    yours.textContent = "Your answer: " + (E.hasAnswer(it) ? plainOf(answerSpeech(q, it.answer)) : "none");
    sec.append(h, qt, yours);
    if (q.type !== "TEXT") {
      const right = document.createElement("p");
      const correct = q.type === "MCQ" ? q.options.filter(o => o.correct).map(o => `${o.key}) ${o.text}`).join(", ") : `${q.answer}${q.tolerance ? " ± " + q.tolerance : ""}`;
      const lab = document.createElement("span"); lab.textContent = "Correct answer: ";
      const val = document.createElement("span"); renderInto(val, correct, settings.maths);
      right.append(lab, val); sec.append(right);
    }
    if (q.explanation) { const ex = document.createElement("p"); const b = document.createElement("strong"); b.textContent = "Why: "; const sp = document.createElement("span"); renderInto(sp, q.explanation, settings.maths); ex.append(b, sp); sec.append(ex); }
    list.append(sec);
  });
  // practice report: computed from the attempt, nothing estimated
  const rep = $("res-report"); rep.textContent = "";
  const tbl = document.createElement("table");
  tbl.innerHTML = "<caption class='sr-only'>Time spent on each question</caption><thead><tr><th scope='col'>Question</th><th scope='col'>Time spent</th><th scope='col'>Result</th></tr></thead>";
  const tb = document.createElement("tbody");
  attempt.items.forEach((it, i) => {
    const tr = document.createElement("tr");
    for (const v of [`Question ${i + 1}`, E.formatDuration(it.secondsSpent, { spoken: true }), s.perQuestion[i].result]) { const td = document.createElement("td"); td.textContent = v; tr.append(td); }
    tb.append(tr);
  });
  tbl.append(tb); rep.append(tbl);
  const used = attempt.items.reduce((a, it) => a + it.secondsSpent, 0);
  const slowest = attempt.items.map((it, i) => [it.secondsSpent, i + 1]).sort((a, b) => b[0] - a[0])[0];
  const p = document.createElement("p");
  p.textContent = `You used ${E.formatDuration(used, { spoken: true })} of ${E.formatDuration(attempt.durationSec, { spoken: true })}. You spent longest on question ${slowest[1]}.`;
  rep.append(p);
  $("res-h").focus();
  voice.say(`Your result: ${s.total} out of ${s.max}. ${$("res-summary").textContent} The question-by-question review follows on the page.`);
}

// ---------- buttons ----------
$("save-next").addEventListener("click", saveNext);
$("mark-next").addEventListener("click", markNext);
$("clear").addEventListener("click", clearAns);
$("prev").addEventListener("click", () => { if (attempt.current > 0) show(attempt.current - 1); });
$("submit-btn").addEventListener("click", askSubmit);
$("confirm-no").addEventListener("click", () => { $("confirm").close(); voice.say("Back to the questions."); $("q-heading").focus(); });
$("confirm-yes").addEventListener("click", finish);
$("time-btn").addEventListener("click", () => announce(`${E.formatDuration(E.remaining(attempt, Date.now()), { spoken: true })} left.`));
$("again").addEventListener("click", () => { $("results").hidden = true; begin(null); });
$("lightsout-exit").addEventListener("click", () => { setLights(false); announce("Screen is back on."); });

// ---------- listen-mode keys ----------
document.addEventListener("keydown", (ev) => {
  if (!attempt || attempt.submitted || $("exam").hidden) return;
  if (ev.key === "Escape") { voice.stop(); return; }
  if (!voice.enabled || ev.ctrlKey || ev.altKey || ev.metaKey) return;
  const tag = (ev.target.tagName || "").toLowerCase();
  if ((tag === "input" && ev.target.type !== "radio") || tag === "textarea" || $("confirm").open) return;
  const k = ev.key.toLowerCase();
  const q = paper.questions[attempt.current];
  if (gotoBuffer !== null) {
    if (/^[0-9]$/.test(k)) { gotoBuffer += k; ev.preventDefault(); voice.say(gotoBuffer); return; }
    if (k === "enter") {
      ev.preventDefault();
      const n = Number(gotoBuffer); gotoBuffer = null;
      if (n >= 1 && n <= paper.questions.length) show(n - 1); else voice.say("There is no question " + n);
      return;
    }
    gotoBuffer = null;
  }
  const handled = () => ev.preventDefault();
  if (q.type === "MCQ") {
    const idx = /^[1-8]$/.test(k) ? Number(k) - 1 : "abcdefgh".indexOf(k) >= 0 && k.length === 1 ? "abcdefgh".indexOf(k) : -1;
    if (idx >= 0 && idx < q.options.length && !(k === "g")) { handled(); setAnswer(q.options[idx].key); return; }
  }
  switch (k) {
    case "r": handled(); attempt.items[attempt.current].repeats++; voice.say(questionSpeech(q, attempt.current)); break;
    case "o": handled(); if (q.type === "MCQ") voice.say(optionsSpeech(q)); else voice.say("This question has no options. Type your answer."); break;
    case "n": handled(); if (attempt.current < paper.questions.length - 1) show(attempt.current + 1); else voice.say("This is the last question. Press S for a summary, then use the Submit button."); break;
    case "p": handled(); if (attempt.current > 0) show(attempt.current - 1); else voice.say("This is the first question."); break;
    case "m": handled(); markNext(); break;
    case "x": handled(); clearAns(); break;
    case "t": handled(); voice.say(`${E.formatDuration(E.remaining(attempt, Date.now()), { spoken: true })} left.`); break;
    case "s": handled(); voice.say(summarySpeech()); break;
    case "g": handled(); gotoBuffer = ""; voice.say("Go to question number. Type the number, then press Enter."); break;
    case "l": handled(); setLights(!settings.lights); voice.say(settings.lights ? "Lights out." : "Screen is back on."); break;
    case "h": handled(); voice.say("Keys: R repeat the question. O options. 1 to 4 choose. N next. P previous. G and a number to jump. M mark for review. X clear. T time left. S summary. L lights. Escape stops speech. To submit, Tab to the Submit button and press Enter."); break;
    case "enter":
      if (q.type === "MCQ" && tag !== "button" && tag !== "a") { handled(); saveNext(); }
      break;
  }
});

if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
init();
