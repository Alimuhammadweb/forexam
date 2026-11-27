# UniPrep — Safe question-bank import (Windows / PowerShell)

This guide imports **4 subjects, 122 topics, 4 exams, 192 questions and 768 answer options** into PostgreSQL
without touching anything that does not belong to UniPrep.

> **Golden rule:** UniPrep must use its **own** PostgreSQL database. If `DATABASE_URL` ever pointed at another
> project's database, do **not** reuse it. Step 2 shows how to create a clean one.

Commands are grouped by risk:

| Group | Meaning |
|---|---|
| 🟢 **Safe / read-only** | Never writes to any database. Run any time. |
| 🟡 **Changes the schema** | Creates/alters UniPrep tables. Run only after Steps 1–3. |
| 🟠 **Inserts data** | Upserts the question bank. Run only after Steps 1–4 and a backup. |
| 🔴 **Never run** | Destructive. Not needed, not allowed here. |

All commands are run from the project root (the folder that contains `package.json`).

---

## Step 1 — Verify `DATABASE_URL`  🟢

```powershell
# Show the file (check the database name at the end of the URL)
Get-Content .env

# Print host / database / schema / user — password is hidden, NO connection is made
npm run db:target
```

Expected (example):

```
Host:     localhost:5432  (local machine)
Database: uniprep
Schema:   public
```

If the database name is not `uniprep` (or another name you created **only for UniPrep**), stop and fix `.env`.

## Step 2 — Verify the target database  🟢 (and, if needed, create a fresh one 🟡)

Read-only inspection (connects, but runs only `SELECT` inside a `READ ONLY` transaction):

```powershell
npm run db:inspect
```

Read the **Verdict** at the end:

* `✔ Nothing unrelated to UniPrep was found` → continue.
* `✖ This database contains objects that do not belong to UniPrep` → it is another project's database.
  **Do not continue.** Create a separate one:

```powershell
# 🟡 creates a NEW empty database; it does not touch existing ones
# (psql ships with PostgreSQL; adjust the path/version if psql is not on PATH)
psql -U postgres -h localhost -c "CREATE DATABASE uniprep;"
```

Or with Docker (uses the bundled `docker-compose.yml`, database `uniprep`):

```powershell
docker compose up -d
```

Then set `.env`:

```
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/uniprep?schema=public"
```

and repeat Steps 1–2 until the verdict is clean.

> Extra safety net: the seed itself also refuses to run if it finds foreign tables or foreign Prisma
> migrations, and it refuses to run without `--confirm-db=<database name>`.

## Step 3 — Create a backup  🟢

A backup is read-only for the database. Do this even for an empty database — it proves the target is reachable.

```powershell
# Adjust user / database name. You will be asked for the password.
$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
pg_dump -U postgres -h localhost -d uniprep -F c -f "uniprep-backup-$stamp.dump"

# Confirm the file exists and is not empty
Get-Item "uniprep-backup-$stamp.dump" | Select-Object Name, Length
```

To restore later (only if something went wrong): `pg_restore -U postgres -h localhost -d uniprep_restore_test "uniprep-backup-<stamp>.dump"` into a **new** database.

## Step 4 — Check migration status  🟢

```powershell
npm run db:status
```

* Fresh database: lists `20260101000000_init` and `20261127000000_add_question_source_metadata` as **not yet applied**.
* If Prisma reports *“The database schema is not empty”* (P3005) or migrations you do not recognise, you are on the
  wrong database → go back to Step 2.

## Step 5 — Apply the migrations  🟡

```powershell
npm run db:deploy        # = prisma migrate deploy
```

What it does: creates the UniPrep tables and adds the optional columns
(`code`, `sourceLevel`, `sourceTopic`, `sourceFile`, `verificationStatus`, `discrepancyNote`, `supplementary`, `language`)
to `Question`. The second migration is purely additive (`ADD COLUMN` with NULL/defaults).

Then re-check:

```powershell
npm run db:status        # 🟢 should say: Database schema is up to date!
```

## Step 6 — Generate Prisma Client  🟢

```powershell
npm run db:generate
```

(`npm install` and `npm run build` also do this automatically.)

## Step 7 — Validate the question bank (no database)  🟢

