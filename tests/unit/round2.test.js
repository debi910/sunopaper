// Regressions for problems found in the second round of review.
import { test } from "node:test";
import assert from "node:assert/strict";
import { parsePaper } from "../../site/js/paper.js";
import { isCorrect } from "../../site/js/engine.js";
import { autoFix } from "../../site/js/checker.js";
import { normalizeForSpeech } from "../../site/js/speech.js";
import { speakMath } from "../../site/js/mathspeech.js";
import { plainOf } from "../../site/js/render.js";

test("parser: bad answers are errors, never silently null", () => {
  assert.equal(parsePaper("Q [NUM]\nx\nAnswer: .5").questions[0].answer, 0.5);
  assert.equal(parsePaper("Q [NUM]\nx\nAnswer: +5").questions[0].answer, 5);
  assert.ok(parsePaper("Q [NUM]\nx\nAnswer: 1/2").errors.length);
  assert.equal(isCorrect({ type: "NUM", answer: null, tolerance: 0 }, "0"), false);
  const p = parsePaper("Q [NUM]\nWhat is 6 x 7?\nAnswer: 42\nExplanation: Multiply.\nSo the answer is 42.");
  assert.equal(p.questions[0].text, "What is 6 x 7?");
  assert.ok(p.errors.length);
  assert.ok(parsePaper("Minutes: 0x10\nQ [NUM]\nx\nAnswer: 1").errors.length);
});

test("parser: an option written with initials stays an option", () => {
  const p = parsePaper("Q [MCQ]\nWho chaired it?\nA. B. R. Ambedkar *\nB. Nehru\nC. Patel");
  assert.deepEqual(p.errors, []);
  assert.equal(p.questions[0].options.length, 3);
});

test("auto-fix leaves legal citations and coding puzzles alone, and wraps whole equations", () => {
  for (const t of ["Section 302/34 IPC applies.", "FIR No. 123/2024 was filed.", "If CAT is coded as DBU, how is ALL coded?", "Draw a NOT gate."]) assert.equal(autoFix(t), t);
  assert.equal(autoFix("a² − b² = (a − b)(a + b)"), "$a^2 - b^2 = (a - b)(a + b)$");
  assert.equal(autoFix("SO₄²⁻ ions"), "$SO_4^{2-}$ ions");
  assert.equal(autoFix("Pick: (a) x² (b) y² (c) z² *"), "Pick:\nA) $x^2$\nB) $y^2$\nC) $z^2$ *");
});

test("speech: money, Indian numbers, units, coordinates", () => {
  assert.equal(normalizeForSpeech("₹3 crore was raised"), "3 crore rupees was raised");
  assert.equal(normalizeForSpeech("₹1,20,000 profit"), "1 lakh 20000 rupees profit");
  assert.equal(normalizeForSpeech("A shirt costs $5 and a cap costs $3."), "A shirt costs 5 dollars and a cap costs 3 dollars.");
  assert.equal(normalizeForSpeech("Points (10,20) and (30,40)."), "Points (10 comma 20) and (30 comma 40).");
  assert.equal(normalizeForSpeech("Speed 60 km/h"), "Speed 60 kilometres per hour");
});

test("maths speech: commands that used to leak", () => {
  assert.equal(speakMath("{}^{n}C_{r}"), "n C r");
  assert.equal(speakMath("\\tan^{-1}x"), "inverse tangent x");
  assert.equal(speakMath("\\triangle ABC \\sim \\triangle PQR"), "triangle A B C is similar to triangle P Q R");
  assert.equal(speakMath("\\sqrt{2}^2"), "the square root of 2, end root, squared");
  assert.match(speakMath("\\{x : x>0\\}"), /such that/);
});

test("tables are read row by row with their column names", () => {
  assert.equal(plainOf("| Year | Sales |\n| --- | --- |\n| 2021 | 45 |"), "Table with 1 row. Columns: Year, Sales. Row 1: Year 2021, Sales 45. End of table.");
});
