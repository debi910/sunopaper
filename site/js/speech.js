// Listen mode: the app speaks for itself with the device's own offline voices
// (Web Speech API). For judges and candidates without a screen reader at hand.
// It never sends text anywhere: speechSynthesis runs on the device.
import { speakText } from "./mathspeech.js";

// 1,20,00,000 -> "1 crore 20 lakh"; numbers written with Indian grouping are read the Indian way.
function indianWords(n) {
  const parts = [];
  const crore = Math.floor(n / 1e7), lakh = Math.floor((n % 1e7) / 1e5), rest = n % 1e5;
  if (crore) parts.push(`${crore} crore`);
  if (lakh) parts.push(`${lakh} lakh`);
  if (rest) parts.push(String(rest));
  return parts.join(" ") || "0";
}

function numberWords(raw) {
  if (/^\d{1,2}(?:,\d{2})+,\d{3}$/.test(raw)) return indianWords(Number(raw.replace(/,/g, "")));
  return raw.replace(/,/g, "");
}

const UNITS = [
  [/\bkm\s*\/\s*h(?:r)?\b|\bkmph\b/g, "kilometres per hour"], [/\bm\s*\/\s*s\b/g, "metres per second"],
  [/°\s?C\b/g, " degrees Celsius"], [/°\s?F\b/g, " degrees Fahrenheit"], [/°/g, " degrees"],
  [/(\d)\s?km\b/g, "$1 kilometres"], [/(\d)\s?cm\b/g, "$1 centimetres"], [/(\d)\s?mm\b/g, "$1 millimetres"],
  [/(\d)\s?kg\b/g, "$1 kilograms"], [/(\d)\s?mg\b/g, "$1 milligrams"], [/(\d)\s?ml\b/g, "$1 millilitres"],
  [/(\d)\s?m\b(?!\s*\/)/g, "$1 metres"], [/(\d)\s?g\b/g, "$1 grams"], [/(\d)\s?l\b/g, "$1 litres"],
  [/\bkm\b/g, "kilometres"], [/\bcm\b/g, "centimetres"],
];

const NUM = String.raw`\d{1,3}(?:,\d{2})*,\d{3}|\d{1,3}(?:,\d{3})+|\d+`;

export function normalizeForSpeech(text) {
  let s = speakText(String(text));
  // Money: rupees and dollars, keeping lakh / crore with the number.
  s = s.replace(new RegExp(String.raw`(?:₹|\bRs\.?|\bINR)\s?(${NUM})(\.\d+)?(\s+(?:lakh|crore|thousand|hundred)s?\b)?`, "g"),
    (_, n, dec = "", unit = "") => `${numberWords(n)}${dec}${unit} rupees`);
  s = s.replace(new RegExp(String.raw`\$\s?(${NUM})(\.\d+)?(\s+(?:million|billion|thousand)\b)?`, "g"),
    (_, n, dec = "", unit = "") => `${numberWords(n)}${dec}${unit} dollars`);
  for (const [re, w] of UNITS) s = s.replace(re, w);
  // A pair like (10,20) keeps its comma; grouped numbers lose theirs.
  s = s.replace(/\((\d+),(\d+)\)/g, "($1 comma $2)");
  s = s.replace(new RegExp(String.raw`\b(?:\d{1,2}(?:,\d{2})+,\d{3}|\d{1,3}(?:,\d{3})+)\b`, "g"), (m) => numberWords(m));
  return s.replace(/\s+([?.!,])/g, "$1").replace(/([?.!])\./g, "$1").replace(/\s{2,}/g, " ").trim();
}

export class Voice {
  constructor() {
    this.enabled = false;
    this.rate = 1;
    this.lang = "en-IN";
    this.supported = typeof window !== "undefined" && "speechSynthesis" in window;
    this.voice = null;
    if (this.supported) {
      const pick = () => { this.voice = this.pickVoice(); };
      pick();
      window.speechSynthesis.addEventListener?.("voiceschanged", pick);
    }
  }
  pickVoice() {
    const voices = window.speechSynthesis.getVoices();
    const want = this.lang.toLowerCase();
    return voices.find(v => v.lang.toLowerCase() === want && v.localService)
      || voices.find(v => v.lang.toLowerCase() === want)
      || voices.find(v => v.lang.toLowerCase().startsWith(want.slice(0, 2)) && v.localService)
      || voices.find(v => v.lang.toLowerCase().startsWith(want.slice(0, 2)))
      || voices[0] || null;
  }
  setLang(lang) { this.lang = lang || "en-IN"; if (this.supported) this.voice = this.pickVoice(); }
  stop() { if (this.supported) window.speechSynthesis.cancel(); }
  say(text, { interrupt = true } = {}) {
    if (!this.enabled || !text) return;
    const spoken = normalizeForSpeech(text);
    this.onSay?.(spoken); // on-screen captions, for people who cannot hear the voice
    if (!this.supported) return;
    if (interrupt) window.speechSynthesis.cancel();
    // Speak in sentence-sized pieces: some browsers stop long utterances part-way.
    for (const piece of chunk(spoken)) {
      const u = new SpeechSynthesisUtterance(piece);
      u.rate = this.rate;
      u.lang = this.lang;
      if (this.voice) u.voice = this.voice;
      window.speechSynthesis.speak(u);
    }
  }
}

export function chunk(text, max = 180) {
  const sentences = text.match(/[^.?!]+[.?!]*\s*/g) || [text];
  const out = [];
  let cur = "";
  for (const s of sentences) {
    if ((cur + s).length > max && cur) { out.push(cur.trim()); cur = ""; }
    cur += s;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}
