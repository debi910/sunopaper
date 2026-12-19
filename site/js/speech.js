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
    const u = new SpeechSynthesisUtterance(normalizeForSpeech(text));
    u.rate = this.rate;
    u.lang = this.lang;
    if (this.voice) u.voice = this.voice;
    window.speechSynthesis.speak(u);
  }
}
