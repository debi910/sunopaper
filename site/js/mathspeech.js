import { segments } from "./paper.js";
// LaTeX (exam subset) -> unambiguous spoken English. Deterministic, offline.
// Style loosely follows ClearSpeak conventions: say where fractions, roots and
// powers start and end when they are not simple, so a listener can rebuild them.
// Used by listen mode (built-in speech) and as the plain-words alternative.

const GREEK = {
  alpha: "alpha", beta: "beta", gamma: "gamma", delta: "delta", theta: "theta",
  lambda: "lambda", mu: "mu", pi: "pi", sigma: "sigma", phi: "phi", omega: "omega",
  Delta: "capital delta", Sigma: "capital sigma", Omega: "capital omega",
  epsilon: "epsilon", varepsilon: "epsilon", varphi: "phi", vartheta: "theta", eta: "eta", rho: "rho", tau: "tau",
  psi: "psi", chi: "chi", xi: "xi", zeta: "zeta", nu: "nu", kappa: "kappa", iota: "iota",
  Gamma: "capital gamma", Theta: "capital theta", Lambda: "capital lambda", Pi: "capital pi", Phi: "capital phi", Psi: "capital psi",
};
const OPS = {
  "+": "plus", "-": "minus", "=": "equals", "<": "is less than", ">": "is greater than",
  times: "times", div: "divided by", cdot: "times", pm: "plus or minus", mp: "minus or plus",
  le: "is less than or equal to", leq: "is less than or equal to",
  ge: "is greater than or equal to", geq: "is greater than or equal to",
  ne: "is not equal to", neq: "is not equal to", approx: "is approximately equal to",
  to: "to", rightarrow: "gives", infty: "infinity", ldots: "dot dot dot", cdots: "dot dot dot",
  "%": "percent", ",": "comma", ":": "ratio", angle: "angle", degree: "degrees", circ: "degrees",
  sim: "is similar to", cong: "is congruent to", equiv: "is equivalent to", propto: "is proportional to",
  rightleftharpoons: "is in equilibrium with", leftrightarrow: "goes both ways to", longrightarrow: "gives", leftarrow: "comes from",
  geqslant: "is greater than or equal to", leqslant: "is less than or equal to", ll: "is much less than", gg: "is much greater than",
  mid: "such that", nabla: "del", partial: "partial", forall: "for all", exists: "there exists", emptyset: "the empty set", varnothing: "the empty set",
  supset: "is a superset of", subseteq: "is a subset of or equal to", setminus: "minus", because: "because", triangle: "triangle", square: "square", prime: "prime",
  parallel: "is parallel to", implies: "implies", iff: "if and only if", in: "is in", notin: "is not in", subset: "is a subset of", cup: "union", cap: "intersection", perp: "is perpendicular to", therefore: "therefore",
};
const FUNCS = { sin: "sine", cos: "cosine", tan: "tangent", log: "log", ln: "natural log", sec: "secant", cot: "cotangent", cosec: "cosecant", csc: "cosecant" };
const ORD = { 2: "squared", 3: "cubed" };
const ORDINAL = { 2: "square", 3: "cube", 4: "fourth", 5: "fifth", 6: "sixth", 7: "seventh", 8: "eighth", 9: "ninth", 10: "tenth" };
const DENOM = { 2: ["half", "halves"], 3: ["third", "thirds"], 4: ["quarter", "quarters"], 5: ["fifth", "fifths"], 6: ["sixth", "sixths"], 7: ["seventh", "sevenths"], 8: ["eighth", "eighths"], 9: ["ninth", "ninths"], 10: ["tenth", "tenths"] };

