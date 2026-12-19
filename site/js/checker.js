// Question-paper checker: finds the parts of a paper that break when it is
// read by a screen reader. Every rule is plain code (no AI), and every rule
// cites the evidence it is based on.
//
// Input: an array of blocks, each { text, images: [{alt}], table: null | {rows, headerRow} }.
// toBlocksFromText() builds blocks from pasted text (Markdown-style images ![alt](src)
// and pipe tables are understood); the browser builds blocks from a .docx via mammoth.

export const SOURCES = {
  iitk: { label: "Patel, Karkare & Raheja (IIT Kanpur), Universal Design 2021: survey of visually impaired candidates in Indian computer-based tests", url: "https://pdfs.semanticscholar.org/85f3/a6160d8114c361752208fe8e597d8a83b83e.pdf" },
  perkins: { label: "Perkins School for the Blind: accessibility of common math worksheet formats (JAWS tests)", url: "https://www.perkins.org/resource/accessibility-of-common-math-worksheet-formats/" },
  npr: { label: "NPR, 6 Apr 2026: blind students on inaccessible course documents", url: "https://www.npr.org/2026/04/06/nx-s1-5720191/digital-accessibility-college-education-disability" },
  accessindia: { label: "AccessIndia mailing list, Dec 2025: feedback on scribe and computer-based exam guidelines", url: "https://www.mail-archive.com/accessindia@accessindia.org.in/msg149181.html" },
  wcag111: { label: "WCAG 2.1, 1.1.1 Non-text Content", url: "https://www.w3.org/WAI/WCAG21/Understanding/non-text-content.html" },
  wcag131: { label: "WCAG 2.1, 1.3.1 Info and Relationships", url: "https://www.w3.org/WAI/WCAG21/Understanding/info-and-relationships.html" },
  wcag133: { label: "WCAG 2.1, 1.3.3 Sensory Characteristics", url: "https://www.w3.org/WAI/WCAG21/Understanding/sensory-characteristics.html" },
};

export const RULES = [
  { id: "image-no-description", severity: "blocker", title: "Picture with no description", fix: "Add a 'Diagram:' line that describes what the picture shows, in words a candidate can answer from.", sources: ["wcag111", "iitk"] },
  { id: "maths-as-picture", severity: "blocker", title: "Maths or text inside a picture", fix: "Type the expression as maths ($...$) instead of pasting a picture of it.", sources: ["perkins", "iitk"] },
  { id: "figure-reference", severity: "blocker", title: "Refers to a figure the candidate cannot see", fix: "Describe the figure in words with a 'Diagram:' line, or rewrite the question so it does not depend on it.", sources: ["wcag111", "iitk"] },
  { id: "sensory-instruction", severity: "blocker", title: "Instruction depends on colour or position", fix: "Name the thing directly (\"the second table\", \"option C\") instead of its colour, shape or place on the page.", sources: ["wcag133"] },
  { id: "unicode-maths", severity: "warning", title: "Maths typed as look-alike symbols", fix: "Write the expression as maths ($x^2$, $a \\times b$) so it is read correctly.", sources: ["perkins"] },
  { id: "caret-or-slash-maths", severity: "warning", title: "Maths written with ^ or / in plain text", fix: "Write it as maths: x^2 becomes $x^2$, 3/4 becomes $\\frac{3}{4}$.", sources: ["perkins", "accessindia"] },
  { id: "all-caps", severity: "warning", title: "Emphasis in CAPITAL LETTERS", fix: "Use plain words for emphasis (\"Which is not ...\") and say it in the instructions; screen readers may spell capitals letter by letter.", sources: ["iitk"] },
  { id: "blank-line", severity: "warning", title: "Fill-in blank made of underscores", fix: "Write the word 'blank' (\"The capital of Kerala is blank.\").", sources: ["npr"] },
  { id: "table-no-header", severity: "warning", title: "Table without a header row", fix: "Give the table a header row so each cell is read with its column name.", sources: ["wcag131"] },
  { id: "layout-columns", severity: "warning", title: "Columns made with spaces or tabs", fix: "Use a real table or a numbered list; spaced-out columns are read as one long line.", sources: ["wcag131"] },
  { id: "inline-options", severity: "warning", title: "Several options on one line", fix: "Put each option on its own line starting with A), B), C), D).", sources: ["wcag131"] },
  { id: "long-question", severity: "info", title: "Very long question", fix: "Split it into a short context paragraph and a separate question, so it can be re-read in parts.", sources: ["iitk"] },
];
const RULE = Object.fromEntries(RULES.map(r => [r.id, r]));

