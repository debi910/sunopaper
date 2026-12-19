// LaTeX (exam subset) -> unambiguous spoken English. Deterministic, offline.
// Style loosely follows ClearSpeak conventions: say where fractions, roots and
// powers start and end when they are not simple, so a listener can rebuild them.
// Used by listen mode (built-in speech) and as the plain-words alternative.

const GREEK = {
  alpha: "alpha", beta: "beta", gamma: "gamma", delta: "delta", theta: "theta",
  lambda: "lambda", mu: "mu", pi: "pi", sigma: "sigma", phi: "phi", omega: "omega",
  Delta: "capital delta", Sigma: "capital sigma", Omega: "capital omega",
};
const OPS = {
  "+": "plus", "-": "minus", "=": "equals", "<": "is less than", ">": "is greater than",
  times: "times", div: "divided by", cdot: "times", pm: "plus or minus", mp: "minus or plus",
  le: "is less than or equal to", leq: "is less than or equal to",
  ge: "is greater than or equal to", geq: "is greater than or equal to",
  ne: "is not equal to", neq: "is not equal to", approx: "is approximately equal to",
  to: "to", rightarrow: "gives", infty: "infinity", ldots: "dot dot dot", cdots: "dot dot dot",
  "%": "percent", ",": "comma", ":": "ratio", angle: "angle", degree: "degrees", circ: "degrees",
  parallel: "is parallel to", perp: "is perpendicular to", therefore: "therefore",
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
      if (name === "{" || name === "}") { toks.push({ k: "sym", v: name === "{" ? "(" : ")" }); continue; }
      toks.push({ k: "cmd", v: name });
      continue;
    }
    if (/[0-9.]/.test(c)) {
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
      if (GREEK[v]) return { n: "var", v: GREEK[v], word: true };
      if (FUNCS[v]) return { n: "fn", v: FUNCS[v] };
      if (OPS[v]) return { n: "op", v };
      return { n: "text", v: v };
    }
    return null;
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
      // postfix ^ and _
      while (peek() && (peek().k === "^" || peek().k === "_")) {
        const k = next().k;
        const g = group();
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
      if (isSimple(node.a)) return inner;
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
      if (e !== null && ORD[e]) return base + " " + ORD[e];
      if (isSimple(node.exp)) return base + " to the power " + say(node.exp);
      return base + " to the power " + say(node.exp) + ", end power";
    }
    case "sub": return say(node.base) + " sub " + say(node.sub);
    default: return "";
  }
}

function sayItems(items) {
  const words = [];
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    // Unary minus at start or after an operator: "negative"
    if (it.n === "op" && it.v === "-" && (i === 0 || (items[i - 1].n === "op" && items[i - 1].v !== "!"))) { words.push("negative"); continue; }
    // implicit multiplication between a number and a variable reads naturally ("2 x"); keep as is
    words.push(say(it));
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
  return String(text).replace(/\$([^$]+)\$/g, (_, m) => " " + speakMath(m) + " ").replace(/\s+/g, " ").trim();
}
