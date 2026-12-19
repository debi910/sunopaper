import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { setup, SPEECH_STUB, axeViolations } from "./helpers.js";
import { parsePaper } from "../../site/js/paper.js";
import * as E from "../../site/js/engine.js";

let env;
before(async () => { env = await setup(); });
after(async () => { await env.close(); });

const apt = parsePaper(readFileSync(new URL("../../site/papers/aptitude-1.txt", import.meta.url), "utf8"));

test("keyboard only: take the whole exam and the score on screen matches the engine", async () => {
  const page = await env.browser.newPage();
  await page.goto(env.base + "/exam.html?paper=aptitude-1");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.locator("#start-btn").focus();
  await page.keyboard.press("Enter");
  assert.equal(await page.evaluate(() => document.activeElement.id), "q-heading");
  assert.equal(await page.locator("#q-heading").textContent(), "Question 1 of 8");

  // Answers chosen to include right, wrong and skipped questions.
  const plan = { 0: "C", 1: "B", 2: "14", 3: "C", 5: "20", 6: "B" }; // Q5, Q8 skipped
  for (let i = 0; i < 8; i++) {
    const a = plan[i];
    if (a && /^[A-D]$/.test(a)) {
      await page.keyboard.press("Tab"); // into the radio group
      // move with arrow keys to the wanted option, which also selects it
      const idx = "ABCD".indexOf(a);
      await page.keyboard.press("Space");
      for (let k = 0; k < idx; k++) await page.keyboard.press("ArrowDown");
    } else if (a) {
      await page.keyboard.press("Tab");
      await page.keyboard.type(a);
    }
    if (i < 7) {
      await page.locator("#save-next").focus();
      await page.keyboard.press("Enter");
      assert.equal(await page.locator("#q-heading").textContent(), `Question ${i + 2} of 8`);
    }
  }
  await page.locator("#submit-btn").focus();
  await page.keyboard.press("Enter");
  assert.ok(await page.locator("#confirm").evaluate((d) => d.open));
  assert.deepEqual(await axeViolations(page), [], "dialog has no axe violations");
  await page.locator("#confirm-yes").focus();
  await page.keyboard.press("Enter");
  const shown = await page.locator("#res-score").textContent();

  const at = E.newAttempt(apt);
  for (const [i, v] of Object.entries(plan)) { E.goTo(at, Number(i)); E.answer(at, v); }
  const s = E.score(apt, at);
  assert.equal(shown, `${s.total} out of ${s.max}`);
  assert.equal(s.total, 2 - 0.5 + 2 + 2 + 0 + 2);
  assert.deepEqual(await axeViolations(page), [], "results page has no axe violations");
  await page.close();
});

test("listen mode with lights out: the page speaks, and keys answer and move", async () => {
  const page = await env.browser.newPage();
  await page.addInitScript(SPEECH_STUB);
  await page.goto(env.base + "/exam.html?paper=aptitude-1&lights=1&listen=1&autostart=1");
  assert.equal(await page.evaluate(() => document.activeElement.id), "start-btn", "one key press starts it (browsers need a user gesture for speech)");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => window.__spoken.length > 0);
  assert.ok(await page.evaluate(() => document.documentElement.classList.contains("lights-out")));
  const first = await page.evaluate(() => window.__spoken[0]);
  assert.match(first, /Exam started\. 8 questions\./);
  assert.match(first, /Question 1 of 8\..*marked price.*Options\. 1, A: 140 rupees/);

  await page.keyboard.press("3");
  assert.match(await page.evaluate(() => window.__spoken.at(-1)), /option C, 150 rupees\. Chosen\. Press Enter to save/, "choosing does not save, as in the real exam");
  await page.keyboard.press("Enter");
  const q2 = await page.evaluate(() => window.__spoken.at(-1));
  assert.match(q2, /^Saved: option C, 150 rupees\..*Question 2 of 8/);
  assert.match(q2, /3 quarters times 8 ninths/, "maths is spoken in words");
  await page.keyboard.press("m");
  await page.keyboard.press("s");
  assert.match(await page.evaluate(() => window.__spoken.at(-1)), /1 answered, 1 marked for review/);
  await page.keyboard.press("t");
  assert.match(await page.evaluate(() => window.__spoken.at(-1)), /minutes? .*left|seconds left/);
  await page.keyboard.press("g"); await page.keyboard.press("8"); await page.keyboard.press("Enter");
  assert.match(await page.evaluate(() => window.__spoken.at(-1)), /Question 8 of 8.*Diagram description: A right triangle/);
  await page.keyboard.press("l");
  assert.ok(!(await page.evaluate(() => document.documentElement.classList.contains("lights-out"))));
  // palette text equals engine state
  const label = await page.locator("#palette li:nth-child(2) button").getAttribute("aria-label");
  assert.equal(label, "Question 2, marked for review");
  await page.close();
});

