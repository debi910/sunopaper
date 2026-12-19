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
  { id: "word-equation", severity: "blocker", title: "Equation made with Word's equation tool", fix: "The import cannot read Word equations. [EQUATION MISSING] marks where each one was: retype it as maths between dollar signs, like $x^2 + 1$.", sources: ["perkins", "iitk"] },
  { id: "long-question", severity: "info", title: "Very long question", fix: "Split it into a short context paragraph and a separate question, so it can be re-read in parts.", sources: ["iitk"] },
];
const RULE = Object.fromEntries(RULES.map(r => [r.id, r]));

const UNICODE_MATHS = /[²³¹⁰⁴⁵⁶⁷⁸⁹⁺⁻₀₁₂₃₄₅₆₇₈₉×÷−√π∑∫≤≥≠±∞°∠⊥∥½¼¾⅓⅔Δθ]/;
const FIG_NOUN = "(?:figure|fig\\.|diagram|graph|picture|image|map|chart|circuit|table)";
const FIGURE_REF = new RegExp([
  `\\b(?:in|from|see|use|using|study|observe|refer to|look at|read|examine)\\s+the\\s+(?:given\\s+|following\\s+|adjoining\\s+)?${FIG_NOUN}`,
  `\\b${FIG_NOUN}\\s+(?:above|below|given|shown|alongside|shows)`,
  `\\b(?:shown|given)\\s+(?:above|below|in the ${FIG_NOUN})`,
  `\\bthe\\s+following\\s+${FIG_NOUN}`,
  `\\b(?:fig\\.?|figure|diagram|graph|chart)\\s*(?:no\\.?\\s*)?\\d`,
  `चित्र`,
].join("|"), "i");
const SENSORY_PARTS = [
  /\b(?:in|inside)\s+the\s+(?:red|blue|green|yellow|shaded|bold|grey|gray|coloured|colored|circled|boxed|highlighted)\s+\w+/i,
  /\b(?:shaded|highlighted|circled|underlined|coloured|colored)\s+(?:part|region|area|word|words|portion|box|text)\b/i,
  /\bwords?\s+in\s+(?:bold|italics?|red|blue|colou?r)\b/i,
  /\b(?:items?|columns?|lists?|words?|figures?|options?|statements?|pictures?|boxes?|table)\s+(?:on|to)\s+the\s+(?:left|right)\b/i,
  /\bon\s+the\s+(?:left|right)(?=\s+(?:side|column|hand|of)\b|\s*[.,;:?)]|\s*$)/i,
  /\b(?:left|right)[- ]hand\s+column\b/i,
  /\b(?:top|bottom)\s+of\s+the\s+page\b/i,
];
const CAPS_WORD = /\b[A-Z]{3,}\b/g;
const GEOMETRY = /[Δ△∠]|\b(?:triangle|angle|line|segment|quadrilateral|polygon|square|rectangle|circle|chord|arc|side|sides|parallelogram|rhombus|trapezium|point|points|ray|vertex|vertices|diagonal|tangent|pentagon|hexagon)s?\b/i;
// Words that are only ever emphasis when written in capitals; safe to lower-case.
const EMPHASIS_WORDS = new Set(["NOT", "EXCEPT", "INCORRECT", "CORRECT", "FALSE", "TRUE", "NONE", "NEVER", "ALWAYS", "ONLY", "LEAST", "MOST", "BEST", "WRONG", "ALL", "BOTH", "NEITHER", "CANNOT", "MUST"]);
const KNOWN_ACRONYMS = new Set(["GDP", "RBI", "SEBI", "GST", "PAN", "TDS", "CBSE", "NCERT", "UPSC", "ICSI", "LLB", "USA", "UK", "UN", "WHO", "DNA", "RNA", "ATP", "HCF", "LCM", "MCQ", "NUM", "TEXT", "PDF", "NOTE", "SI", "IPC", "CRPC", "CPC", "NGO", "MSME", "FDI", "IMF", "WTO", "ISRO", "NASA", "AIDS", "HIV", "LED", "CPU", "RAM", "ROM", "URL", "HTML", "API", "BMI", "IST", "AM", "PM", "ATM", "EMI", "IFSC", "UPI", "KYC", "NEFT", "RTGS", "IMPS", "LLP", "AGM", "EGM", "CSR", "CEO", "CFO", "MOA", "AOA", "NCLT", "SEZ", "FEMA", "RTI",
  "IIT", "IIM", "FIR", "POCSO", "NDPS", "UAPA", "PMLA", "NIT", "JEE", "NEET", "NTA", "AIIMS", "IRDAI", "ICAI", "CUET", "GATE", "SSC", "UGC", "CLAT", "AIBE", "ICSE", "ISC", "CTET", "TET", "IBPS", "SBI", "LIC", "NABARD", "DRDO", "BARC", "CSIR", "ICMR", "NITI", "BJP", "INC", "CAG", "CBI", "ECI", "NHRC", "BHIM", "AADHAAR", "COVID", "UNESCO", "UNICEF", "NATO", "ASEAN", "SAARC", "BRICS", "OPEC", "IUPAC", "NCR", "PSU", "GSTIN", "CGPA", "SGPA", "OMR", "CBT", "PWD", "PWBD", "RPWD", "MCA", "BBA", "MBA", "BCA", "BSC", "MSC", "PHD", "USB", "WIFI", "GPS", "LCD", "AC", "DC", "EMF", "SHM", "NAND", "NOR", "XOR", "AND", "OR", "SQL", "CSS", "HTTP", "HTTPS", "TCP", "IP", "LAN", "WAN", "RBC", "WBC", "DDT", "CFC", "LPG", "CNG", "PVC", "NDA", "UPA", "IAS", "IPS", "IFS", "IRS"]);

