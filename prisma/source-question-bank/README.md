# University Final Exam Question Bank

Multiple-choice questions (Uzbek) generated from the lecture materials in `forexam.zip`.

## Structure
`<SUBJECT>/<LEVEL>.json` – 4 subjects × 5 levels (EASY, MEDIUM, HARD, EXPERT, FINAL_EXAM). `SUMMARY.json` has counts. `SOURCE_ANALYSIS/` documents the inputs, `VERIFICATION/` documents how each answer was checked.

## Question schema
```json
{"id":"PROG-EASY-0001","subject":"...","topic":"...","difficulty":"easy","language":"uz",
 "question":"...","code":"python source or null","options":{"A":"","B":"","C":"","D":""},
 "correct_answer":"B","explanation":"...","source":{"file":"...","topic":"..."},
 "verification_status":"verified_code_executed | verified_against_lecture_text",
 "supplementary":false,"discrepancy_note":"(optional)"}
```
- For code questions render `code` in a monospace block under `question`; multi-line options contain `\n`.
- Import tip: IDs are stable and sortable; options are already shuffled (correct letter is balanced).

## Totals
192 questions: {'History': 39, 'Business Communication Skills': 41, 'Artificial Intelligence': 42, 'Introduction to Programming (Python)': 70}; by level {'easy': 43, 'medium': 47, 'hard': 38, 'expert': 33, 'final_exam': 31}.

Read `SOURCE_ANALYSIS/analysis_report.md` and `VERIFICATION/quality_report.md` for limitations before using this as an official exam source.
