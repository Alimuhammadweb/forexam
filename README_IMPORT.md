# UniPrep — Study notes import and legacy cleanup (Windows / PowerShell)

This guide puts the **study notes** (4 subjects · 42 topics · 167 subtopics · **442 notes** · 130 verification items)
into your **existing** PostgreSQL database, and removes the leftovers of the old seed system safely.
Nothing here resets, truncates or recreates the database.

> **Golden rule:** UniPrep must use its **own** database. If `DATABASE_URL` points at another project's database, stop.

| Group | Meaning |
|---|---|
| 🟢 Safe / read-only | Never writes. Run any time. |
| 🟡 Changes the schema | Adds the Notes tables (purely additive migration). |
| 🟠 Writes data | Imports notes (idempotent). |
| 🔴 Deletes data | Legacy cleanup. **Dry-run first**, needs `--execute --confirm-db=…`. |
| ⛔ Never run | `prisma migrate reset`, `prisma db push`, `TRUNCATE`, `DROP DATABASE`. |

Run everything from the project root.

## 1. Check the target  🟢
```powershell
npm run db:target      # host / database / schema, password hidden, no connection
npm run db:inspect     # read-only; the Verdict must say nothing unrelated was found
```

## 2. Back up  🟢
```powershell
$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
pg_dump -U postgres -h localhost -d uniprep -F c -f "uniprep-backup-$stamp.dump"
Get-Item "uniprep-backup-$stamp.dump" | Select-Object Name, Length
```

## 3. Apply the migration  🟡
```powershell
npm install
npm run db:status      # should list 20261129000000_add_notes_module as not applied
npm run db:deploy      # prisma migrate deploy — adds enums + 4 tables, touches no existing table
npm run db:status      # "Database schema is up to date!"
```

## 4. Validate the notes archive (no database)  🟢
```powershell
npm run prisma:validate
npm run notes:validate   # 4 subjects, 42 topics, 167 subtopics, 442 notes, 130 verification items
npm run notes:qa         # executes all 131 Python examples + re-checks the code claims (needs python3)
```

## 5. Legacy cleanup — DRY-RUN first  🟢
```powershell
npm run legacy:cleanup
```
It prints every subject in your database with a class, and exactly which rows would be deleted:

| Class | What | Deleted by default? |
|---|---|---|
| `CURRENT` | the 4 course subjects (`s-history`, …) — shared with Notes | never |
| `LEGACY_DEMO` | old demo subjects `sub-math`, `sub-history`, `sub-programming`, `sub-english` + their topics, exams, questions, options | **yes** |
| question bank | the quiz/exam bank from the removed seed (ids in `prisma/legacy/legacy-seed-fingerprint.json`) | **no** — only with `--scope=demo,question-bank` |
| `UNKNOWN` | anything else (other subjects, topics/questions not in the fingerprint) | **no** — reported only (`--include-unknown` for unknown rows under the 4 current subjects) |

Read the output. If anything surprises you, stop and ask — nothing has been changed yet.

## 6. Legacy cleanup — execute  🔴
Only after the backup and a dry-run you agree with:
```powershell
npm run legacy:cleanup -- --execute --confirm-db=uniprep --report=cleanup-report.json
```
A **remote** database additionally requires `--i-have-a-backup`. Everything runs in one transaction with guards
(aborts if a record that is kept still depends on a record that would be deleted). Personal notes are never deleted.

> **Decision for you:** the quiz/exam question bank (122 topics, 192 questions) is *not* in the default scope, because
> “Test ishlash” and “Imtihon rejimi” still use it. If you want it gone too:
> `npm run legacy:cleanup -- --execute --confirm-db=uniprep --scope=demo,question-bank` (dry-run it first).

## 7. Import the notes  🟠
```powershell
npm run notes:import -- --confirm-db=uniprep --report=docs/IMPORT_REPORT.md
```
* Validates the archive before connecting; refuses without `--confirm-db`, and on databases with foreign tables.
* **Idempotent**: stable ids; unchanged rows are not written. Run it twice → second run says `created 0 · updated 0`.
* Updates changed imported notes; removes imported notes/subtopics/topics that disappeared from the archive
  (`--no-prune` to keep them). It never touches personal notes, quiz tables, or icon/colour of subjects.
* Sets the `name` of the 4 course subjects to the official names (O‘zbekistonning eng yangi tarixi, …).

If it stops with *“Subject slug … is used by …”*, run step 5–6 first (a legacy subject occupies the slug).

## 8. Start
```powershell
npm run dev       # http://localhost:3000/notes
```
Students who had personal notes in the browser (old `localStorage`) see a banner “Bazaga ko‘chirish”; one click copies them
into PostgreSQL (idempotent, the browser copy is not deleted).

## How the notes are organised
`Subject → NoteTopic (chapter) → NoteSubtopic → Note`. Granularity: each Python concept = one note; each table = one note;
plain facts and dates of a subtopic = one note per importance level. Importance (`MUST MEMORIZE` / `IMPORTANT` / `UNDERSTAND`)
is the archive's own classification. The 130 verification items are **not** notes: they are `NoteFlag` rows shown under their
subtopic (see `docs/VERIFICATION_STATUS.md`). Source references are kept per note.

## Tests
```powershell
npm run test:notes        # pure unit tests, no database
# full stack, needs a THROWAWAY database whose name ends in _test (the test refuses anything else):
#   deploy + import into it, build, `npx next start -p 3100`, then:
npm run test:notes:db
```
