// Runs the pre-registered evaluations E1 and E2 and writes eval/RESULTS.md.
// Usage: npm run eval   (needs Chrome for the axe-core baseline; set CHROME_PATH if not /usr/bin/google-chrome)
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { checkBlocks, toBlocksFromText } from "../site/js/checker.js";
import { speakMath } from "../site/js/mathspeech.js";

const here = (p) => fileURLToPath(new URL(p, import.meta.url));

function wilson(k, n, z = 1.96) {
  if (!n) return [0, 0];
  const p = k / n, d = 1 + z * z / n;
  const c = (p + z * z / (2 * n)) / d, h = (z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n))) / d;
  return [Math.max(0, c - h), Math.min(1, c + h)];
}
const pct = (x) => (100 * x).toFixed(0) + "%";
const ci = (k, n) => { const [a, b] = wilson(k, n); return `${pct(k / n)} (${k}/${n}; 95% CI ${pct(a)}–${pct(b)})`; };

// ---------- E1 ----------
function loadFragments(txt) {
  return txt.split(/^=== /m).filter(Boolean).map((chunk) => {
    const [head, ...rest] = chunk.split("\n");
    const m = head.match(/^(problem|clean)(?::\s*(\S+))?/);
    return { kind: m[1], rule: m[2] || null, text: rest.join("\n").trim() };
  });
}
function esc(s) { return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
function fragmentHtml(text) {
  const blocks = toBlocksFromText(text);
  const body = blocks.map((b) => {
    if (b.table) {
      const rows = b.table.rows.map((r, k) => "<tr>" + r.map((c) => (k === 0 && b.table.headerRow ? `<th scope="col">${esc(c)}</th>` : `<td>${esc(c)}</td>`)).join("") + "</tr>").join("");
      return `<table>${rows}</table>`;
    }
    const line = (b.raw ?? b.text).replace(/!\[([^\]]*)\]\(([^)]*)\)/g, "\u0000$1\u0001");
    return "<p>" + esc(line).replace(/\u0000([^\u0001]*)\u0001/g, (_, alt) => alt ? `<img src="x.png" alt="${alt}">` : `<img src="x.png">`) + "</p>";
  }).join("\n");
  return `<!doctype html><html lang="en"><head><title>Fragment</title></head><body><main><h1>Question</h1>${body}</main></body></html>`;
}

async function runE1() {
  const frags = loadFragments(await readFile(here("./checker-testset.txt"), "utf8"));
  let axeResults = null, axeNote = "";
  try {
    const { chromium } = await import("playwright-core");
    const axeSource = await readFile(fileURLToPath(import.meta.resolve("axe-core/axe.min.js")), "utf8");
    const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome", args: ["--no-sandbox"] });
    const page = await browser.newPage();
    axeResults = [];
    for (const f of frags) {
      await page.setContent(fragmentHtml(f.text));
      await page.addScriptTag({ content: axeSource });
      const r = await page.evaluate(async () => (await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } })).violations.map((v) => v.id));
      axeResults.push(r);
    }
    await browser.close();
  } catch (e) { axeNote = "Baseline not run: " + e.message; }

  const rows = frags.map((f, i) => {
    const findings = checkBlocks(toBlocksFromText(f.text)).filter((x) => x.severity !== "info");
    return { ...f, ours: findings.length > 0, oursRules: [...new Set(findings.map((x) => x.rule))], axe: axeResults ? axeResults[i].length > 0 : null, axeRules: axeResults ? axeResults[i] : [] };
  });
  const prob = rows.filter((r) => r.kind === "problem"), clean = rows.filter((r) => r.kind === "clean");
  const k = (arr, key) => arr.filter((r) => r[key]).length;
  return { rows, prob, clean, axeNote,
    oursRecall: k(prob, "ours"), oursFP: k(clean, "ours"),
    axeRecall: axeResults ? k(prob, "axe") : null, axeFP: axeResults ? k(clean, "axe") : null };
}

// ---------- E2 ----------
const norm = (s) => s.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
// Plain-text baseline: what is left when maths formatting is lost (typed or OCR'd paper), read with the same number words.
function plainText(latex) {
  let s = latex;
  for (let i = 0; i < 4; i++) {
    s = s.replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g, "$1/$2").replace(/\\sqrt\[([^\]]*)\]\{([^{}]*)\}/g, "$1√$2").replace(/\\sqrt\{([^{}]*)\}/g, "√$1");
  }
  s = s.replace(/\^\\circ/g, "0").replace(/\^\{([^{}]*)\}/g, "$1").replace(/\^/g, "").replace(/_\{([^{}]*)\}/g, "$1").replace(/_/g, "")
    .replace(/\\times/g, "×").replace(/\\sin/g, "sin").replace(/\\pi/g, "π").replace(/[{}]/g, "").replace(/\\/g, "");
  return s.replace(/\//g, " slash ").replace(/√/g, " root ").replace(/×/g, " times ").replace(/π/g, " pi ").replace(/\+/g, " plus ").replace(/-/g, " minus ").replace(/[()]/g, " ").replace(/\|/g, " bar ");
}
async function runE2() {
  const lines = (await readFile(here("./maths-pairs.txt"), "utf8")).split("\n").filter((l) => l.trim() && !l.startsWith("#"));
  const pairs = lines.map((l) => l.split("|||").map((x) => x.trim()));
  const rows = pairs.map(([a, b]) => {
    const oa = speakMath(a), ob = speakMath(b), pa = plainText(a), pb = plainText(b);
    return { a, b, oa, ob, pa, pb, ours: norm(oa) !== norm(ob), base: norm(pa) !== norm(pb) };
  });
  // Post-hoc (added after the first run, NOT pre-registered): a stricter count that
  // ignores closing phrases ("end root", "end power"...) and word order ties, so a
  // pair only counts if the readings differ in their main words.
  const strip = (t) => norm(t).replace(/,? end (?:root|power|fraction|absolute value|subscript|set)/g, "").replace(/\s+/g, " ").trim();
  for (const r of rows) r.strict = strip(r.oa) !== strip(r.ob);
  return { rows, ours: rows.filter((r) => r.ours).length, base: rows.filter((r) => r.base).length, strict: rows.filter((r) => r.strict).length };
}

