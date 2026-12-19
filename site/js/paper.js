// SunoPaper plain-text paper format -> paper object.
// Deterministic. No network. Used by the exam runner, the checker and the tests.
//
// Format (one paper per file):
//   Title: Quantitative Aptitude mock
//   Minutes: 20
//   Negative: 0.25          (marks deducted per wrong MCQ; optional)
//   Language: en-IN         (optional, used for listen mode voice)
//   Instructions: free text (optional, may repeat)
//
//   Q [MCQ] [2]             (type and marks; types: MCQ, NUM, TEXT)
//   Question text. Maths goes inside $...$ as LaTeX.
//   A) option
//   B) option *             (trailing * marks the correct option)
//   Answer: 42              (NUM questions; optional tolerance "42 ± 0.5")
//   Explanation: why        (shown after submission)
//   Diagram: description    (text description of a figure, written by a teacher)

export function parsePaper(src) {
  const lines = String(src).replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").split("\n");
  const paper = {
    title: "Untitled paper", minutes: 30, negative: 0, language: "en-IN",
    instructions: [], questions: [], errors: [],
  };
  let q = null;
  let lineNo = 0;

  const finish = () => {
    if (!q) return;
    q.text = q.textLines.join("\n").trim();
    delete q.textLines;
    if (q.type === "MCQ") {
      if (q.options.length < 2) paper.errors.push(`Question ${q.number}: an MCQ needs at least 2 options.`);
      const nCorrect = q.options.filter(o => o.correct).length;
      if (!nCorrect) paper.errors.push(`Question ${q.number}: no option is marked correct with *.`);
      if (nCorrect > 1) paper.errors.push(`Question ${q.number}: more than one option is marked correct. Mark exactly one with *.`);
      const keys = q.options.map(o => o.key);
      const dup = keys.find((k, i) => keys.indexOf(k) !== i);
      if (dup) paper.errors.push(`Question ${q.number}: option ${dup} appears twice.`);
      if (!dup && keys.join("") !== "ABCDEFGH".slice(0, keys.length)) paper.errors.push(`Question ${q.number}: options should be lettered A, B, C... in order (found ${keys.join(", ")}).`);
    }
    delete q.closed;
    if (q.type === "NUM" && q.answer == null && !paper.errors.some(e => e.startsWith(`Question ${q.number}: the answer`))) paper.errors.push(`Question ${q.number}: a NUM question needs an "Answer:" line.`);
    if (/\[EQUATION MISSING/.test(q.text + " " + q.options.map(o => o.text).join(" "))) paper.errors.push(`Question ${q.number}: an equation from Word is missing. Retype it as $...$.`);
    if (!q.text) paper.errors.push(`Question ${q.number}: the question text is empty.`);
    paper.questions.push(q);
    q = null;
  };

  for (const raw of lines) {
    lineNo++;
    const line = raw.trimEnd();
    const header = !q && line.match(/^(Title|Minutes|Negative|Language|Instructions)\s*:\s*(.*)$/i);
    if (header) {
      const key = header[1].toLowerCase();
      const val = header[2].trim();
      if (key === "title") paper.title = val;
      else if (key === "minutes") {
        const n = /^\d+(?:\.\d+)?$/.test(val) ? Number(val) : NaN;
        if (n >= 1 && n <= 600) paper.minutes = n;
        else paper.errors.push(`Line ${lineNo}: Minutes must be a number from 1 to 600.`);
      } else if (key === "negative") {
        const n = /^\d*\.?\d+$/.test(val) ? Number(val) : NaN;
        if (n >= 0 && n <= 1) paper.negative = n;
        else paper.errors.push(`Line ${lineNo}: Negative must be a fraction of the marks between 0 and 1 (for example 0.25).`);
      } else if (key === "language") paper.language = val || "en-IN";
      else if (key === "instructions") paper.instructions.push(val);
      continue;
    }
    const qh = line.match(/^Q\s*(?:\d+)?\s*\[(MCQ|NUM|TEXT)\]\s*(?:\[(\d+(?:\.\d+)?)\s*(?:marks?)?\])?\s*$/i);
    if (qh) {
      finish();
      q = {
        number: paper.questions.length + 1, type: qh[1].toUpperCase(),
        marks: qh[2] ? Number(qh[2]) : 1, textLines: [], options: [],
        answer: null, tolerance: 0, explanation: "", diagrams: [], closed: false,
      };
      continue;
    }
    if (!q) {
      if (line.trim()) paper.errors.push(`Line ${lineNo}: text before the first question is ignored ("${line.trim().slice(0, 40)}").`);
      continue;
    }
    const opt = line.match(/^(\()?([A-Ha-h])([).])\s+(.*?)(\s+\*)?\s*$/);
    const hasText = q.textLines.some(l => l.trim());
    // "A) x" and "(a) x" are always options. "A. x" is an option only when A is the
    // next letter expected, so a name like "B. R. Ambedkar" in the question stays text.
    const expected = "ABCDEFGH"[q.options.length];
    const isOpt = opt && q.type === "MCQ" && hasText && !q.closed &&
      (opt[3] === ")" || opt[2] === expected);
    if (isOpt) {
      const o = [opt[0], opt[2], opt[4], opt[5]];
      const optM = o;
      q.options.push({ key: optM[1].toUpperCase(), text: optM[2], correct: Boolean(optM[3]) });
      continue;
    }
    const ansLine = line.match(/^Answer\s*:\s*(.*)$/i);
    if (ansLine) {
      const ans = ansLine[1].trim().match(/^([+-]?(?:\d+(?:\.\d*)?|\.\d+))(?:\s*(?:±|\+\/-)\s*(\d+(?:\.\d+)?|\.\d+))?$/);
      if (q.type !== "NUM") paper.errors.push(`Question ${q.number}: "Answer:" is only for NUM questions. Mark the correct option with * instead.`);
      else if (!ans) paper.errors.push(`Question ${q.number}: the answer "${ansLine[1].trim().slice(0, 20)}" is not a plain number (write 0.5, not 1/2).`);
      else { q.answer = Number(ans[1]); q.tolerance = ans[2] ? Number(ans[2]) : 0; }
      if (q.type === "NUM") q.closed = true;
      continue;
    }
    const ex = line.match(/^Explanation\s*:\s*(.*)$/i);
    if (ex) { q.explanation = (q.explanation ? q.explanation + " " : "") + ex[1].trim(); if (q.type !== "MCQ" || q.options.length) q.closed = true; continue; }
    const dg = line.match(/^Diagram\s*:\s*(.*)$/i);
    if (dg) { q.diagrams.push(dg[1].trim()); continue; }
    if ((q.options.length || q.closed) && line.trim()) {
      paper.errors.push(`Question ${q.number}: text after the ${q.options.length ? "options" : "answer"} is ignored ("${line.trim().slice(0, 40)}").`);
      continue;
    }
    q.textLines.push(line);
  }
  finish();
  if (!paper.questions.length) paper.errors.push("The paper has no questions. Start each question with a line like: Q [MCQ] [1]");
  return paper;
}

// Split text into plain and maths segments: "Find $x^2$" -> [{t:"text"},{m:"x^2"}]
// "$5 and $3" is money, not maths: a span with no maths signs but ordinary words is left as text.
const looksLikeProse = (m) => !/[\\^_{}=<>]/.test(m) && /(?:^|\s)[A-Za-z]{3,}(?:\s|$)/.test(m) && /^\d/.test(m);
export function segments(text) {
  const out = [];
  const re = /\$([^$]+)\$/g;
  let last = 0, m;
  while ((m = re.exec(text))) {
    if (looksLikeProse(m[1])) { re.lastIndex = m.index + 1; continue; }
    if (m.index > last) out.push({ t: text.slice(last, m.index) });
    out.push({ m: m[1] });
    last = re.lastIndex;
  }
  if (last < text.length) out.push({ t: text.slice(last) });
  return out;
}

export function totalMarks(paper) {
  return paper.questions.reduce((s, q) => s + q.marks, 0);
}
