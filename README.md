# SunoPaper

**Rehearse a screen-reader exam before exam day.** A free, offline practice exam for blind and low-vision candidates, built for screen readers such as NVDA, JAWS, Narrator, VoiceOver and TalkBack, or able to speak for itself. (Automated accessibility checks pass; hands-on screen reader testing is listed below.) It comes with a checker that shows a teacher exactly which parts of a question paper will break when read aloud.

*सुनो (suno) means "listen".*

**Live demo:** https://debi910.github.io/sunopaper/ · no sign-up, no key, works on a phone, works offline after the first visit.

**Demo video (2:35, captioned):** https://youtu.be/VuX--UTcyOE

| For a blind candidate | Today | With SunoPaper |
|---|---|---|
| Practising the exam screen | Candidates report there are "no official mock computer-based exams" to practise on ([AccessIndia, Dec 2025](https://www.mail-archive.com/accessindia@accessindia.org.in/msg149181.html)) | A timed practice exam with the question palette, Save & Next, mark for review and negative marking, by keyboard and screen reader or by its own voice |
| Maths | Often a picture or look-alike symbols that a screen reader skips or misreads ([Perkins](https://www.perkins.org/resource/accessibility-of-common-math-worksheet-formats/)) | Read as unambiguous words ("the square root of x, end root, plus 1") or as real MathML |
| Diagrams | Usually no description | The teacher's description is read with the question; the checker blocks pictures with none |
| After the test | A score | Explanations, time per question, and a retry of only the questions missed or skipped |

![The practice exam: question 8 of 8 with a diagram description, four options and the question list showing answered, marked and unvisited questions](docs/img/exam-question.png)

## For judges: try it in 30 seconds

The [home page](https://debi910.github.io/sunopaper/) has a live demo you can use right there: answer two questions, turn the lights out, or switch to the teacher tab and watch the checker work as you type.

1. Open the [lights-out demo](https://debi910.github.io/sunopaper/exam.html?paper=aptitude-1&lights=1&listen=1&autostart=1). Turn your sound on.
2. Press Enter once (browsers only allow speech after a key press). The screen goes black and the page reads question 1 aloud. Press **3** to choose option C, then **Enter** to save and go on (as in the real exam, a choice counts only once saved). **R** repeats, **S** gives a summary, **T** the time left, **L** turns the lights back on.
3. Then open the [paper checker](https://debi910.github.io/sunopaper/check.html), choose **Load a messy sample paper**, then **Apply safe automatic fixes**. Use **Describe this picture** and **Fix this line** on the remaining blockers until the report says 0 blockers, then **Open as a practice exam**.

To run everything locally (Node 22 and Google Chrome):

```
git clone https://github.com/debi910/sunopaper && cd sunopaper
npm ci
npm test            # 34 unit tests
npm run test:e2e    # 9 browser tests: keyboard-only exam, listen mode, resume, teacher flow, hand fixes, Word equations, tables, home demo, axe + phone width
npm run eval        # pre-registered evaluations, writes eval/RESULTS.md
npm run serve       # http://127.0.0.1:8080/
```

Expected: `# pass 34` and `# pass 9`, and both evaluations print **PASS**.

## The problem

Blind candidates in India are winning the right to sit exams with a screen reader instead of a scribe. On 17 December 2026 the Kerala High Court ordered that a blind law student may write his Company Secretary exam with NVDA ([LawTrend](https://lawtrend.in/visually-impaired-student-can-take-cs-exam-using-screen-reading-software-instead-of-scribe-kerala-high-court)). The All India Bar Examination now offers NVDA or JAWS with an accessible paper ([notice, 17 Nov 2025](https://www.allindiabarexamination.com/img/Notification%20for%20Blind%20&%20Low%20Vision_V_1.1.pdf)). UPSC told the Supreme Court that "the proper infrastructure is not yet available" and named accessible question formatting as an open problem ([Verdictum, 31 Oct 2025](https://www.verdictum.in/court-updates/supreme-court/upsc-tells-supreme-court-that-it-will-introduce-screen-reader-software-for-visually-impaired-candidates-in-exams-1596412)).

But a right is not the same as being ready:

- In a survey of visually impaired candidates in Indian computer-based tests, 58.6% rated the interface 2 out of 5 or worse, and only 27.3% of scribe users said the scribe improved their performance ([Patel, Karkare and Raheja, IIT Kanpur, 2021](https://pdfs.semanticscholar.org/85f3/a6160d8114c361752208fe8e597d8a83b83e.pdf)).
- Blind candidates point out there are "no official mock computer-based exams", and that maths needs MathML ([AccessIndia list, Dec 2025](https://www.mail-archive.com/accessindia@accessindia.org.in/msg149181.html)).
- Question papers are full of things a screen reader cannot use: pictures with no description, maths typed as symbols or pasted as images, "the shaded part", blanks made of underscores ([Perkins](https://www.perkins.org/resource/accessibility-of-common-math-worksheet-formats/), [NPR, Apr 2026](https://www.npr.org/2026/04/06/nx-s1-5720191/digital-accessibility-college-education-disability)).

## What it does

**For candidates: a practice exam built to be heard.**
- Modelled on the layout of Indian computer-based tests (NTA and TCS-style; not a copy of any vendor's screen): question list with not visited, not answered, answered, marked for review, and answered and marked; Save & Next; Save & Mark for review; Mark for review & Next; Clear response; Submit with a summary; negative marking; numeric-entry questions. As in those exams, choosing an option does not save it until you press Save.
- Compensatory time (20 minutes per hour, as in the 2022 Ministry of Social Justice guidelines), with spoken warnings at half time, 10, 5 and 1 minute, never a ticking announcement every second.
- Maths as real MathML for screen readers that read maths, or as unambiguous plain words ("the fraction with numerator x plus 1 and denominator 2, end fraction") for those that do not.
- Diagram descriptions written by the teacher, shown and read with the question.
- Data tables (pipe tables in the paper) shown as real tables and read row by row with their column names; rupees, lakh and crore, and common units read out in words.
- **Listen mode** speaks the page with the device's own offline voices, with single-key commands. **Lights-out mode** blacks out the screen so sighted teachers, parents and judges can feel the task.
- Autosave and resume, so a crashed screen reader or a reload does not lose the attempt.
- A results review with explanations, a practice report (time spent per question), and **Practise my wrong and skipped questions**, which builds a short new test from them.

**For teachers: a paper checker.**
- Paste a paper or open a Word file. Thirteen fixed rules find what a screen reader will misread or skip. Each finding says why, how to fix it, and which source the rule is based on.
- Safe automatic fixes convert look-alike maths symbols, fractions and powers to maths, lower-case emphasis words such as NOT and EXCEPT, turn underscore blanks into the word "blank", and split options squeezed onto one line. They leave names ("B. R. Ambedkar"), labels ("triangle ABC") and existing maths alone, and never write a picture description: only a person who can see the picture should.
- Every finding has its own button: **Fix this line**, **Describe this picture** (adds a `Diagram:` line) or **Type this maths**.
- Word files: equations made with Word's equation tool cannot be imported, so the checker raises a blocker that says how many there are, instead of losing them silently.
- One click turns the checked paper into a practice exam.

![The paper checker report on a messy maths paper: blockers for a picture with no description and an instruction that depends on position, warnings for look-alike maths symbols](docs/img/checker.png)

## Results

From `npm run eval`. The plan and pass bars were committed in [eval/PREREGISTRATION.md](eval/PREREGISTRATION.md) before the test sets. Both were written by us on the same day, so this guards against moving the pass bar, not against writing easy tests.

The result we quote is **run 1**, kept unchanged in [eval/RESULTS-run1.md](eval/RESULTS-run1.md):

| Test | SunoPaper | Simple baseline |
|---|---|---|
| E1. Problems in 24 paper fragments found by the checker | **96%** (23/24, 95% CI 80–99%) | axe-core, a standard web accessibility checker: 17% (4/24) |
| E1. Clean fragments wrongly flagged | 0/16 | 0/16 |
| E2. Pairs of easily confused maths expressions that sound different when read aloud | **100%** (30/30, 95% CI 89–100%) | Plain-text reading: 27% (8/30) |

Honest notes:
- Run 1 missed "Choose the word in bold". We later added a rule for it, so newer runs ([eval/RESULTS.md](eval/RESULTS.md), 24/24) are not a held-out test.
- In 5 of the 30 maths pairs in run 1, the only difference was a closing phrase such as "end root" (for example, the square root of x+1 versus the square root of x, plus 1). Ignoring those phrases, run 1 tells apart 25/30 pairs; the current code, 27/30. This stricter count was added after run 1 and was not pre-registered.
- Neither test involved a blind listener.

## Where it stops

- Practice and classroom tests only. It is **not** a secure exam system and does no proctoring.
- It never invents a description for a picture.
- Written answers are not marked automatically.
- Equations made with Word's equation tool are flagged, not imported: retype them as `$...$`.
- No accounts, no server, no personal data. Papers and attempts stay in the browser's local storage.
- **Not yet tested with blind candidates.** Automated checks cover keyboard-only use, listen mode and axe-core; hands-on screen reader results are added below as they are run. Our test sets are synthetic and written by us.

## Related work

Audio and screen-reader exam tools for blind candidates already exist. We searched GitHub on 20 December 2026; these are the closest we found:

- [VoiceExam NG](https://github.com/charlesmiz/Accessible-Examination-System) (December 2026): an offline audio exam station for blind university candidates in Nigeria, with a lecturer studio that imports Word files and flags maths symbols for pronunciation. Multiple-choice and true/false questions, read by its own voice.
- [Better-Exam](https://github.com/Azure-AI/Better-Exam) (2021) and [ExamPal](https://github.com/Vijay-V-Repo/ExamPal) (2021): an exam hosting service and a voice-controlled exam system for visually impaired users.
- [Accessible Exam Software for Blind Students](https://github.com/SuyashS13/Accessible-Exam-Software-for-Blind-Students) (2024) and [Visually Impaired Exam Assistant](https://github.com/nathnaeltk/visually-impaired-exam-assistant) (2024): voice-based quiz and exam apps.

SunoPaper does not claim to be the first. What it focuses on: rehearsing the Indian computer-based exam layout (palette, Save & Next, mark for review, negative marking) with the candidate's own screen reader, maths read as MathML or unambiguous words, numeric-answer questions, and a teacher-side checker that finds and fixes the parts of a paper that break when read aloud.

## Real, test-mode, synthetic

| Part | Status |
|---|---|
| Exam engine, timer, scoring, negative marking, palette | REAL (runs in the browser) |
| MathML rendering (Temml) and maths-to-words | REAL |
| Listen mode voices | REAL (the device's own speech synthesis) |
| Word import (mammoth.js) | REAL |
| Paper checker rules | REAL, rule-based, no AI |
| Sample papers | SYNTHETIC: original questions written for this project |
| Evaluation test sets | SYNTHETIC: written by the team |
| Testing with blind candidates | NOT DONE |

## How it is built

Plain HTML, CSS and JavaScript modules with no build step and no framework. A service worker keeps it working offline. The exam logic (`site/js/engine.js`), paper format (`paper.js`), maths-to-words (`mathspeech.js`) and checker rules (`checker.js`) are plain functions with unit tests; the screens are tested in a real browser with Playwright and axe-core.

No AI model runs in the app. Every number on screen comes from `engine.js`, and the browser tests check that the score on screen equals the engine's score.

### Paper format

```
Title: Quantitative aptitude, practice set 1
Minutes: 15
Negative: 0.25

Q [MCQ] [2]
What is the value of $\frac{3}{4} \times \frac{8}{9}$?
A) $\frac{2}{3}$ *
B) $\frac{11}{13}$
Explanation: Multiply the numerators and the denominators.

Q [NUM] [2]
If $x^2 = 196$ and $x$ is positive, what is $x$?
Answer: 14
```

Pictures are described with a `Diagram:` line. Question types: `MCQ`, `NUM`, `TEXT`.

## Accessibility testing

| Check | Result |
|---|---|
| axe-core (WCAG 2.1 A and AA plus best practice) on home, start, question, submit dialog, results, checker | 0 violations (automated, in CI) |
| Whole exam with keyboard only | Passes (automated, in CI) |
| Listen mode speaks question, options, maths in words, diagram description, summary, time | Passes (automated, speech recorded in CI) |
| 360 px phone width, no horizontal scrolling | Passes (automated, in CI) |
| NVDA on Windows, Narrator, TalkBack on Android | Manual test script below; results added as they are run |

Manual script: start the aptitude paper with the screen reader on and listen mode off; reach question 2 by heading navigation; read the fraction; answer with arrow keys; mark for review; open question 8 from the question list; read the diagram description; submit; read the result. Record pass or fail for each step.

## Data sources and licences

- No learner data is used. All questions are original.
- Facts quoted in the app and this README link to their sources above.
- Temml, MIT licence (`site/vendor/TEMML-LICENSE.txt`). mammoth.js, BSD-2-Clause (`site/vendor/MAMMOTH-LICENSE.txt`). Fonts: Atkinson Hyperlegible Next and Mono (Braille Institute, designed for low-vision readers) and Instrument Serif, all SIL Open Font License (`site/fonts/`). axe-core (MPL-2.0) and Playwright (Apache-2.0) are used only in tests.

## Credits

Designed and directed by Debi. Code, research summaries and drafts written with Claude (Anthropic) as an AI assistant. See [CHANGELOG.md](CHANGELOG.md) for what was built and when.

## Licence

MIT
