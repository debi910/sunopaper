import { test } from "node:test";
import assert from "node:assert/strict";
import { speakMath, speakText } from "../../site/js/mathspeech.js";
import { normalizeForSpeech } from "../../site/js/speech.js";

const cases = [
  ["x^2", "x squared"], ["10^5", "10 to the power 5"], ["\\frac{3}{4}", "3 quarters"], ["\\frac12", "1 half"],
  ["\\frac{x+1}{2}", "the fraction with numerator x plus 1 and denominator 2, end fraction"],
  ["\\sqrt{16}", "the square root of 16"], ["\\sqrt[3]{27}", "the cube root of 27"], ["-5+3", "negative 5 plus 3"],
  ["45^\\circ", "45 degrees"], ["0.75", "0 point 7 5"], ["x \\le 3", "x is less than or equal to 3"], ["a_n", "a sub n"],
];
for (const [latex, want] of cases) test(`speaks ${latex}`, () => assert.equal(speakMath(latex), want));

test("text with inline maths, rupees and units", () => {
  assert.equal(speakText("Find $x^2$ now"), "Find x squared now");
  assert.equal(normalizeForSpeech("Costs ₹1,200 for 3 km"), "Costs 1200 rupees for 3 kilometres");
});