function tokenize(src) {
  const toks = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) { i++; continue; }
    if (c === "\\") {
      const m = src.slice(i + 1).match(/^([A-Za-z]+|.)/);
      const name = m ? m[1] : "";
      i += 1 + name.length;
      if (name === "," || name === ";" || name === "!" || name === " " || name === "quad" || name === "qquad") continue;
      if (name === "left" || name === "right") continue;
      if (name === "%") { toks.push({ k: "op", v: "%" }); continue; }
      if (name === "{" || name === "}") { toks.push({ k: "brace", v: name }); continue; }
      if (/^(text|mathrm|textbf|textit|mbox)$/.test(name) && src[i] === "{") {
        let depth = 0, j = i, out = "";
        for (; j < src.length; j++) {
          if (src[j] === "{") { if (depth++) out += "{"; continue; }
          if (src[j] === "}") { if (--depth === 0) break; out += "}"; continue; }
          out += src[j];
        }
        if (name === "mathrm" && /[\\^_{]/.test(out)) toks.push({ k: "textraw", v: speakMath(out.replace(/\\[,;!: ]/g, " ")) });
        else toks.push({ k: "textraw", v: out.replace(/\\[,;!: ]/g, " ") });
        i = j + 1;
        continue;
      }
      toks.push({ k: "cmd", v: name });
      continue;
    }
    if (/[0-9.]/.test(c)) {
      // 1,000 or 1,00,000, but not a pair or list such as (2,500) or \{1,234\}
      const inList = /[({,]\s*$/.test(src.slice(0, i));
      const grouped = !inList && src.slice(i).match(/^\d{1,3}(?:,\d{2})*,\d{3}(?![\d,])(?:\.\d+)?/);
      if (grouped) { toks.push({ k: "num", v: grouped[0].replace(/,/g, "") }); i += grouped[0].length; continue; }
      const m = src.slice(i).match(/^[0-9]+(?:\.[0-9]+)?/) || src.slice(i).match(/^\.[0-9]+/);
      if (m) { toks.push({ k: "num", v: m[0] }); i += m[0].length; continue; }
    }
    if (/[A-Za-z]/.test(c)) { toks.push({ k: "var", v: c }); i++; continue; }
    if ("{}^_()[]|".includes(c)) { toks.push({ k: c }); i++; continue; }
    if ("+-=<>%,:!/'".includes(c)) { toks.push({ k: "op", v: c }); i++; continue; }
    toks.push({ k: "sym", v: c }); i++;
  }
  return toks;
}

// Tree nodes: {n:"seq", items}, {n:"num"}, {n:"var"}, {n:"op"}, {n:"frac", a, b},
// {n:"sqrt", a, idx}, {n:"pow", base, exp}, {n:"sub", base, sub}, {n:"group", a, br}, {n:"text"}, {n:"fn"}
function parse(toks) {
  let p = 0;
  const peek = () => toks[p];
  const next = () => toks[p++];

  function group() {
    // A braced group or a single atom (for ^2, \frac12 etc.)
    const t = peek();
    if (!t) return { n: "seq", items: [] };
    if (t.k === "{") { next(); const s = seq("}"); if (peek() && peek().k === "}") next(); return s; }
    if (t.k === "num" && t.v.length > 1 && /^\d+$/.test(t.v)) {
      // \frac12 means 1 over 2: take one digit, leave the rest for the next group
      const first = t.v[0];
      t.v = t.v.slice(1);
      return { n: "num", v: first };
    }
    return atom();
  }

  function atom() {
    const t = next();
    if (!t) return null;
    if (t.k === "num") return { n: "num", v: t.v };
    if (t.k === "var") return { n: "var", v: t.v };
    if (t.k === "op") return { n: "op", v: t.v };
    if (t.k === "sym") return { n: "sym", v: t.v };
    if (t.k === "textraw") return { n: "text", v: t.v.trim() };
    if (t.k === "brace") {
      if (t.v === "{") { const inner = seqUntilBrace(); return { n: "set", a: inner }; }
      return null;
    }
    if (t.k === "(" || t.k === "[" || t.k === "|") {
      const close = t.k === "(" ? ")" : t.k === "[" ? "]" : "|";
      const inner = seq(close);
      if (peek() && peek().k === close) next();
      return { n: "group", a: inner, br: t.k };
    }
    if (t.k === "{") { const s = seq("}"); if (peek() && peek().k === "}") next(); return s; }
    if (t.k === "cmd") {
      const v = t.v;
      if (v === "frac" || v === "dfrac" || v === "tfrac") { const a = group(), b = group(); return { n: "frac", a, b }; }
      if (v === "sqrt") {
        let idx = null;
        if (peek() && peek().k === "[") { next(); idx = seq("]"); if (peek() && peek().k === "]") next(); }
        return { n: "sqrt", a: group(), idx };
      }
      if (v === "text" || v === "mathrm" || v === "textbf" || v === "mathbf") {
        const g = group();
        return { n: "text", v: flatText(g) };
      }
      if (v === "binom") { const a = group(), b = group(); return { n: "binom", a, b }; }
      if (v === "overline" || v === "bar") { const a = group(); return { n: "text", v: say(a) + " bar" }; }
      if (v === "vec" || v === "overrightarrow") { const a = group(); return { n: "text", v: "vector " + say(a) }; }
      if (v === "overleftrightarrow") { const a = group(); return { n: "text", v: "line " + say(a) }; }
      if (v === "hat") { const a = group(); return { n: "text", v: say(a) + " hat" }; }
      if (v === "xrightarrow" || v === "xleftarrow") {
        if (peek() && peek().k === "[") { next(); seq("]"); if (peek() && peek().k === "]") next(); }
        const a = group(); const flat = flatText(a); const w = /^[A-Za-z]{3,}$/.test(flat) ? flat : say(a);
        return { n: "text", v: (v === "xrightarrow" ? "gives" : "comes from") + (w ? ", with " + w + "," : "") };
      }
      if (/^(displaystyle|textstyle|scriptstyle|limits|nolimits|boldsymbol|mathit|mathsf|mathcal|operatorname)$/.test(v)) return null;
      if (v === "mathbb") { const a = group(); const L = flatText(a); return { n: "text", v: ({ R: "the real numbers", N: "the natural numbers", Z: "the integers", Q: "the rational numbers", C: "the complex numbers" })[L] || "double-struck " + L }; }
      if (v === "sum" || v === "prod" || v === "int" || v === "lim") return { n: "bigop", v };
      if (v === "Rightarrow" || v === "implies") return { n: "op", v: "implies" };
      if (v === "Leftrightarrow" || v === "iff") return { n: "op", v: "iff" };
      if (GREEK[v]) return { n: "var", v: GREEK[v], word: true };
      if (FUNCS[v]) return { n: "fn", v: FUNCS[v] };
      if (OPS[v]) return { n: "op", v };
      return { n: "text", v: v };
    }
    return null;
  }

  function seqUntilBrace() {
    const items = [];
    while (p < toks.length && !(peek().k === "brace" && peek().v === "}")) {
      const a = atom();
      if (a) items.push(a);
    }
    if (peek()) next();
    return { n: "seq", items };
  }

  function seq(close) {
    const items = [];
    while (p < toks.length && !(peek().k === close)) {
      if (peek().k === "}" || peek().k === ")" || peek().k === "]") {
        if (close === undefined) { next(); continue; }
        break;
      }
      let a = atom();
      if (!a) continue;
      // postfix ^ and _ (limits for big operators)
      while (peek() && (peek().k === "^" || peek().k === "_")) {
        const k = next().k;
        const g = group();
        if (a.n === "bigop") { if (k === "_") a.lower = g; else a.upper = g; continue; }
        a = k === "^" ? { n: "pow", base: a, exp: g } : { n: "sub", base: a, sub: g };
      }
      items.push(a);
    }
    return { n: "seq", items };
  }

  return seq(undefined);
}

function flatText(node) {
  if (!node) return "";
  if (node.n === "seq") return node.items.map(flatText).join("");
  if (node.v !== undefined) return node.v;
  return "";
}

function isSimple(node) {
  if (!node) return true;
  if (node.n === "num" || node.n === "var") return true;
  if (node.n === "seq") return node.items.length === 1 && isSimple(node.items[0]);
  return false;
}
function intOf(node) {
  if (!node) return null;
  if (node.n === "num" && /^\d+$/.test(node.v)) return Number(node.v);
  if (node.n === "seq" && node.items.length === 1) return intOf(node.items[0]);
  return null;
}

function say(node) {
  if (!node) return "";
  switch (node.n) {
    case "seq": return sayItems(node.items);
    case "num": {
      const [whole, frac] = node.v.split(".");
      return (whole || "0") + (frac !== undefined ? " point " + frac.split("").join(" ") : "");
    }
    case "var": return node.word ? node.v : node.v;
    case "op": {
      if (node.v === "/") return "divided by";
      if (node.v === "!") return "factorial";
      if (node.v === "'") return "prime";
      return OPS[node.v] || node.v;
    }
    case "sym": return node.v === "(" || node.v === ")" ? "" : node.v;
    case "text": return node.v;
    case "fn": return node.v;
    case "group": {
      const inner = say(node.a);
      if (node.br === "|") return "the absolute value of " + inner + ", end absolute value";
      return "open bracket " + inner + " close bracket";
    }
    case "frac": {
      const a = intOf(node.a), b = intOf(node.b);
      if (a !== null && b !== null && DENOM[b] && a > 0 && a < 20) return a + " " + (a === 1 ? DENOM[b][0] : DENOM[b][1]);
      if (isSimple(node.a) && isSimple(node.b)) return say(node.a) + " over " + say(node.b);
      return "the fraction with numerator " + say(node.a) + " and denominator " + say(node.b) + ", end fraction";
    }
    case "sqrt": {
      const k = intOf(node.idx);
      const name = node.idx ? (ORDINAL[k] ? "the " + ORDINAL[k] + " root of " : "the root of index " + say(node.idx) + " of ") : "the square root of ";
      return isSimple(node.a) ? name + say(node.a) : name + say(node.a) + ", end root";
    }
    case "pow": {
      const base = say(node.base);
      const e = intOf(node.exp);
      const expTxt = flatText(node.exp);
      if (expTxt === "\\circ" || expTxt === "circ" || (node.exp.n === "seq" && node.exp.items.length === 1 && node.exp.items[0].n === "op" && node.exp.items[0].v === "circ")) return base + " degrees";
      if (node.base.n === "fn" && say(node.exp) === "negative 1") return "inverse " + base;
      if (node.base.n === "sqrt") return base + ", end root, " + (e !== null && ORD[e] ? ORD[e] : (isSimple(node.exp) ? "to the power " + say(node.exp) : "raised to the power " + say(node.exp) + ", end power"));
      if (e !== null && ORD[e]) return base + " " + ORD[e];
      if (isSimple(node.exp)) return base + " to the power " + say(node.exp);
      return base + " raised to the power " + say(node.exp) + ", end power";
    }
    case "sub": {
      if (node.base.n === "fn" && node.base.v === "log") return "log base " + say(node.sub) + " of";
      return isSimple(node.sub) ? say(node.base) + " sub " + say(node.sub) : say(node.base) + " with subscript " + say(node.sub) + ", end subscript";
    }
    case "set": return "the set " + say(node.a).replace(/ ratio /g, " such that ").replace(/ such that such that /g, " such that ") + ", end set";
    case "binom": return say(node.a) + " choose " + say(node.b);
    case "bigop": {
      if (node.v === "lim") return "the limit" + (node.lower ? " as " + say(node.lower) : "") + " of";
      const name = { sum: "sum", prod: "product", int: "integral" }[node.v];
      return "the " + name + (node.lower ? " from " + say(node.lower) : "") + (node.upper ? " to " + say(node.upper) : "") + " of";
    }
    default: return "";
  }
}

function sayItems(items) {
  const words = [];
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    // Unary minus at start or after an operator: "negative"
    if (it.n === "op" && it.v === "-" && (i === 0 || (items[i - 1].n === "op" && items[i - 1].v !== "!"))) { words.push("negative"); continue; }
    const nextIt = items[i + 1];
    // {}^{n}C_{r} and {}^{n}P_{r}: "n C r"
    if (it.n === "pow" && !say(it.base) && nextIt && nextIt.n === "sub" && nextIt.base.n === "var" && /^[CP]$/.test(nextIt.base.v)) {
      words.push(`${say(it.exp)} ${nextIt.base.v} ${say(nextIt.sub)}`); i++; continue;
    }
    // a \cdot b between vectors is a dot product
    if (it.n === "op" && it.v === "cdot" && (/^vector /.test(say(items[i - 1] || {})) || (nextIt && /^vector /.test(say(nextIt))))) { words.push("dot"); continue; }
    // Mixed number: 2\frac{1}{2} -> "2 and 1 half"
    if (it.n === "num" && /^\d+$/.test(it.v) && nextIt && nextIt.n === "frac" && intOf(nextIt.a) !== null && intOf(nextIt.b) !== null) {
      words.push(it.v + " and"); continue;
    }
    let w = say(it);
    // Close roots and simple powers when more follows, so sqrt(x)+1 never sounds like sqrt(x+1).
    if (nextIt) {
      if (it.n === "sqrt" && isSimple(it.a)) w += ", end root";
      else if (it.n === "pow" && isSimple(it.exp) && intOf(it.exp) === null) w += ", end power";
      else if (it.n === "pow" && isSimple(it.exp) && !ORD[intOf(it.exp)] && intOf(it.exp) !== null) w += ", end power";
    }
    words.push(w);
  }
  return words.filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
}

export function speakMath(latex) {
  try {
    return say(parse(tokenize(String(latex)))).replace(/\s+,/g, ",").trim();
  } catch {
    return String(latex);
  }
}

export function speakText(text) {
  // Text with $...$ maths -> fully spoken string
  return segments(String(text)).map(s => s.t !== undefined ? s.t : " " + speakMath(s.m) + " ").join("").replace(/\s+/g, " ").trim();
}