const UNICODE_MATHS = /[²³¹⁰⁴⁵⁶⁷⁸⁹₀₁₂₃₄₅₆₇₈₉×÷−√π∑∫≤≥≠±∞°∠⊥∥½¼¾⅓⅔]/;
const FIGURE_REF = /\b(?:(?:in|from|see|use|using|study|observe|refer to|look at)\s+the\s+(?:figure|diagram|graph|picture|image|map|chart|circuit)|(?:figure|diagram|graph|picture|image|map|chart|circuit)\s+(?:above|below|given|shown|alongside)|(?:shown|given)\s+(?:above|below|in the (?:figure|diagram|graph|picture|chart)))\b/i;
const SENSORY = /\b(?:(?:in|inside)\s+the\s+(?:red|blue|green|yellow|shaded|bold|grey|gray|coloured|colored|circled|boxed)\s+\w+|(?:shaded|highlighted|circled|underlined|coloured|colored)\s+(?:part|region|area|word|words|portion|box)|on\s+the\s+(?:left|right)(?:\s+(?:side|column|hand side))?|(?:left|right)[- ]hand\s+column|(?:top|bottom)\s+of\s+the\s+page)\b/i;
const CAPS_WORD = /\b[A-Z]{3,}\b/g;
const KNOWN_ACRONYMS = new Set(["GDP", "RBI", "SEBI", "GST", "PAN", "TDS", "CBSE", "NCERT", "UPSC", "ICSI", "LLB", "USA", "UK", "UN", "WHO", "DNA", "RNA", "ATP", "HCF", "LCM", "MCQ", "NUM", "TEXT", "PDF", "NOTE", "SI", "IPC", "CRPC", "CPC", "NGO", "MSME", "FDI", "IMF", "WTO", "ISRO", "NASA", "AIDS", "HIV", "LED", "CPU", "RAM", "ROM", "URL", "HTML", "API", "BMI", "IST", "AM", "PM", "ATM", "EMI", "IFSC", "UPI", "KYC", "NEFT", "RTGS", "IMPS", "LLP", "AGM", "EGM", "CSR", "CEO", "CFO", "MOA", "AOA", "NCLT", "SEZ", "FEMA", "RTI"]);

export function toBlocksFromText(text) {
  const lines = String(text).replace(/\r\n?/g, "\n").split("\n");
  const blocks = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (/^\s*\|.*\|\s*$/.test(line)) {
      const rows = [];
      while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) { rows.push(lines[i]); i++; }
      const sepIdx = rows.findIndex(r => /^\s*\|(?:\s*:?-{3,}:?\s*\|)+\s*$/.test(r));
      const cells = rows.filter((_, k) => k !== sepIdx).map(r => r.trim().slice(1, -1).split("|").map(c => c.trim()));
      blocks.push({ text: cells.map(c => c.join(" ")).join("\n"), images: [], table: { rows: cells, headerRow: sepIdx === 1 }, line: i - rows.length + 1 });
      continue;
    }
    const images = [];
    const stripped = line.replace(/!\[([^\]]*)\]\(([^)]*)\)/g, (_, alt) => { images.push({ alt: alt.trim() }); return " [picture] "; });
    blocks.push({ text: stripped, raw: line, images, table: null, line: i + 1 });
    i++;
  }
  return blocks;
}

function stripMaths(text) {
  return text.replace(/\$[^$]+\$/g, " ");
}