// Options squeezed onto one line, e.g. "A) 34  B) 52  C) 25" or "(a) x (b) y (c) z".
// Needs A, B and C in order, starting the line. A dot closer ("A. ") counts only
// when it is not a run of initials such as "B. R. Ambedkar".
export function findInlineOptions(line) {
  const re = /(^|\s)(\(([A-Ha-h])\)|([A-Ha-h])\)|([A-H])\.(?=\s+(?![A-Z]\.)\S))\s*/g;
  const hits = [];
  let m;
  while ((m = re.exec(line))) {
    const letter = (m[3] || m[4] || m[5]).toUpperCase();
    hits.push({ at: m.index + m[1].length, letter, len: m[0].length - m[1].length });
  }
  if (hits.length < 3) return null;
  const before = line.slice(0, hits[0].at).trim();
  if (before && !/[:?]$/.test(before)) return null;
  const seq = [];
  for (const h of hits) {
    const want = String.fromCharCode(65 + seq.length);
    if (h.letter === want) seq.push(h);
  }
  if (seq.length < 3 || seq[0].letter !== "A") return null;
  const opts = seq.map((h, k) => ({ key: h.letter, text: line.slice(h.at + h.len, k + 1 < seq.length ? seq[k + 1].at : undefined).trim() }));
  opts.before = before;
  return opts;
}

function looksUndescribed(alt) {
  const a = (alt || "").trim();
  if (!a) return true;
  if (/\.(png|jpe?g|gif|svg|bmp|webp|emf|wmf)$/i.test(a)) return true;
  return /^(?:image|img|picture|pic|photo|figure|fig\.?|diagram|graph|chart|drawing|untitled|screenshot|clipart)?\s*[-_ ]?\s*\d*$/i.test(a);
}

function capsProblems(plain) {
  const geometryLine = GEOMETRY.test(plain);
  return (plain.match(CAPS_WORD) || []).filter(w =>
    !KNOWN_ACRONYMS.has(w) && !/^[IVXLCDM]+$/.test(w) && !(geometryLine && w.length <= 4));
}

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
      const noAlt = looksUndescribed(img.alt);
      if ((inlineInSentence && noAlt) || altLooksLikeMaths) add("maths-as-picture", idx, text);
      else if (noAlt && !described) add("image-no-description", idx, text || "[picture]");
    }
    const pictureNearby = blocks.slice(idx, idx + 3).some(nb => (nb.images || []).length || nb.table);
    if (FIGURE_REF.test(plain) && !pictureNearby && !hasNearbyDescription(blocks, idx)) add("figure-reference", idx, text);
    if (SENSORY_PARTS.some(r => r.test(plain))) add("sensory-instruction", idx, text);
    if (UNICODE_MATHS.test(plain)) add("unicode-maths", idx, text);
    if (/\[EQUATION MISSING/.test(text)) add("word-equation", idx, text);
    if (/\b[A-Za-z0-9)]\^\(?-?[A-Za-z0-9]/.test(plain) || slashFractions(plain).length) add("caret-or-slash-maths", idx, text);
    if (capsProblems(plain).length) add("all-caps", idx, text);
    if (/_{3,}|\.{6,}/.test(plain)) add("blank-line", idx, text);
    if (b.table && !b.table.headerRow) add("table-no-header", idx, text);
    if (!b.table && /\S(?: {4,}|\t+)\S.*\S(?: {4,}|\t+)\S/.test(b.raw ?? text)) add("layout-columns", idx, text);
    if (!b.table && findInlineOptions(plain)) add("inline-options", idx, text);
    if (plain.split(/\s+/).filter(Boolean).length > 80) add("long-question", idx, text);
  });
  return findings;
}

