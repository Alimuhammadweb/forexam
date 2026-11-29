# UniPrep

University exam preparation: topic quizzes, practice tests and timed exam simulations.
Next.js (App Router) · React · TypeScript · Tailwind CSS 4 · Lucide · PostgreSQL · Prisma 7.

## Setup
```bash
docker compose up -d            # or create a dedicated PostgreSQL 14+ database for UniPrep
cp .env.example .env            # edit DATABASE_URL (Windows: Copy-Item .env.example .env)
npm install                     # also runs `prisma generate`
npm run db:target               # verify host / database / schema (no connection)
npm run db:deploy               # applies prisma/migrations
npm run notes:import -- --confirm-db=uniprep   # imports the study notes (idempotent, safe to re-run)
npm run dev                     # http://localhost:3000
```
**Read `README_IMPORT.md` before touching an existing database** — backup, dry-run cleanup of old seed records, import.
Production: `npm run build && npm start`.

## Application
Dark-only, Uzbek (Latin) interface. Pages: Bosh sahifa, Test ishlash, Imtihon rejimi, Natijalarim, **Qaydlar**.

## Notes (PostgreSQL)
Study notes live in PostgreSQL: `Subject → NoteTopic → NoteSubtopic → Note` (+ `NoteFlag` for the verification list).
Source: `prisma/notes-data/UniPrep_Study_Notes.json` (4 subjects, 42 topics, 167 subtopics, 442 notes).
Notes can be browsed by subject/topic, read chapter by chapter, searched (title + content), filtered by importance
(MUST MEMORIZE / IMPORTANT / UNDERSTAND), sorted, and students can create/edit/delete **personal** notes (Markdown).
Imported notes are read-only (enforced by the API). Quality control: `docs/VERIFICATION_STATUS.md`, `npm run notes:qa`.

## Quiz / exam question bank
The quiz and exam pages read `Question`/`Exam` rows that are already in the database. The old seed that created them
(`prisma/seed.ts`, `prisma/data`) was removed; the original files remain in `prisma/source-question-bank/`.
See `README_IMPORT.md` §5–6 for what the legacy cleanup does and does not delete.

## Scripts
`db:target`, `db:inspect` (read-only), `db:status`, `db:deploy`, `db:generate`, `prisma:validate`, `typecheck`,
`notes:validate`, `notes:import`, `notes:qa`, `legacy:cleanup` (dry-run by default), `test:notes`, `test:notes:db`.

## Answer security
Quiz/exam question endpoints never include correctness or explanations; option ids are opaque hashes.
Answers are graded on the server (`POST /api/quiz/check`, `POST /api/exams/:id/submit`).
Exam answers are only revealed after submission.

## Local progress
No accounts. Quiz/exam history, completed questions, study time and the unfinished quiz live in
`localStorage` (key `uniprep:progress:v1`), validated on load so corrupted data can't crash the app. (Notes are no longer stored in the browser; old browser notes can be moved to the database from the Notes page.)

## API
`GET /api/subjects` · `GET /api/topics?subjectId=` · `GET /api/quiz/questions?topicId|subjectId&difficulty&count` ·
`POST /api/quiz/check` · `GET /api/exams` · `GET /api/exams/:id/questions?count=` · `POST /api/exams/:id/submit`
`GET|POST /api/notes` · `GET|PATCH|DELETE /api/notes/:id` (PATCH/DELETE only for personal notes) · `GET /api/notes/tree` ·
`GET /api/notes/topic/:topicId` · `GET /api/notes/flags` · `POST /api/notes/import-local`
