import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parsePaper, totalMarks } from "../../site/js/paper.js";
import * as E from "../../site/js/engine.js";

const apt = parsePaper(readFileSync(new URL("../../site/papers/aptitude-1.txt", import.meta.url), "utf8"));

test("sample papers parse with no errors", () => {
  for (const f of ["aptitude-1", "law-basics-1"]) {
    const p = parsePaper(readFileSync(new URL(`../../site/papers/${f}.txt`, import.meta.url), "utf8"));
    assert.deepEqual(p.errors, [], f);
    assert.ok(p.questions.length >= 6);
  }
  assert.equal(apt.questions.length, 8);
  assert.equal(totalMarks(apt), 16);
  assert.equal(apt.negative, 0.25);
});

test("parser reports broken questions instead of guessing", () => {
  const p = parsePaper("Q [MCQ] [1]\nPick one\nA) x\nB) y\n\nQ [NUM]\nHow many?");
  assert.match(p.errors.join(" "), /no option is marked correct/);
  assert.match(p.errors.join(" "), /needs an "Answer:" line/);
});

test("compensatory time is 20 minutes per hour", () => {
  assert.equal(E.totalSeconds(60, 20), 80 * 60);
  assert.equal(E.totalSeconds(15, 20), 20 * 60);
  assert.equal(E.totalSeconds(15, 0), 15 * 60);
});

test("status follows the CBT palette rules", () => {
  const a = E.newAttempt(apt, { now: 0 });
  assert.equal(E.statusOf(a.items[0]), E.STATUS.NOT_ANSWERED);
  assert.equal(E.statusOf(a.items[1]), E.STATUS.NOT_VISITED);
  E.answer(a, "C");
  assert.equal(E.statusOf(a.items[0]), E.STATUS.ANSWERED);
  E.toggleMark(a);
  assert.equal(E.statusOf(a.items[0]), E.STATUS.ANSWERED_MARKED);
  E.goTo(a, 1); E.toggleMark(a);
  assert.equal(E.statusOf(a.items[1]), E.STATUS.MARKED);
  assert.equal(E.counts(a)[E.STATUS.NOT_VISITED], 6);
});

test("scoring applies negative marking to MCQ only", () => {
  const a = E.newAttempt(apt, { now: 0 });
  E.answer(a, "C");                 // Q1 correct (+2)
  E.goTo(a, 1); E.answer(a, "B");   // Q2 wrong (-0.5)
  E.goTo(a, 2); E.answer(a, "15");  // Q3 NUM wrong (0)
  E.goTo(a, 5); E.answer(a, "17");  // Q6 NUM correct (+2)
  const s = E.score(apt, a);
  assert.equal(s.total, 3.5);
  assert.equal(s.correct, 2); assert.equal(s.wrong, 2); assert.equal(s.skipped, 4);
  assert.equal(s.max, 16);
});

test("numeric answers accept tolerance and reject non-numbers", () => {
  const q = { type: "NUM", answer: 3.14, tolerance: 0.01 };
  assert.equal(E.isCorrect(q, "3.15"), true);
  assert.equal(E.isCorrect(q, "3.2"), false);
  assert.equal(E.isCorrect(q, "pi"), false);
  assert.equal(E.isCorrect(q, ""), null);
});

test("time warnings fire once each, never every second", () => {
  const a = { durationSec: 1200 };
  const said = new Set();
  assert.deepEqual(E.dueWarnings(a, 700, said), []);
  const w = E.dueWarnings(a, 599, said);
  assert.deepEqual(w, [600]);
  w.forEach((x) => said.add(x));
  assert.deepEqual(E.dueWarnings(a, 598, said), []);
  assert.deepEqual(E.dueWarnings(a, 59, said).sort((x, y) => y - x), [300, 60]);
});

test("spoken durations", () => {
  assert.equal(E.formatDuration(3725, { spoken: true }), "1 hour 2 minutes");
  assert.equal(E.formatDuration(61, { spoken: true }), "1 minute 1 second");
  assert.equal(E.formatDuration(125), "2:05");
});
