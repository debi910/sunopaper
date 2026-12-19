import { chromium } from "playwright-core";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { start } from "../serve.js";

export async function setup() {
  const server = await start(0);
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome", args: ["--no-sandbox"] });
  return { server, base, browser, async close() { await browser.close(); server.close(); } };
}

// Replace speechSynthesis with a recorder, so tests can read what listen mode says.
export const SPEECH_STUB = `
  // __spoken holds one entry per voice.say() call: cancel() starts a new entry, speak() appends to it.
  window.__spoken = [];
  let fresh = true;
  const fake = {
    speak(u) { if (fresh || !window.__spoken.length) { window.__spoken.push(u.text); fresh = false; } else window.__spoken[window.__spoken.length - 1] += " " + u.text; },
    cancel() { fresh = true; }, getVoices() { return [{ lang: "en-IN", localService: true, name: "Test" }]; },
    addEventListener() {},
  };
  Object.defineProperty(window, "speechSynthesis", { value: fake, configurable: true });
  window.SpeechSynthesisUtterance = function (t) { this.text = t; };
`;

let axeSource;
export async function axeViolations(page) {
  axeSource ??= await readFile(fileURLToPath(import.meta.resolve("axe-core/axe.min.js")), "utf8");
  await page.addScriptTag({ content: axeSource });
  return page.evaluate(async () => {
    const r = await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"] } });
    return r.violations.map((v) => `${v.id}: ${v.nodes.length} (${v.nodes[0].target.join(" ")})`);
  });
}
