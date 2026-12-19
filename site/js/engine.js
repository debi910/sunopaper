// Exam engine: pure functions, no DOM. "AI explains, code computes":
// every score, time and status in the UI comes from here.

export const STATUS = Object.freeze({
  NOT_VISITED: "not visited",
  NOT_ANSWERED: "not answered",
  ANSWERED: "answered",
  MARKED: "marked for review",
  ANSWERED_MARKED: "answered and marked for review",
});

// Compensatory time: 20 minutes per hour, as in the Ministry of Social Justice
// guidelines (10 Aug 2022) and the AIBE-XX notice (17 Nov 2025).
export function totalSeconds(minutes, extraMinutesPerHour = 0) {
  const base = Math.round(minutes * 60);
  return base + Math.round(base * (extraMinutesPerHour / 60));
}

export function newAttempt(paper, { extraMinutesPerHour = 0, now = 0 } = {}) {
  return {
    current: 0,
    startedAt: now,
    durationSec: totalSeconds(paper.minutes, extraMinutesPerHour),
    extraMinutesPerHour,
    submitted: false,
    items: paper.questions.map((_, i) => ({
      visited: i === 0, answer: null, marked: false, secondsSpent: 0, repeats: 0,
    })),
  };
}

export function hasAnswer(item) {
  return item.answer !== null && item.answer !== undefined && String(item.answer).trim() !== "";
}

export function statusOf(item) {
  if (!item.visited) return STATUS.NOT_VISITED;
  const a = hasAnswer(item);
  if (item.marked) return a ? STATUS.ANSWERED_MARKED : STATUS.MARKED;
  return a ? STATUS.ANSWERED : STATUS.NOT_ANSWERED;
}

export function counts(attempt) {
  const c = {};
  for (const s of Object.values(STATUS)) c[s] = 0;
  for (const it of attempt.items) c[statusOf(it)]++;
  return c;
}

export function goTo(attempt, index) {
  if (index < 0 || index >= attempt.items.length) return attempt;
  attempt.current = index;
  attempt.items[index].visited = true;
  return attempt;
}

export function answer(attempt, value) {
  const it = attempt.items[attempt.current];
  it.answer = value === "" ? null : value;
  return attempt;
}

export function clearAnswer(attempt) {
  attempt.items[attempt.current].answer = null;
  return attempt;
}

export function toggleMark(attempt) {
  const it = attempt.items[attempt.current];
  it.marked = !it.marked;
  return it.marked;
}

export function remaining(attempt, now) {
  return Math.max(0, attempt.durationSec - Math.floor((now - attempt.startedAt) / 1000));
}

export function isCorrect(q, value) {
  if (value === null || value === undefined || String(value).trim() === "") return null;
  if (q.type === "MCQ") return q.options.some(o => o.correct && o.key === value);
  if (q.type === "NUM") {
    const n = Number(String(value).trim());
    if (!Number.isFinite(n) || typeof q.answer !== "number" || !Number.isFinite(q.answer)) return false;
    return Math.abs(n - q.answer) <= q.tolerance + 1e-9;
  }
  return null; // TEXT answers are not machine-marked
}

// Negative marking applies to MCQ only, as in most Indian CBTs.
export function score(paper, attempt) {
  let total = 0, correct = 0, wrong = 0, skipped = 0, unmarked = 0;
  const perQuestion = paper.questions.map((q, i) => {
    const v = attempt.items[i].answer;
    const ok = isCorrect(q, v);
    let pts = 0;
    if (q.type === "TEXT") { unmarked++; }
    else if (ok === null) { skipped++; }
    else if (ok) { correct++; pts = q.marks; }
    else { wrong++; pts = q.type === "MCQ" ? -paper.negative * q.marks : 0; }
    total += pts;
    return { number: q.number, result: q.type === "TEXT" ? "not auto-marked" : ok === null ? "skipped" : ok ? "correct" : "wrong", points: round2(pts) };
  });
  const max = paper.questions.filter(q => q.type !== "TEXT").reduce((s, q) => s + q.marks, 0);
  return { total: round2(total), max: round2(max), correct, wrong, skipped, unmarked, perQuestion };
}

function round2(n) { return Math.round(n * 100) / 100; }

export function formatDuration(sec, { spoken = false } = {}) {
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  if (!spoken) return (h ? h + ":" + String(m).padStart(2, "0") : String(m)) + ":" + String(s).padStart(2, "0");
  const parts = [];
  if (h) parts.push(h + (h === 1 ? " hour" : " hours"));
  if (m) parts.push(m + (m === 1 ? " minute" : " minutes"));
  if (s && !h) parts.push(s + (s === 1 ? " second" : " seconds"));
  return parts.length ? parts.join(" ") : "0 seconds";
}

// Time warnings announced once each (not every second): half time, 10, 5 and 1 minute left.
export function dueWarnings(attempt, remainingSec, alreadySaid) {
  const marks = [...new Set([Math.floor(attempt.durationSec / 2), 600, 300, 60])].filter(t => t < attempt.durationSec);
  return marks.filter(t => remainingSec <= t && !alreadySaid.has(t));
}
