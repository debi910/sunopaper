// Listen mode: the app speaks for itself with the device's own offline voices
// (Web Speech API). For judges and candidates without a screen reader at hand.
// It never sends text anywhere: speechSynthesis runs on the device.
import { speakText } from "./mathspeech.js";

export function normalizeForSpeech(text) {
  return speakText(String(text))
    .replace(/₹\s?([\d,]+(?:\.\d+)?)/g, (_, n) => n.replace(/,/g, "") + " rupees")
    .replace(/\bkm\b/g, "kilometres").replace(/\bcm\b/g, "centimetres")
    .replace(/(\d),(\d{3})/g, "$1$2");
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
    if (!this.enabled || !this.supported || !text) return;
    if (interrupt) window.speechSynthesis.cancel();
    // Speak in sentence-sized pieces: some browsers stop long utterances part-way.
    for (const piece of chunk(normalizeForSpeech(text))) {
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
