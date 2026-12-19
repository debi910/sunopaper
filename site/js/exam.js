import { parsePaper, totalMarks } from "./paper.js";
import * as E from "./engine.js";
import { renderInto, plainOf } from "./render.js";
import { Voice } from "./speech.js";
import { store, hash } from "./store.js";

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const paperId = params.get("paper") || "aptitude-1";
const voice = new Voice();
let fullPaper = null;   // the paper as loaded
let paper = null;       // the paper being taken (may be a "practise wrong answers" subset)
let source = "", sig = "";
let attempt = null, timerId = null, saidWarnings = new Set(), gotoBuffer = null;
let pending = undefined; // a choice made on the current question but not saved yet (as in NTA/TCS exams)
let speakFocus = true;   // speak focused controls in listen mode (off while we move focus ourselves)
const settings = Object.assign({ listen: false, lights: false, extra: "20", maths: "words", rate: "1", size: "", theme: "" },
  store.json("sunopaper.settings", {}));
if (settings.maths !== "words" && settings.maths !== "mathml") settings.maths = "words";

const TYPE_NAME = { MCQ: "Multiple choice, one answer", NUM: "Type a number", TEXT: "Written answer, not auto-marked" };
const storeKey = () => "sunopaper.attempt." + paperId;

voice.onSay = (text) => { const c = $("caption-text"); if (c) c.textContent = text; };

// ---------- loading ----------
async function loadSource() {
  if (paperId === "custom") {
    let fromHash = null;
    if (location.hash.startsWith("#src=")) {
      try { fromHash = decodeURIComponent(location.hash.slice(5)); }
      catch { throw new Error("This practice paper link is damaged. Open it again from “Check a paper”."); }
    }
    const src = fromHash || store.get("sunopaper.custom");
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
    source = await loadSource();
    fullPaper = paper = parsePaper(source);
    sig = hash(source);
  } catch (e) {
    $("paper-title-start").textContent = e.message;
    $("start-btn").disabled = true;
    return;
  }
  document.title = paper.title + " · SunoPaper";
  voice.setLang(paper.language);
  for (const id of ["exam", "results", "instructions"]) $(id).lang = paper.language;
  $("paper-title-start").textContent = `${paper.title}. ${paper.questions.length} ${paper.questions.length === 1 ? "question" : "questions"}, ${totalMarks(paper)} ${totalMarks(paper) === 1 ? "mark" : "marks"}, ${paper.minutes} ${paper.minutes === 1 ? "minute" : "minutes"} before compensatory time.`;
  if (paper.errors.length) {
    const box = $("paper-errors");
    const h = document.createElement("h2"); h.textContent = "Problems in this paper"; box.append(h);
    const ul = document.createElement("ul");
    for (const err of paper.errors) { const li = document.createElement("li"); li.textContent = err; ul.append(li); }
    box.append(ul);
  }
  const ins = $("instructions");
  if (paper.instructions.length || paper.negative) {
    const h = document.createElement("h2"); h.textContent = "Instructions"; h.lang = "en-IN"; ins.append(h);
    for (const t of paper.instructions) { const p = document.createElement("p"); p.textContent = t; ins.append(p); }
    if (paper.negative) { const p = document.createElement("p"); p.lang = "en-IN"; p.textContent = `Wrong multiple-choice answers lose ${paper.negative} of the question's marks.`; ins.append(p); }
  }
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
  if (paper.errors.length) {
    // A paper with errors could mark answers wrongly, so it cannot be started.
    $("start-btn").disabled = true;
    $("start-btn").textContent = "Fix the problems above to start";
  } else if (params.get("autostart") === "1") {
    // Never let one key press throw away a saved attempt: focus Resume when there is one.
    const target = saved ? $("resume-btn") : $("start-btn");
    if (!saved) $("start-btn").textContent = "Press Enter to start (sound on)";
    else $("resume-btn").textContent = "Press Enter to resume your saved attempt (sound on)";
    target.focus();
    target.scrollIntoView({ block: "center" });
  }
}

