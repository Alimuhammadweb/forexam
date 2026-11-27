# Quality report

## Automated checks (all passed at build time)
- Unique IDs; exactly 4 distinct options; one correct letter in A–D; explanation, difficulty, subject, source file and source topic present on every question.
- No duplicate question texts/code. All JSON valid UTF-8, no empty files.
- **Fact questions (126)**: every fact is tied to evidence fragments that were found verbatim (normalised) in the cited source file's extracted text.
- **Code questions (66)**: the correct option is the *actual output* (or exception class) obtained by running the code with the Python interpreter; every distractor differs from it.
- Correct-answer letters are balanced across A–D (see SUMMARY.json).

## What "verified" means here – and what it does not
- "verified_against_lecture_text" = the answer agrees with the lecture's own wording. It is **not** an independent proof that the lecture is right.
- External web verification was **limited**: only the Tashkent-1865 date was checked online (sources disagree, so no day is asked). Other history/AI/business facts were not independently checked outside the lectures.
- 3 questions carry a `discrepancy_note`.

## Known weaknesses
- Difficulty: History/Business/AI lecture content is mostly factual. Levels 4–5 are built from chronology, exclusion ("which is wrong"), calculation, scenario and multi-topic questions, but they are still partly recall-based. Python levels 4–5 are genuine code-tracing/debugging.
- Answer-length tell: after rewriting weak distractors, 34 of 192 questions still have a correct option that is clearly the longest (mostly sequence/ordering questions).
- Originality check against the supplied 300-question AI PDF (5-word overlap > 30 %): no AI question flagged.
- Python questions reuse code patterns that appear in the lecture exercises (e.g. the final-exam examples); they are converted to multiple-choice with computed outputs.
- Level counts are small for some levels; none were padded.