const e1 = await runE1();
const e2 = await runE2();
const n1 = e1.prob.length, n0 = e1.clean.length, n2 = e2.rows.length;
const md = [];
md.push("# Evaluation results", "", `Generated by \`npm run eval\` on ${new Date().toISOString().slice(0, 10)}. Plan: [PREREGISTRATION.md](PREREGISTRATION.md). Test sets are synthetic and written by the team (see limitations).`, "", "> **Read this first.** The pre-registered result is run 1, kept unchanged in [RESULTS-run1.md](RESULTS-run1.md): checker 23/24, speech 30/30. After run 1, three AI review passes (accessibility expert, engineer and judge personas, run with Claude) led us to change the checker and speech rules, and one change fixes the case run 1 missed. So the numbers below show the current code, but they are no longer a held-out test: the test set has been seen.", "");
md.push("## E1. Paper checker vs axe-core", "");
md.push("| | Problems found (recall) | Clean fragments wrongly flagged |", "|---|---|---|");
md.push(`| SunoPaper checker | ${ci(e1.oursRecall, n1)} | ${ci(e1.oursFP, n0)} |`);
md.push(e1.axeRecall === null ? `| axe-core baseline | not run | not run |` : `| axe-core (WCAG 2.1 A/AA) | ${ci(e1.axeRecall, n1)} | ${ci(e1.axeFP, n0)} |`);
if (e1.axeNote) md.push("", e1.axeNote);
const passE1 = e1.axeRecall !== null && e1.oursRecall / n1 >= 0.8 && e1.oursFP / n0 <= 0.15 && (e1.oursRecall - e1.axeRecall) / n1 >= 0.4;
md.push("", `Pre-registered pass bar (ours recall >= 80%, false positives <= 15%, ours at least 40 points above baseline): **${passE1 ? "PASS" : "FAIL"}**`, "");
md.push("Missed by SunoPaper:", ...e1.prob.filter((r) => !r.ours).map((r) => `- ${r.rule}: \`${r.text.split("\n").find((l) => l && !/^Q /.test(l))}\``), e1.prob.every((r) => r.ours) ? "- none" : "");
md.push("Clean fragments SunoPaper flagged:", ...e1.clean.filter((r) => r.ours).map((r) => `- ${r.oursRules.join(", ")}: \`${r.text.split("\n").find((l) => l && !/^Q /.test(l))}\``), e1.clean.some((r) => r.ours) ? "" : "- none", "");
md.push("## E2. Maths read aloud: different expressions sound different", "");
md.push("| | Pairs told apart |", "|---|---|");
md.push(`| SunoPaper speech | ${ci(e2.ours, n2)} |`, `| Plain-text reading baseline | ${ci(e2.base, n2)} |`);
const passE2 = e2.ours / n2 >= 0.95 && (e2.ours - e2.base) / n2 >= 0.3;
md.push("", `Pre-registered pass bar (ours >= 95%, at least 30 points above baseline): **${passE2 ? "PASS" : "FAIL"}**`, "");
md.push("**Stricter check, added after the first run (not pre-registered).** An auditor pointed out that some pairs differ only by a closing phrase such as \"end root\". If those phrases are ignored, SunoPaper still tells apart " + ci(e2.strict, n2) + " of pairs. The pairs that need the closing phrase:", "", ...e2.rows.filter((r) => r.ours && !r.strict).map((r) => `- \`${r.a}\` vs \`${r.b}\``), e2.rows.every((r) => r.strict) ? "- none" : "", "");
md.push("<details><summary>All 30 pairs</summary>", "", "| A | B | SunoPaper A | SunoPaper B | Plain A | Plain B |", "|---|---|---|---|---|---|");
for (const r of e2.rows) md.push(`| \`${r.a}\` | \`${r.b}\` | ${r.oa} | ${r.ob} | ${r.pa.replace(/\s+/g, " ").trim()} | ${r.pb.replace(/\s+/g, " ").trim()} |`.replace(/\|(?=[^|]*$)/, "|"));
md.push("", "</details>", "");
md.push("## Limitations", "", "- Both test sets were written by the team, not sampled from real papers, so they can share our blind spots.", "- E1 measures whether a problem is flagged at all, not whether the suggested fix is right.", "- In some E2 pairs the only difference is a closing phrase (end root, end power), following the ClearSpeak style. A listener has to catch that phrase.", "- E2 shows that our wording keeps expressions apart. It does not show that listeners understand it, or how NVDA, JAWS or VoiceOver read the MathML version. That needs blind users.", "");
await writeFile(here("./RESULTS.md"), md.join("\n"));
console.log(md.slice(0, 16).join("\n"));
if (!passE1 || !passE2) process.exitCode = 1;
console.log(`E2 ours ${e2.ours}/${n2}, baseline ${e2.base}/${n2}, strict post-hoc ${e2.strict}/${n2}`);