export function summarize(findings) {
  const s = { blocker: 0, warning: 0, info: 0 };
  for (const f of findings) s[f.severity]++;
  return s;
}

const SLASH_FRAC = /(^|[\s(])(\d+)\s*\/\s*(\d+)(?=[\s).,?*;:]|$)/g;
// Not a fraction: 24/7, years (45/2019), legal and roll numbers (Section 302/34, FIR No. 123/2024), dates (on 1/1).
const NOT_FRACTION_BEFORE = /(?:\b(?:sections?|secs?\.?|s\.|no\.?|nos\.?|numbers?|fir|articles?|arts?\.?|u\/s|rules?|orders?|case|roll|regd\.?|reg\.?|petition|appeal|suit|crl\.?|on|dated|date|ipc|crpc)\s*(?:\([A-Za-z]+\)\s*)?(?:no\.?\s*)?)$/i;
function notFraction(full, index, a, b) {
  if (a === "24" && b === "7") return true;
  if (/^(?:19|20)\d\d$/.test(b)) return true;
  if (NOT_FRACTION_BEFORE.test(full.slice(Math.max(0, index - 40), index))) return true;
  return false;
}
function slashFractions(plain) {
  return [...plain.matchAll(SLASH_FRAC)].filter(m => !notFraction(plain, m.index + m[1].length, m[2], m[3]));
}

const SUP = { "⁰": "0", "¹": "1", "²": "2", "³": "3", "⁴": "4", "⁵": "5", "⁶": "6", "⁷": "7", "⁸": "8", "⁹": "9", "⁺": "+", "⁻": "-", "ⁿ": "n" };
const SUB = { "₀": "0", "₁": "1", "₂": "2", "₃": "3", "₄": "4", "₅": "5", "₆": "6", "₇": "7", "₈": "8", "₉": "9" };
const SYM = { "θ": "\\theta ", "α": "\\alpha ", "β": "\\beta ", "γ": "\\gamma ", "λ": "\\lambda ", "μ": "\\mu ", "σ": "\\sigma ", "φ": "\\phi ", "ω": "\\omega ", "Δ": "\\triangle ", "×": " \\times ", "÷": " \\div ", "−": "-", "π": "\\pi ", "≤": " \\le ", "≥": " \\ge ", "≠": " \\ne ", "±": " \\pm ", "°": "^\\circ ", "½": "\\frac{1}{2}", "¼": "\\frac{1}{4}", "¾": "\\frac{3}{4}", "∞": "\\infty ", "∠": "\\angle " };
const FIXABLE = /[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻ⁿ₀₁₂₃₄₅₆₇₈₉×÷−√π≤≥≠±°½¼¾∞∠Δθαβγλμσφω]/;
const IS_OP = /^(?:[=+\-×÷−≤≥≠±<>]|\\times|\\div)$/;
const OPERAND_CORE = String.raw`(?:\d+\/\d+|\d+(?:\.\d+)?[A-Za-z]{0,2}|[A-Za-z])`;
const IS_OPERAND = new RegExp(String.raw`^[(\[]*${OPERAND_CORE}(?:[()\[\]]+${OPERAND_CORE})*[)\]]*$`);

function toLatex(span) {
  let out = span.replace(/√\s*\(([^()]*)\)/g, "\\sqrt{$1}").replace(/√\s*([0-9A-Za-z.]+)/g, "\\sqrt{$1}");
  out = out.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻ⁿ]+/g, r => { const v = [...r].map(c => SUP[c]).join(""); return v.length === 1 ? "^" + v : "^{" + v + "}"; });
  out = out.replace(/[₀₁₂₃₄₅₆₇₈₉]+/g, r => { const v = [...r].map(c => SUB[c]).join(""); return v.length === 1 ? "_" + v : "_{" + v + "}"; });
  out = out.replace(/(\d+)\/(\d+)/g, "\\frac{$1}{$2}");
  out = out.replace(/(^|[^\\A-Za-z])(log|ln|sin|cos|tan|sec|cot)(?![A-Za-z])/g, "$1\\$2 ");
  out = out.replace(/[×÷−π≤≥≠±°½¼¾∞∠Δθαβγλμσφω]/g, c => SYM[c]);
  return out.replace(/\s+/g, " ").replace(/\s+([)^])/g, "$1").trim();
}