test("an attempt survives a reload and can be resumed", async () => {
  const page = await env.browser.newPage();
  await page.goto(env.base + "/exam.html?paper=law-basics-1");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.click("#start-btn");
  await page.check("input[value='B']");
  await page.click("#save-next");
  await page.reload();
  assert.ok(await page.locator("#resume-btn").isVisible());
  await page.click("#resume-btn");
  assert.equal(await page.locator("#q-heading").textContent(), "Question 2 of 6");
  assert.equal(await page.locator("#palette li:nth-child(1) button").getAttribute("aria-label"), "Question 1, answered");
  await page.close();
});

test("teacher flow: check the messy paper, fix it, open it as an exam", async () => {
  const page = await env.browser.newPage();
  await page.goto(env.base + "/check.html");
  await page.click("#load-messy");
  await page.waitForSelector(".finding");
  const summary = await page.locator("#summary").textContent();
  assert.match(summary, /^3 blockers, 13 warnings/);
  assert.deepEqual(await axeViolations(page), [], "checker page has no axe violations");
  await page.click("#fix-btn");
  assert.match(await page.locator("#summary").textContent(), /^Changed \d+ lines?\. 3 blockers, 1 warning/);
  await page.click("#try-btn");
  await page.waitForURL(/paper=custom/);
  await page.click("#start-btn");
  assert.equal(await page.locator("#q-heading").textContent(), "Question 1 of 6");
  assert.equal(await page.locator("#answer-form input[type=radio]").count(), 4, "squeezed options were split into 4");
  await page.close();
});

test("no axe violations on the home page, start screen and a maths question; nothing overflows on a phone", async () => {
  const page = await env.browser.newPage({ viewport: { width: 360, height: 740 } });
  for (const url of ["/", "/exam.html?paper=aptitude-1"]) {
    await page.goto(env.base + url);
    await page.waitForLoadState("networkidle");
    assert.deepEqual(await axeViolations(page), [], url);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(overflow <= 1, `${url} overflows by ${overflow}px`);
  }
  await page.click("#start-btn");
  await page.click("#save-next");
  assert.deepEqual(await axeViolations(page), [], "maths question");
  await page.close();
});

test("teacher can fix every blocker by hand from the report, reaching zero blockers", async () => {
  const page = await env.browser.newPage();
  await page.goto(env.base + "/check.html");
  await page.click("#load-messy");
  await page.click("#fix-btn");
  const words = {
    "Describe this picture": "Triangle with angles 60 degrees and 75 degrees; angle x is the third angle.",
    "Type this maths": "2x - 7 = 7",
  };
  for (let guard = 0; guard < 6; guard++) {
    const blocker = page.locator(".finding[data-sev=blocker]").first();
    if (!(await blocker.count())) break;
    const btn = blocker.locator("button").first();
    const label = (await btn.textContent()).trim();
    await btn.click();
    const box = blocker.locator(".fixer textarea");
    assert.ok(await box.evaluate((el) => el === document.activeElement), "editor gets focus");
    if (words[label]) await box.fill(words[label]);
    else await box.fill("The value of x in the region described in the question is:");
    await blocker.locator(".fixer button").click();
  }
  assert.match(await page.locator("#summary").textContent(), /0 blockers/);
  assert.match(await page.locator("#src").inputValue(), /Diagram: Triangle with angles/);
  assert.deepEqual(await axeViolations(page), []);
  await page.close();
});

test("a Word file with equations raises a blocker instead of silently losing them", async () => {
  const page = await env.browser.newPage();
  await page.goto(env.base + "/check.html");
  await page.setInputFiles("#file", new URL("../fixtures/word-equations.docx", import.meta.url).pathname);
  await page.waitForSelector(".finding");
  const first = await page.locator(".finding").first().textContent();
  assert.match(first, /Equation made with Word's equation tool: 2 equations/);
  assert.match(await page.locator("#src").inputValue(), /Q \[NUM\] \[1\]/);
  await page.close();
});
