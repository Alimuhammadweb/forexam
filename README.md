# UniPrep

University exam preparation: topic quizzes, practice tests and timed exam simulations.
Next.js (App Router) · React · TypeScript · Tailwind CSS 4 · Lucide · PostgreSQL · Prisma 7.

## Setup
```bash
docker compose up -d            # or point DATABASE_URL at any PostgreSQL 14+
cp .env.example .env            # edit DATABASE_URL if needed
npm install                     # also runs `prisma generate`
npm run db:deploy               # applies prisma/migrations
npm run db:seed                 # imports prisma/data/**/*.json (safe to re-run)
npm run dev                     # http://localhost:3000
```
Production: `npm run build && npm start`.

## Question bank
`prisma/data/<subject>/subject.json`, `exams.json`, and `topics/<topic>.json`
(Subject -> Topic -> `difficulties.easy|medium|hard` -> questions). Each question needs a stable unique `id`,
`text`, `options[]`, `correct` (index) and `explanation`. Seeding uses upsert and never deletes rows,
so you can add or edit questions and re-run `npm run db:seed` at any time.
The bundled 40 questions are **sample content**: replace or extend them with your real exam material.
Questions inside the topics listed in an exam's `topics` array become that exam's question pool.

## Answer security
Quiz/exam question endpoints never include correctness or explanations; option ids are opaque hashes.
Answers are graded on the server (`POST /api/quiz/check`, `POST /api/exams/:id/submit`).
Exam answers are only revealed after submission.

## Local progress
No accounts. Quiz/exam history, completed questions, study time and the unfinished quiz live in
`localStorage` (key `uniprep:progress:v1`), validated on load so corrupted data can't crash the app.

## API
`GET /api/subjects` · `GET /api/topics?subjectId=` · `GET /api/quiz/questions?topicId|subjectId&difficulty&count` ·
`POST /api/quiz/check` · `GET /api/exams` · `GET /api/exams/:id/questions?count=` · `POST /api/exams/:id/submit`