```powershell
npm run prisma:validate   # schema.prisma is valid
npm run bank:verify       # compares prisma/data with the ORIGINAL files, field by field
npm run db:validate       # seed validation + statistics, opens NO database connection
```

`db:validate` must print:

```
Subjects 4 · Topics 122 · Exams 4 · Questions 192 · Options 768
EASY 43 · MEDIUM 47 · HARD 102   Python code snippets 66 · Discrepancy notes 3 · Exam questions 31
```

## Step 8 — Run the seed  🟠

Only after Steps 1–7 are clean and the backup from Step 3 exists:

```powershell
npm run db:seed -- --confirm-db=uniprep
```

`--confirm-db` must equal the database name from Step 1, otherwise the seed stops without writing anything.

Properties of the seed:

* validates all data first, then runs a preflight (tables exist, migration applied, no foreign tables, no id/slug conflicts);
* **idempotent** — stable ids, `upsert`; run it twice and the data is identical;
* one **transaction per subject**; connection always closed in `finally`;
* never deletes subjects, topics, exams or questions; the only rows ever removed are answer options of a question being
  updated that are no longer part of that question;
* does not overwrite a subject's icon/colour/description or an exam's description/duration if you changed them in the DB;
* prints created/updated counts and runs a post-import verification.

## Step 9 — Verify the imported records  🟢

```powershell
npm run db:inspect
```

or directly in SQL:

```powershell
@'
SELECT (SELECT count(*) FROM "Subject") AS subjects, (SELECT count(*) FROM "Topic") AS topics,
       (SELECT count(*) FROM "Exam") AS exams, (SELECT count(*) FROM "Question") AS questions,
       (SELECT count(*) FROM "AnswerOption") AS options,
       (SELECT count(*) FROM "Question" WHERE code IS NOT NULL) AS code_snippets,
       (SELECT count(*) FROM "Question" WHERE "discrepancyNote" IS NOT NULL) AS notes,
       (SELECT count(*) FROM "Question" WHERE "examId" IS NOT NULL) AS exam_questions;
'@ | psql -U postgres -h localhost -d uniprep
```

Expected: `4 | 122 | 4 | 192 | 768 | 66 | 3 | 31`.

(The `@' … '@ | psql` form is a PowerShell here-string; it avoids quote-escaping problems.)

Then start the app:

```powershell
npm run dev        # http://localhost:3000
```

---

## How exam questions are treated

The 31 `final_exam` questions belong to their subject's exam (`Question.examId`) and exist **once** (no copies).
They are reserved for **Imtihon rejimi** and are excluded from ordinary topic quizzes (`QUIZ_POOL` in `src/lib/queries.ts`),
and the quiz answer-check endpoint refuses to grade them. Topics that only contain exam questions show “Faqat imtihonda”.
Their `sourceLevel` stays `final_exam`; `expert` questions keep `sourceLevel = expert` and use difficulty `HARD`.

## Sample data from the original project

The old demo questions (`prisma/data/applied-math`, …) were removed from the repository. If a database was previously seeded
with them, those rows are **not** deleted by the new seed. The app also ignores local progress that belongs to subjects which
are not in the database. If you want to remove the old demo subjects from a database, do it deliberately, after a backup, e.g.:

```powershell
# 🟠 OPTIONAL and DESTRUCTIVE for the listed demo rows only. Review the SELECT first.
@'
SELECT id, name FROM "Subject" WHERE id IN ('sub-math','sub-history','sub-programming','sub-english');
'@ | psql -U postgres -h localhost -d uniprep
```

---

## 🔴 Commands that must NEVER be run in this situation

```powershell
npx prisma migrate reset              # drops and recreates the database
npx prisma db push --force-reset      # wipes data to match the schema
npx prisma db pull                    # rewrites schema.prisma from whatever database DATABASE_URL points to
npx prisma migrate resolve --applied <name>   # would mark unrelated/foreign migrations as applied
npx prisma migrate dev                # on a non-empty foreign DB it proposes a reset
npm run db:seed -- --allow-foreign-tables     # bypasses the "another project's database" protection
DROP DATABASE / DROP TABLE / TRUNCATE ...     # any manual destructive SQL
```
