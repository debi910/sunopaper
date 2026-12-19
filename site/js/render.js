// Render question text with maths into DOM nodes.
// mode "words" (default): maths is drawn for sighted readers, but screen readers get
//   unambiguous words instead (the drawing is aria-hidden). Works with any screen reader.
// mode "mathml": real MathML is exposed, for screen readers that read and navigate maths
//   (for example NVDA with MathCAT, JAWS, VoiceOver).
import temml from "../vendor/temml.mjs";
import { segments } from "./paper.js";
import { speakMath } from "./mathspeech.js";

// Pictures left in a paper as Markdown are never shown as raw markup.
function pictureText(text) {
  return String(text).replace(/!\[([^\]]*)\]\([^)]*\)/g, (_, alt) => alt.trim() ? `[Picture: ${alt.trim()}]` : "[Picture with no description]");
}

export function renderInto(el, text, mode = "words") {
  el.textContent = "";
  for (const seg of segments(pictureText(text))) {
    if (seg.t !== undefined) { el.append(document.createTextNode(seg.t)); continue; }
    const words = speakMath(seg.m);
    const holder = document.createElement("span");
    let drawn = false;
    try {
      temml.render("\\displaystyle " + seg.m, holder, { throwOnError: true });
      drawn = Boolean(holder.querySelector("math"));
    } catch { drawn = false; }
    if (!drawn) { const s = document.createElement("span"); s.textContent = words; el.append(s); continue; }
    if (mode === "mathml") {
      holder.querySelector("math").setAttribute("alttext", words);
      el.append(...holder.childNodes);
    } else {
      const vis = document.createElement("span");
      vis.setAttribute("aria-hidden", "true");
      vis.append(...holder.childNodes);
      const sr = document.createElement("span");
      sr.className = "sr-only";
      sr.textContent = words;
      el.append(vis, sr);
    }
  }
}

// Plain spoken form of a string with $...$ maths and pictures.
export function plainOf(text) {
  return segments(pictureText(text)).map(s => s.t !== undefined ? s.t : speakMath(s.m)).join("").replace(/\s+/g, " ").trim();
}
