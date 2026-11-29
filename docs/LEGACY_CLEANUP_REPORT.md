# Legacy seed cleanup — report

## What was NOT possible
The cleanup of **your PostgreSQL database could not be performed or observed here**: I only had the source archives, not
your database or its credentials. So this report cannot list the records actually deleted from your database. Instead:

1. The removed seed system is fully identified by a **fingerprint** (`prisma/legacy/legacy-seed-fingerprint.json`):
   4 subjects, 122 topics, 4 exams, 192 questions (checksum identical to the old `_manifest.json`), plus the 4 old demo
   subject ids documented in the previous README (`sub-math`, `sub-history`, `sub-programming`, `sub-english`).
2. `npm run legacy:cleanup` is a **dry-run by default** and prints exactly which rows of *your* database fall in which class.
   Run it, read it, and keep its output as the real "removed records" report (`--report=cleanup-report.json` writes the ids).

## Classification rules (why a record is considered legacy)
| Class | Rule | Why reliable |
|---|---|---|
| Current subjects (kept) | ids `s-history`, `s-business-communication`, `s-artificial-intelligence`, `s-introduction-to-programming` | shared with Notes |
| LEGACY_DEMO | subject id in the documented demo list, and every Topic/Exam/Question belonging to it | ids are from the project's own README; ownership by foreign key |
| Question bank | row id in the fingerprint | exact id match, not name matching |
| UNKNOWN | everything else | never deleted by default; reported |

No application code path ever let a user create Subject/Topic/Exam/Question rows (users only had notes, in the browser),
so rows of these tables came from seeds. Rows that match no known seed are still **not** deleted automatically.

## Verified on a simulated database (PostgreSQL, throw-away `uniprep_test`)
Setup: existing migrations + the real old seed (4/122/4/192/768) + simulated leftovers (4 demo subjects with 8 topics,
24 questions, 96 options, 1 exam; an unrelated subject `custom-physics`; a stale topic under `s-history`; 2 personal notes,
one pointing at a legacy subject) + the full notes import.

| Run | Result |
|---|---|
| `--execute` without `--confirm-db` | refused, nothing changed |
| dry-run | listed 4 legacy subjects / 8 topics / 24 questions / 96 options / 1 exam; kept the rest |
| `--execute --confirm-db` (default scope) | deleted exactly those; question bank 192/768, `custom-physics`, the stale topic, 442 imported notes, 130 flags and both personal notes survived (the personal note only lost its link to the deleted subject) |
| second run | `WOULD DELETE … 0` |
| clone, `--scope=demo,question-bank --include-unknown` | question bank removed (217 q / 864 options / 131 topics); unknown subject's topic kept; notes intact |

Raw output of the default run: `docs/cleanup-simulation.json`.

## Decision needed from you
The quiz/exam question bank is **not** deleted by default, because Test ishlash / Imtihon rejimi depend on it and the task did
not ask to remove those features. If you consider it "old seed data", dry-run and then add `--scope=demo,question-bank`.
