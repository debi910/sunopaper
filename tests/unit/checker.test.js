import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { checkBlocks, toBlocksFromText, autoFix, RULES, SOURCES } from "../../site/js/checker.js";
import { parsePaper } from "../../site/js/paper.js";

const rulesOf = (t) => [...new Set(checkBlocks(toBlocksFromText(t)).map((f) => f.rule))];
const read = (f) => readFileSync(new URL(`../../site/papers/${f}.txt`, import.meta.url), "utf8");

test("every rule cites at least one known source", () => {
  for (const r of RULES) { assert.ok(r.sources.length); for (const s of r.sources) assert.ok(SOURCES[s], s); }
});

test("clean sample papers raise no blockers", () => {
  for (const f of ["aptitude-1", "law-basics-1"]) {
    assert.deepEqual(checkBlocks(toBlocksFromText(read(f))).filter((x) => x.severity === "blocker"), [], f);
  }
});

test("messy sample shows every main problem type", () => {
  const r = rulesOf(read("messy-paper"));
  for (const id of ["unicode-maths", "all-caps", "blank-line", "image-no-description", "sensory-instruction", "maths-as-picture", "table-no-header", "inline-options"]) assert.ok(r.includes(id), id);
});

test("auto-fix never writes picture descriptions, and makes the paper parse", () => {
  const fixed = autoFix(read("messy-paper"));
  assert.ok(!/Diagram:/.test(fixed));
  assert.deepEqual(parsePaper(fixed).errors, []);
  const left = rulesOf(fixed);
  for (const id of ["unicode-maths", "all-caps", "blank-line", "inline-options"]) assert.ok(!left.includes(id), id);
  assert.ok(left.includes("image-no-description"));
});

test("known acronyms are not flagged as shouting", () => {
  assert.deepEqual(rulesOf("Q [MCQ] [1]\nWhen was the RBI set up?\nA) 1935 *\nB) 1947"), []);
});

test("auto-fix leaves names, labels, existing maths and 24/7 alone (audit regressions)", () => {
  const same = ["B. R. Ambedkar chaired the drafting committee.", "A. P. J. Abdul Kalam was President.", "In triangle ABC, find AB.", "Already $x^2 + \\pi r^2$ here", "Shops open 24/7.", "Find x^(n+1)."];
  for (const t of same) assert.equal(autoFix(t), t);
  assert.equal(autoFix("Area of a circle is πr²."), "Area of a circle is $\\pi r^2$.");
  assert.equal(autoFix("A) 30°"), "A) $30^\\circ$");
  assert.equal(autoFix("Which is NOT true?"), "Which is not true?");
  assert.equal(autoFix("(a) Delhi (b) Mumbai (c) Chennai"), "A) Delhi\nB) Mumbai\nC) Chennai");
});

test("checker avoids the false alarms the audit found", () => {
  assert.deepEqual(rulesOf("Article 21 protects the right to privacy."), []);
  assert.deepEqual(rulesOf("In triangle ABC, find the length of AB."), []);
  assert.deepEqual(rulesOf("Banks now run 24/7."), []);
  assert.deepEqual(rulesOf("B. R. Ambedkar chaired the committee."), []);
  assert.ok(rulesOf("Use the graph on the right.").includes("sensory-instruction"));
  assert.ok(rulesOf("Refer to Fig. 3 and answer.").includes("figure-reference"));
  assert.ok(rulesOf("![image1](a.png)").includes("image-no-description"));
});
