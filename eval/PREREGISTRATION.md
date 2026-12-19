# Pre-registered evaluations

Written and committed **before** the test sets below were created or run. Times IST, 19 Dec 2026.
Both test sets are written by the project team. They are synthetic, because the rules for this work forbid real learner records and we have no licensed corpus of real exam papers. This is a limitation and is reported with the results.

## E1. Paper checker vs a standard accessibility checker

- **Question:** does SunoPaper's checker find the question-paper problems that make a screen-reader exam unanswerable, better than a standard automated web accessibility checker?
- **Test set:** 40 short paper fragments in `eval/checker-testset.txt` (24 with one known problem each, spread over the problem types, and 16 clean fragments that should raise nothing). Written after this file is committed. Never used to tune the rules: any rule change after the first run is reported as a separate, labelled re-run.
- **Ours:** `checkBlocks()`; a fragment counts as flagged if any finding of severity blocker or warning is raised.
- **Baseline:** axe-core (default WCAG 2.1 A/AA rules) run on the same fragment rendered as HTML (pictures as `<img>` with their alt text, tables as `<table>`); flagged if axe reports any violation.
- **Metrics:** recall on the 24 problem fragments; false-positive rate on the 16 clean fragments; Wilson 95% confidence intervals.
- **Hypothesis / pass bar:** ours recall >= 0.80 with false-positive rate <= 0.15, and ours recall at least 0.40 higher than the baseline.

## E2. Maths read-aloud: are different expressions told apart?

- **Question:** when two different expressions are read aloud, does the listener hear two different things?
- **Test set:** 30 pairs of expressions that are commonly confused when read as plain text (for example $10^5$ vs $105$, $\frac{x+1}{2}$ vs $x+\frac{1}{2}$), in `eval/maths-pairs.txt`. Written after this file is committed.
- **Ours:** `speakMath()`.
- **Baseline:** "plain text reading": the expression with LaTeX commands turned into the characters a typed or OCR'd paper would contain (`\frac{a}{b}` -> `a/b`, `x^2` -> `x2` as on a page where the superscript formatting is lost, `\sqrt{x}` -> `√x`), then spoken with the same number words.
- **Metric:** share of pairs whose spoken strings differ (after lower-casing and removing punctuation); Wilson 95% CI.
- **Hypothesis / pass bar:** ours >= 0.95 of pairs distinct; baseline lower by at least 0.30.
- **Not claimed:** that our wording is the best wording, or how any particular screen reader reads MathML. That needs testing with users.
