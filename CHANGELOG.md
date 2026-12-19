# Changelog

All work in this repository was created from 19 December 2026 onwards. Times are IST.

## 2026-12-19
- Project started. Paper format and parser, exam engine (status, timer with compensatory time, negative marking), LaTeX-to-speech for exam maths.
- Candidate practice exam: question list, save and next, mark for review, clear, timer warnings, listen mode (device voices), lights-out mode, maths as MathML or plain words, autosave and resume.
- Teacher paper checker: 12 rule-based checks with cited sources, safe automatic fixes, Word (.docx) import, "open as a practice exam".
- Three original sample papers (aptitude, business law basics, a deliberately messy maths paper).
- README, screenshots, licence, CI and Pages workflows.
- Lights-out link now waits for one key press (browsers block speech without one); speech is split into sentence-sized pieces.

## 2026-12-19 (evening): fixes after three AI review passes
- Reviews by three AI personas (accessibility expert, software engineer, hackathon judge) found real bugs; all fixed here.
- Options are now announced with their text ("A) 140 rupees"), and no raw maths code is ever spoken or announced.
- Choosing an option no longer saves it, as in NTA/TCS exams: Save & Next, Save & Mark for review, Mark for review & Next, Clear response.
- Listen mode: typing in number answers is echoed, buttons are spoken, U submits, Y/N in the submit dialog, captions of every spoken line in lights-out mode.
- Storage never breaks the exam (memory fallback with a warning); resume is tied to the exact paper; time-up submits before saving.
- Maths speech: digit grouping (1,00,000), sets, binomials, sums and integrals with limits, log base, mixed numbers, clearer end-of-power and end-of-root phrases.
- "Practise my wrong and skipped questions" after the results.
- Checker: auto-fix no longer changes names ("B. R. Ambedkar"), labels ("triangle ABC") or existing maths; only emphasis words such as NOT are lower-cased; fewer false alarms ("the right to privacy", 24/7); new patterns (Fig. 3, "the following table", Hindi "चित्र", bold words, placeholder alt text such as "image1").
- Checker: per-finding "Fix this line", "Describe this picture" and "Type this maths"; Word equations raise a blocker instead of disappearing; numbered Word lists become lettered options.
- Offline cache: includes every file, caches only good responses, falls back after 4 seconds on a slow network. Deploy now waits for the tests.
- Evaluations: run 1 kept unchanged as the quoted result; current results marked as no longer held-out; a stricter post-hoc maths count added (27/30).
