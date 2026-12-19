// Render question text with maths into DOM nodes.
// mode "mathml": real MathML (screen readers with maths support can explore it).
// mode "words": the same expression as unambiguous plain words.
import temml from "../vendor/temml.mjs";
import { segments } from "./paper.js";
import { speakMath } from "./mathspeech.js";

export function renderInto(el, text, mode = "mathml") {
  el.textContent = "";
  for (const seg of segments(text)) {
    if (seg.t !== undefined) { el.append(document.createTextNode(seg.t)); continue; }
    if (mode === "words") {
      const span = document.createElement("span");
      span.className = "maths-words";
      span.textContent = speakMath(seg.m);
      el.append(span);
      continue;
    }
    const holder = document.createElement("span");
    try {
      temml.render("\\displaystyle " + seg.m, holder, { throwOnError: true });
      const math = holder.querySelector("math");
      // A spoken alternative for screen readers without maths support. Kept as
      // alttext (MathML attribute) so maths-aware readers still get the structure.
      if (math) math.setAttribute("alttext", speakMath(seg.m));
      el.append(...holder.childNodes);
    } catch {
      const span = document.createElement("span");
      span.textContent = speakMath(seg.m);
      el.append(span);
    }
  }
}

export function plainOf(text) {
  return segments(text).map(s => s.t !== undefined ? s.t : speakMath(s.m)).join("");
}
