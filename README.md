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
npm run db:seed -- --confirm-db=uniprep   # imports prisma/data (safe to re-run)
npm run dev                     # http://localhost:3000
```
**Read `README_IMPORT.md` before importing** - it contains the full, safe, step-by-step workflow (backup, checks, PowerShell commands).
Production: `npm run build && npm start`.

## Application
Dark-only, Uzbek (Latin) interface. Pages: Bosh sahifa, Test ishlash, Imtihon rejimi, Natijalarim, Qaydlar (personal notes in localStorage).

## Question bank
Original files: `prisma/source-question-bank/`. Converted seed data: `prisma/data/` (`npm run bank:build`).
192 questions in 4 subjects; Python code is stored in `Question.code`, original difficulty in `sourceLevel`,
editorial notes in `discrepancyNote`. `npm run bank:verify` proves that nothing was altered or lost.
Final-exam questions belong to the subject's exam and are excluded from ordinary quizzes.

## Scripts
`db:target`, `db:inspect` (read-only), `db:status`, `db:deploy`, `db:validate`, `db:seed`, `bank:build`, `bank:verify`,
`prisma:validate`, `typecheck`, `test:notes`.

## Answer security
Quiz/exam question endpoints never include correctness or explanations; option ids are opaque hashes.
Answers are graded on the server (`POST /api/quiz/check`, `POST /api/exams/:id/submit`).
Exam answers are only revealed after submission.

## Local progress
No accounts. Quiz/exam history, completed questions, study time and the unfinished quiz live in
`localStorage` (key `uniprep:progress:v1`), validated on load so corrupted data can't crash the app. Notes use the key `uniprep:notes:v1`.

## API
`GET /api/subjects` · `GET /api/topics?subjectId=` · `GET /api/quiz/questions?topicId|subjectId&difficulty&count` ·
`POST /api/quiz/check` · `GET /api/exams` · `GET /api/exams/:id/questions?count=` · `POST /api/exams/:id/submit`