// Does the paper describe a figure near this block? (a "Diagram:" line within the next 6 blocks or previous 2)
function hasNearbyDescription(blocks, idx) {
  for (let k = Math.max(0, idx - 2); k <= Math.min(blocks.length - 1, idx + 6); k++) {
    if (/^\s*Diagram\s*:\s*\S/i.test(blocks[k].text)) return true;
    if (k > idx && /^\s*Q\s*(?:\d+)?\s*\[/i.test(blocks[k].text)) break;
  }
  return false;
}

export function checkBlocks(blocks) {
  const findings = [];
  const add = (id, idx, excerpt) => findings.push({ rule: id, severity: RULE[id].severity, title: RULE[id].title, fix: RULE[id].fix, sources: RULE[id].sources, block: idx, line: blocks[idx].line ?? idx + 1, excerpt: excerpt.trim().slice(0, 120) });

  blocks.forEach((b, idx) => {
    const text = b.text || "";
    const plain = stripMaths(text);
    if (/^\s*(Title|Minutes|Negative|Language)\s*:/i.test(text)) return;

    for (const img of b.images || []) {
      const described = hasNearbyDescription(blocks, idx);
      const textAround = plain.replace(/\[picture\]/g, "").trim();
      const inlineInSentence = textAround.length > 0 && !/^[A-H][).]?\s*$/.test(textAround);
      const altLooksLikeMaths = /(^|\s)(equation|formula|expression|eqn|math)/i.test(img.alt) || /[=^]/.test(img.alt);
      if ((inlineInSentence && !img.alt) || altLooksLikeMaths) add("maths-as-picture", idx, text);
      else if (!img.alt && !described) add("image-no-description", idx, text || "[picture]");
    }
    const pictureNearby = blocks.slice(idx, idx + 3).some(nb => (nb.images || []).length);
    if (FIGURE_REF.test(plain) && !pictureNearby && !hasNearbyDescription(blocks, idx)) add("figure-reference", idx, text);
    if (SENSORY.test(plain)) add("sensory-instruction", idx, text);
    if (UNICODE_MATHS.test(plain)) add("unicode-maths", idx, text);
    if (/\b[A-Za-z0-9)]\^\(?[A-Za-z0-9]/.test(plain) || /(?:^|[\s(])\d+\s*\/\s*\d+(?=[\s).,?]|$)/.test(plain)) add("caret-or-slash-maths", idx, text);
    const caps = (plain.match(CAPS_WORD) || []).filter(w => !KNOWN_ACRONYMS.has(w) && !/^[IVXLCDM]+$/.test(w));
    if (caps.length) add("all-caps", idx, text);
    if (/_{3,}|\.{6,}/.test(plain)) add("blank-line", idx, text);
    if (b.table && !b.table.headerRow) add("table-no-header", idx, text);
    if (!b.table && /\S(?: {4,}|\t+)\S.*\S(?: {4,}|\t+)\S/.test(b.raw ?? text)) add("layout-columns", idx, text);
    if (/(?:^|\s)\(?[aA][).]\s+\S.*\s\(?[bB][).]\s+\S/.test(plain) && !b.table) add("inline-options", idx, text);
    if (plain.split(/\s+/).filter(Boolean).length > 80) add("long-question", idx, text);
  });
  return findings;
}

export function summarize(findings) {
  const s = { blocker: 0, warning: 0, info: 0 };
  for (const f of findings) s[f.severity]++;
  return s;
}

// Automatic, safe fixes for pasted text (never invents content):
// look-alike symbols -> LaTeX, CAPS emphasis -> lower case, underscore blanks -> "blank".
export function autoFix(text) {
  const map = { "²": "^2", "³": "^3", "×": " \\times ", "÷": " \\div ", "−": "-", "√": "\\sqrt", "π": "\\pi", "≤": " \\le ", "≥": " \\ge ", "≠": " \\ne ", "±": " \\pm ", "°": "^\\circ", "½": "\\frac{1}{2}", "¼": "\\frac{1}{4}", "¾": "\\frac{3}{4}" };
  return String(text).split("\n").map(line => {
    if (/^\s*(Title|Minutes|Negative|Language|Answer|Diagram)\s*:/i.test(line)) return line;
    // Options squeezed onto one line -> one option per line
    if (/^\s*\(?A[).]\s+\S.*?\s\(?B[).]\s+\S/.test(line)) {
      return line.trim().split(/\s+(?=\(?[B-H][).]\s)/).map(o => o.replace(/^\(([A-H])\)/, "$1)").replace(/^([A-H])\.\s/, "$1) ")).map(fixLine).join("\n");
    }
    return fixLine(line);
  }).join("\n");

  function fixLine(line) {
    let out = line.replace(/_{3,}/g, "blank");
    out = out.replace(/\b[A-Z]{3,}\b/g, w => (KNOWN_ACRONYMS.has(w) || /^[IVXLCDM]+$/.test(w)) ? w : w.toLowerCase());
    // Wrap runs that contain look-alike maths symbols in $...$
    if (/[²³×÷−√π≤≥≠±°½¼¾]/.test(out) && !/\$/.test(out)) {
      out = out.replace(/([0-9A-Za-z().]+\s*(?:[²³°]|\s*[×÷−≤≥≠±]\s*[0-9A-Za-z().]+)+|√\s*[0-9A-Za-z]+|[½¼¾]|π\s*[A-Za-z0-9²]*)/g, m => "$" + m.replace(/[²³×÷−√π≤≥≠±°½¼¾]/g, c => map[c]).replace(/\\sqrt\s*([0-9A-Za-z]+)/, "\\sqrt{$1}").replace(/\s+/g, " ").trim() + "$");
    }
    if (!/\$/.test(out)) {
      out = out.replace(/(^|[\s(])(\d+)\s*\/\s*(\d+)(?=[\s).,?*]|$)/g, (_, pre, a, b) => `${pre}$\\frac{${a}}{${b}}$`);
      out = out.replace(/\b([A-Za-z0-9]+)\^\(?([A-Za-z0-9]+)\)?/g, (_, a, b) => `$${a}^{${b}}$`);
    }
    return out;
  }
}
