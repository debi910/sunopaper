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
