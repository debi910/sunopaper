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
    if (q.type === "NUM" && q.answer == null) paper.errors.push(`Question ${q.number}: a NUM question needs an "Answer:" line.`);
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
        const n = Number(val);
        if (Number.isFinite(n) && n > 0) paper.minutes = n;
        else paper.errors.push(`Line ${lineNo}: Minutes must be a positive number.`);
      } else if (key === "negative") {
        const n = Number(val);
        if (Number.isFinite(n) && n >= 0 && n <= 1) paper.negative = n;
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
        answer: null, tolerance: 0, explanation: "", diagrams: [],
      };
      continue;
    }
    if (!q) {
      if (line.trim()) paper.errors.push(`Line ${lineNo}: text before the first question is ignored ("${line.trim().slice(0, 40)}").`);
      continue;
    }
    const opt = line.match(/^\(?([A-Ha-h])[).]\s+(.*?)(\s+\*)?\s*$/);
    const hasText = q.textLines.some(l => l.trim());
    if (opt && q.type === "MCQ" && hasText && !(opt[0].match(/^[A-H]\.\s+[A-Z]\.\s/) && !q.options.length)) {
      opt[1] = opt[1].toUpperCase();
      q.options.push({ key: opt[1], text: opt[2], correct: Boolean(opt[3]) });
      continue;
    }
    const ans = line.match(/^Answer\s*:\s*(-?\d+(?:\.\d+)?)(?:\s*(?:±|\+\/-)\s*(\d+(?:\.\d+)?))?\s*$/i);
    if (ans) { q.answer = Number(ans[1]); q.tolerance = ans[2] ? Number(ans[2]) : 0; continue; }
    const ex = line.match(/^Explanation\s*:\s*(.*)$/i);
    if (ex) { q.explanation = (q.explanation ? q.explanation + " " : "") + ex[1].trim(); continue; }
    const dg = line.match(/^Diagram\s*:\s*(.*)$/i);
    if (dg) { q.diagrams.push(dg[1].trim()); continue; }
    if (q.options.length && line.trim()) {
      paper.errors.push(`Question ${q.number}: text after the options is ignored ("${line.trim().slice(0, 40)}").`);
      continue;
    }
    q.textLines.push(line);
  }
  finish();
  if (!paper.questions.length) paper.errors.push("The paper has no questions. Start each question with a line like: Q [MCQ] [1]");
  return paper;
}

// Split text into plain and maths segments: "Find $x^2$" -> [{t:"text"},{m:"x^2"}]
export function segments(text) {
  const out = [];
  const re = /\$([^$]+)\$/g;
  let last = 0, m;
  while ((m = re.exec(text))) {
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