// Wrap each whole expression that uses look-alike maths symbols in $...$.
// An expression is a run of tokens that are numbers, single letters, operators
// or contain a symbol; it must contain a symbol; operands at its ends are kept
// only when joined to it by an operator (so "Area is πr²" -> "Area is $\pi r^2$").
function wrapUnicode(text) {
  const parts = text.split(/(\s+)/);
  const toks = parts.map((t, i) => ({ t, i })).filter(x => x.t && !/^\s+$/.test(x.t));
  const mathy = t => FIXABLE.test(t) || IS_OP.test(t) || IS_OPERAND.test(t.replace(/[?.,;:]+$/, ""));
  const marks = [];
  let k = 0;
  while (k < toks.length) {
    if (!mathy(toks[k].t)) { k++; continue; }
    let j = k;
    while (j + 1 < toks.length && mathy(toks[j + 1].t) && !/[?.,;:]$/.test(toks[j].t)) j++;
    let a = k, b = j;
    const hasSym = x => FIXABLE.test(toks[x].t);
    while (a < b && !hasSym(a) && !IS_OP.test(toks[a].t) && !IS_OP.test(toks[a + 1].t) && !hasSym(a + 1)) a++;
    while (b > a && !hasSym(b) && !IS_OP.test(toks[b].t) && !IS_OP.test(toks[b - 1].t) && !hasSym(b - 1)) b--;
    while (a < b && IS_OP.test(toks[a].t) && toks[a].t !== "-") a++;
    while (b > a && IS_OP.test(toks[b].t)) b--;
    if (toks.slice(a, b + 1).some(x => FIXABLE.test(x.t.replace(/^[(]*\d+(?:\.\d+)?[)]*$/, "")))) marks.push([a, b]);
    k = j + 1;
  }
  for (const [a, b] of marks.reverse()) {
    const first = toks[a].i, last = toks[b].i;
    const trail = (parts[last].match(/[?.,;:]+$/) || [""])[0];
    if (trail) parts[last] = parts[last].slice(0, -trail.length);
    const span = parts.slice(first, last + 1).join("");
    parts.splice(first, last - first + 1, "$" + toLatex(span) + "$" + trail);
  }
  return parts.join("");
}

// Fixes applied to text outside $...$ only.
function fixPlain(seg) {
  let out = seg.replace(/_{3,}|\.{6,}/g, "blank").replace(/°\s?C\b/g, " degrees Celsius").replace(/°\s?F\b/g, " degrees Fahrenheit");
  // Lower-case emphasis words only when no other capitalised word on the line could make
  // them part of a coding puzzle ("If CAT is coded as DBU, how is ALL coded?") or a name ("NOT gate").
  const caps = out.match(CAPS_WORD) || [];
  const codingLine = caps.some(w => !EMPHASIS_WORDS.has(w) && !KNOWN_ACRONYMS.has(w) && !/^[IVXLCDM]+$/.test(w)) || /\b(?:coded?|written as|code language|gates?)\b/i.test(out);
  if (!codingLine) out = out.replace(CAPS_WORD, w => EMPHASIS_WORDS.has(w) ? w.toLowerCase() : w);
  if (FIXABLE.test(out)) out = wrapUnicode(out);
  return out.split(/(\$[^$]*\$)/).map(p => p.startsWith("$") ? p : p
    .replace(SLASH_FRAC, (m, pre, a, b, off, full) => notFraction(full, off + pre.length, a, b) ? m : `${pre}$\\frac{${a}}{${b}}$`)
    .replace(/(^|[^\w$\\])([A-Za-z0-9]+)\^(-?[A-Za-z0-9]+)\b(?!\s*\()/g, (m, pre, a, b) => `${pre}$${a}^{${b}}$`)).join("");
}

function fixLine(line) {
  return line.split(/(\$[^$]*\$)/).map(p => (p.startsWith("$") && p.endsWith("$") && p.length > 1) ? p : fixPlain(p)).join("");
}

// Automatic, safe fixes for pasted text (never invents content, never touches
// existing $...$ maths): look-alike symbols -> LaTeX, emphasis words such as NOT
// -> lower case (other capitals are left: they may be labels or acronyms),
// underscore blanks -> "blank", options on one line -> one per line.
export function autoFix(text) {
  return String(text).split("\n").map(line => {
    if (/^\s*(Title|Minutes|Negative|Language|Answer|Diagram|Explanation)\s*:/i.test(line)) return line;
    if (/^\s*Q\s*\d*\s*\[/i.test(line)) return line;
    const opts = findInlineOptions(line);
    if (opts) return [...(opts.before ? [fixLine(opts.before)] : []), ...opts.map(o => `${o.key}) ${fixLine(o.text)}`)].join("\n");
    const lead = (line.match(/^\s*(?:\(?[A-Ha-h][).]|\d+[).])\s+/) || [""])[0];
    return lead + fixLine(line.slice(lead.length));
  }).join("\n");
}