function readSettings() {
  settings.listen = $("opt-listen").checked || $("opt-lights").checked;
  settings.lights = $("opt-lights").checked;
  settings.extra = $("opt-extra").value; settings.maths = $("opt-maths").value; settings.rate = $("opt-rate").value;
  settings.size = $("opt-size").value; settings.theme = $("opt-theme").value;
  const { lights, ...persist } = settings;
  store.set("sunopaper.settings", JSON.stringify(persist));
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
function saveAttempt() {
  if (!attempt || attempt.submitted || paper !== fullPaper) return;
  store.set(storeKey(), JSON.stringify({ sig, attempt }));
}
function loadAttempt() {
  const d = store.json(storeKey(), null);
  if (d && d.sig === sig && d.attempt && !d.attempt.submitted && d.attempt.items?.length === paper.questions.length) return d.attempt;
  return null;
}

// ---------- exam ----------
function begin(saved, subset = null) {
  voice.enabled = settings.listen; voice.rate = Number(settings.rate);
  paper = subset || fullPaper;
  pending = undefined; gotoBuffer = null;
  if (saved) {
    attempt = saved;
    // Resume keeps the time that was left, not the wall clock.
    const left = attempt.remainingAtSave ?? attempt.durationSec;
    attempt.startedAt = Date.now() - (attempt.durationSec - left) * 1000;
    saidWarnings = new Set(E.dueWarnings(attempt, left, new Set())); // don't repeat warnings already passed
  } else {
    attempt = E.newAttempt(paper, { extraMinutesPerHour: Number(settings.extra), now: Date.now() });
    saidWarnings = new Set();
  }
  $("storage-note").hidden = store.persistent;
  $("start").hidden = true; $("results").hidden = true; $("exam").hidden = false;
  $("paper-title").textContent = paper === fullPaper ? paper.title : `${fullPaper.title}: practice round`;
  setLights(settings.lights);
  buildPalette();
  show(attempt.current, { speakIntro: true });
  updateTimer(E.remaining(attempt, Date.now()));
  clearInterval(timerId);
  timerId = setInterval(tick, 1000);
}

function tick() {
  if (!attempt || attempt.submitted) return;
  const left = E.remaining(attempt, Date.now());
  attempt.remainingAtSave = left;
  attempt.items[attempt.current].secondsSpent++;
  updateTimer(left);
  if (left <= 0) { finish(true); return; }
  for (const w of E.dueWarnings(attempt, left, saidWarnings)) {
    saidWarnings.add(w);
    announce(`${E.formatDuration(left, { spoken: true })} left.`, { interrupt: false });
  }
  if (left % 3 === 0) saveAttempt();
}
function updateTimer(left) {
  const t = $("timer");
  t.textContent = E.formatDuration(left);
  t.setAttribute("aria-label", "Time left " + E.formatDuration(left, { spoken: true }));
  t.classList.toggle("low", left <= 300);
}

function announce(text, { speak = true, interrupt = true } = {}) {
  const a = $("announce");
  a.textContent = "";
  setTimeout(() => { a.textContent = text; }, 30); // a fresh node makes screen readers re-announce
  if (speak) voice.say(text, { interrupt });
}

function buildPalette() {
  const ol = $("palette");
  ol.textContent = "";
  paper.questions.forEach((q, i) => {
    const li = document.createElement("li");
    const b = document.createElement("button");
    b.type = "button";
    b.addEventListener("click", () => { gotoBuffer = null; leaveTo(i); });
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

// Moving away from a question drops an unsaved choice, as in NTA/TCS exams. Say so.
function leaveTo(i) {
  const dropped = hasPending();
  pending = undefined;
  show(i);
  if (dropped) announce(`Your choice on the previous question was not saved.`, { interrupt: false });
}
function hasPending() {
  if (pending === undefined) return false;
  const saved = attempt.items[attempt.current].answer;
  return String(pending ?? "") !== String(saved ?? "");
}

function show(i, { focus = true, speakIntro = false } = {}) {
  E.goTo(attempt, i);
  pending = undefined;
  const q = paper.questions[i];
  const it = attempt.items[i];
  const last = i === paper.questions.length - 1;
  $("q-heading").textContent = `Question ${i + 1} of ${paper.questions.length}`;
  $("q-heading").lang = "en-IN";
  const negMarks = round(paper.negative * q.marks);
  const neg = q.type === "MCQ" && paper.negative ? ` A wrong answer loses ${negMarks} ${negMarks === 1 ? "mark" : "marks"}.` : "";
  $("q-meta").textContent = `${q.marks} ${q.marks === 1 ? "mark" : "marks"}. ${TYPE_NAME[q.type]}.${neg}${it.marked ? " Marked for review." : ""}`;
  $("q-meta").lang = "en-IN";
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
  $("save-next").textContent = last ? "Save" : "Save and next";
  $("mark-next").textContent = (it.marked ? "Unmark review" : "Mark for review") + (last ? "" : " and next");
  refreshPalette();
  saveAttempt();
  const input = $("ans-input");
  speakFocus = false;
  if (focus) {
    // In listen mode, put the cursor straight into a number or text box so typing works by ear.
    if (voice.enabled && input) input.focus(); else $("q-heading").focus();
  }
  setTimeout(() => { speakFocus = true; }, 0);
  if (voice.enabled) {
    const intro = speakIntro ? `${paper === fullPaper ? "Exam started" : "Practice round started"}. ${paper.questions.length} questions. ${E.formatDuration(E.remaining(attempt, Date.now()), { spoken: true })} on the clock. Press H for help at any time. ` : "";
    voice.say(intro + questionSpeech(q, i));
  }
}
function round(n) { return Math.round(n * 100) / 100; }

function questionSpeech(q, i) {
  const it = attempt.items[i];
  let s = `Question ${i + 1} of ${paper.questions.length}. ${$("q-meta").textContent} ${plainOf(q.text)} `;
  for (const d of q.diagrams) s += `Diagram description: ${plainOf(d)} `;
  if (q.type === "MCQ") s += optionsSpeech(q) + " ";
  if (E.hasAnswer(it)) s += `Your saved answer: ${answerSpeech(q, it.answer)}.`;
  else s += q.type === "MCQ" ? `Press 1 to ${q.options.length} to choose, then Enter to save.` : "Type your answer, then press Enter to save. Press Escape to leave the box and use the command keys.";
  return s;
}
function optionsSpeech(q) { return "Options. " + q.options.map((o, k) => `${k + 1}, ${o.key}: ${plainOf(o.text)}.`).join(" "); }
function answerSpeech(q, v) {
  if (q.type === "MCQ") { const o = q.options.find(o => o.key === v); return o ? `option ${o.key}, ${plainOf(o.text)}` : String(v); }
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
      // The accessible name is always words, so maths in options is never silent or read as code.
      input.setAttribute("aria-label", `${o.key}) ${plainOf(o.text)}`);
      const key = document.createElement("span"); key.className = "key"; key.textContent = o.key + ")";
      const txt = document.createElement("span"); renderInto(txt, o.text, settings.maths);
      label.append(input, key, txt);
      input.addEventListener("change", () => { choose(o.key, { speak: false }); });
      input.addEventListener("focus", () => {
        if (voice.enabled && speakFocus) voice.say(`Option ${o.key}: ${plainOf(o.text)}. ${input.checked ? (hasPending() ? "Chosen, not saved yet." : "Saved.") : "Not chosen."}`);
      });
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
    if (q.type === "NUM") { input.type = "text"; input.inputMode = "decimal"; }
    input.value = it.answer ?? "";
    const hint = document.createElement("span"); hint.className = "hint"; hint.id = "ans-hint";
    hint.textContent = q.type === "NUM" ? "Digits only, with a decimal point if needed. Press Enter to save." : "Press Save when you are done.";
    input.setAttribute("aria-describedby", "ans-hint");
    input.addEventListener("input", () => { pending = input.value.trim(); });
    input.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter" && q.type === "NUM") { ev.preventDefault(); saveNext(); }
      // A way out of the box for listen-mode users, whose single-key commands do not work while typing.
      if (ev.key === "Escape") {
        ev.preventDefault(); ev.stopPropagation();
        voice.stop();
        $("q-heading").focus();
        if (voice.enabled) voice.say("Out of the answer box. Commands work again. Press Tab to go back to the box.");
      }
    });
    field.append(label, input, hint); f.append(field);
  }
  f.onsubmit = (ev) => { ev.preventDefault(); saveNext(); };
}

// A choice is pending until saved.
function choose(key, { speak = true } = {}) {
  pending = key;
  const r = $("answer-form").querySelector(`input[value="${key}"]`);
  if (r) r.checked = true;
  const q = paper.questions[attempt.current];
  if (speak) voice.say(`${answerSpeech(q, key)}. Chosen. Press Enter to save and go on.`);
}

// Save the pending choice. Returns false if it was refused.
function commit() {
  const q = paper.questions[attempt.current];
  if (pending === undefined) return true;
  if (q.type === "NUM" && pending !== "" && !/^-?\d+(\.\d+)?$|^-?\.\d+$/.test(pending)) {
    announce(`“${pending}” is not a number. Use digits and a decimal point.`);
    return false;
  }
  E.answer(attempt, pending === "" ? null : pending);
  pending = undefined;
  refreshPalette(); saveAttempt();
  return true;
}

function saveNext({ mark = false } = {}) {
  const i = attempt.current;
  const q = paper.questions[i];
  if (!commit()) return;
  const it = attempt.items[i];
  if (mark && !it.marked) E.toggleMark(attempt);
  const said = E.hasAnswer(it) ? `Saved: ${answerSpeech(q, it.answer)}${mark ? ", and marked for review" : ""}.` : (mark ? "Marked for review, with no answer." : "No answer given.");
  if (i < paper.questions.length - 1) {
    voice.enabled = false; // speak once below, with the saved answer first
    show(i + 1);
    voice.enabled = settings.listen;
    announce(`Question ${i + 1}. ${said}`, { speak: false });
    if (voice.enabled) voice.say(`${said} ` + questionSpeech(paper.questions[i + 1], i + 1));
  } else {
    refreshPalette(); saveAttempt();
    announce(`${said} This is the last question. Press U or the Submit button when you are ready.`);
  }
}
function markNext() {
  // NTA: "Mark for review and next" marks the question; an unsaved choice is not saved.
  const dropped = hasPending();
  pending = undefined;
  const marked = E.toggleMark(attempt);
  const i = attempt.current;
  refreshPalette(); saveAttempt();
  const msg = (marked ? `Question ${i + 1} marked for review.` : `Question ${i + 1} unmarked.`) + (dropped ? " Your choice was not saved; use Save and mark for review to keep it." : "");
  if (i < paper.questions.length - 1) {
    voice.enabled = false; show(i + 1); voice.enabled = settings.listen;
    announce(msg, { speak: false });
    if (voice.enabled) voice.say(msg + " " + questionSpeech(paper.questions[i + 1], i + 1));
  } else { show(i, { focus: false }); announce(msg); }
}
function clearAns() {
  pending = undefined;
  E.clearAnswer(attempt);
  voice.enabled = false; show(attempt.current, { focus: false }); voice.enabled = settings.listen;
  announce("Response cleared.");
}

function summarySpeech() {
  const list = (pred) => attempt.items.map((it, i) => pred(it) ? i + 1 : null).filter(Boolean);
  const unanswered = list(it => !E.hasAnswer(it));
  const marked = list(it => it.marked);
  return `${$("counts").textContent} ${unanswered.length ? "Unanswered: questions " + unanswered.join(", ") + "." : "All questions answered."} ${marked.length ? "Marked for review: " + marked.join(", ") + "." : ""} Time left: ${E.formatDuration(E.remaining(attempt, Date.now()), { spoken: true })}.`;
}

function askSubmit() {
  const warn = hasPending() ? " Your choice on this question is not saved yet." : "";
  $("confirm-body").textContent = summarySpeech() + warn;
  $("confirm").showModal();
  voice.say("Submit the exam? " + summarySpeech() + warn + " Press Y to submit, or N to go back.");
  speakFocus = false; $("confirm-no").focus(); setTimeout(() => { speakFocus = true; }, 0);
}

function finish(timeUp = false) {
  if (!attempt || attempt.submitted) return;
  attempt.submitted = true;
  clearInterval(timerId);
  if (paper === fullPaper) store.remove(storeKey());
  if ($("confirm").open) $("confirm").close();
  setLights(false);
  showResults(timeUp);
}

let lastScore = null;
function showResults(timeUp) {
  const s = E.score(paper, attempt);
  lastScore = s;
  $("exam").hidden = true; $("results").hidden = false;
  $("res-score").textContent = `${s.total} out of ${s.max}`;
  $("res-summary").textContent = `${timeUp ? "Time ran out, so your saved answers were submitted. " : ""}${s.correct} correct, ${s.wrong} wrong, ${s.skipped} skipped${s.unmarked ? `, ${s.unmarked} written ${s.unmarked === 1 ? "answer" : "answers"} for your teacher to mark` : ""}.${paper.negative ? ` Negative marking: ${paper.negative} of the marks per wrong multiple-choice answer.` : ""}`;
  const list = $("res-list"); list.textContent = "";
  paper.questions.forEach((q, i) => {
    const r = s.perQuestion[i];
    const it = attempt.items[i];
    const sec = document.createElement("section"); sec.className = "card"; sec.style.marginBottom = ".8rem";
    const h = document.createElement("h3");
    h.textContent = `Question ${i + 1}: ${r.result}${r.points ? ` (${r.points > 0 ? "+" : ""}${r.points})` : ""}`;
    h.className = r.result === "correct" ? "ok" : r.result === "wrong" ? "no" : "muted";
    const qt = document.createElement("div"); renderInto(qt, q.text, settings.maths);
    const yours = document.createElement("p");
    yours.textContent = "Your answer: " + (E.hasAnswer(it) ? answerSpeech(q, it.answer) : "none");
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
  const toRetry = s.perQuestion.filter(r => r.result === "wrong" || r.result === "skipped").length;
  $("retry-wrong").hidden = toRetry === 0;
  $("retry-wrong").textContent = `Practise the ${toRetry} ${toRetry === 1 ? "question" : "questions"} I got wrong or skipped`;
  speakFocus = false; $("res-h").focus(); setTimeout(() => { speakFocus = true; }, 0);
  voice.say(`Your result: ${s.total} out of ${s.max}. ${$("res-summary").textContent} Each question, your answer, the correct answer and why, follow on the page.`);
}

function retryWrong() {
  const idx = lastScore.perQuestion.map((r, i) => (r.result === "wrong" || r.result === "skipped") ? i : -1).filter(i => i >= 0);
  if (!idx.length) return;
  const qs = idx.map((i, k) => ({ ...paper.questions[i], number: k + 1 }));
  const minutes = Math.max(1, Math.ceil(fullPaper.minutes * qs.length / fullPaper.questions.length));
  begin(null, { ...fullPaper, questions: qs, minutes });
}

// ---------- buttons ----------
$("save-next").addEventListener("click", () => saveNext());
$("save-mark").addEventListener("click", () => saveNext({ mark: true }));
$("mark-next").addEventListener("click", markNext);
$("clear").addEventListener("click", clearAns);
$("prev").addEventListener("click", () => { if (attempt.current > 0) leaveTo(attempt.current - 1); });
$("submit-btn").addEventListener("click", askSubmit);
$("confirm-no").addEventListener("click", () => { $("confirm").close(); voice.say("Back to the questions."); $("q-heading").focus(); });
$("confirm-yes").addEventListener("click", () => finish(false));
$("time-btn").addEventListener("click", () => announce(`${E.formatDuration(E.remaining(attempt, Date.now()), { spoken: true })} left.`));
$("again").addEventListener("click", () => { $("results").hidden = true; begin(null); });
$("retry-wrong").addEventListener("click", retryWrong);
$("lightsout-exit").addEventListener("click", () => { setLights(false); announce("Screen is back on."); });
$("confirm").addEventListener("keydown", (ev) => {
  const k = ev.key.toLowerCase();
  if (k === "y") { ev.preventDefault(); finish(false); }
  else if (k === "n") { ev.preventDefault(); $("confirm-no").click(); }
});

// In listen mode, say what a control is when it gets focus (radios speak for themselves above).
document.addEventListener("focusin", (ev) => {
  if (!voice.enabled || !speakFocus || !attempt || attempt.submitted) return;
  const t = ev.target;
  if (t.matches?.("input[type=radio]")) return;
  if (t.matches?.("button, a")) voice.say((t.getAttribute("aria-label") || t.textContent).trim() + (t.disabled ? ", unavailable" : ", button"));
  else if (t.id === "ans-input") voice.say("Answer box. " + ($("ans-input").value ? "Contains " + $("ans-input").value : "Empty") + ". Escape leaves the box.");
});
// Echo typed characters in listen mode, so a number can be entered by ear.
document.addEventListener("input", (ev) => {
  if (voice.enabled && ev.target.id === "ans-input" && ev.data) voice.say(ev.data === "." ? "point" : ev.data === "-" ? "minus" : ev.data);
});

// ---------- listen-mode keys ----------
document.addEventListener("keydown", (ev) => {
  if (!attempt || attempt.submitted || $("exam").hidden) return;
  if (ev.key === "Escape" && !$("confirm").open) { voice.stop(); return; }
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
      if (n >= 1 && n <= paper.questions.length) leaveTo(n - 1); else voice.say("There is no question " + n);
      return;
    }
    gotoBuffer = null;
  }
  const handled = () => ev.preventDefault();
  if (q.type === "MCQ" && k !== "g" && tag !== "button" && tag !== "a") {
    // Letters A to G choose options; H is kept for help (use 8 for an eighth option).
    const idx = /^[1-8]$/.test(k) ? Number(k) - 1 : k === "h" ? -1 : q.options.findIndex(o => o.key.toLowerCase() === k);
    if (idx >= 0 && idx < q.options.length) { handled(); choose(q.options[idx].key); return; }
  }
  switch (k) {
    case "r": handled(); attempt.items[attempt.current].repeats++; voice.say(questionSpeech(q, attempt.current)); break;
    case "o": handled(); if (q.type === "MCQ") voice.say(optionsSpeech(q)); else voice.say("This question has no options. Type your answer."); break;
    case "n": handled(); if (attempt.current < paper.questions.length - 1) leaveTo(attempt.current + 1); else voice.say("This is the last question. Press U to submit."); break;
    case "p": handled(); if (attempt.current > 0) leaveTo(attempt.current - 1); else voice.say("This is the first question."); break;
    case "m": handled(); markNext(); break;
    case "x": handled(); clearAns(); break;
    case "t": handled(); voice.say(`${E.formatDuration(E.remaining(attempt, Date.now()), { spoken: true })} left.`); break;
    case "s": handled(); voice.say(summarySpeech()); break;
    case "u": handled(); askSubmit(); break;
    case "g": handled(); gotoBuffer = ""; voice.say("Go to question number. Type the number, then press Enter."); break;
    case "l": handled(); setLights(!settings.lights); voice.say(settings.lights ? "Lights out." : "Screen is back on."); break;
    case "h": handled(); voice.say("Keys: R repeat the question. O options. 1 to 4 choose, then Enter to save and go on. N next. P previous. G and a number to jump. M mark for review. X clear. T time left. S summary. U submit. L lights. Escape stops speech."); break;
    case "enter":
      if (tag !== "button" && tag !== "a") { handled(); saveNext(); }
      break;
  }
});

addEventListener("pagehide", saveAttempt);
document.addEventListener("visibilitychange", () => { if (document.hidden) saveAttempt(); });

if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
init();
