-- Notes module. PURELY ADDITIVE: creates new enums and tables only.
-- No existing table (Subject, Topic, Exam, Question, AnswerOption) is altered, and no data is read, moved or deleted.

-- CreateEnum
CREATE TYPE "NoteImportance" AS ENUM ('MUST_MEMORIZE', 'IMPORTANT', 'UNDERSTAND');

-- CreateEnum
CREATE TYPE "NoteOrigin" AS ENUM ('IMPORTED', 'USER');

-- CreateEnum
CREATE TYPE "NoteContentType" AS ENUM ('MARKDOWN', 'PLAIN');

-- CreateEnum
CREATE TYPE "NoteFlagStatus" AS ENUM ('UNRESOLVED', 'MISSING', 'CORRECTED', 'INFO');

-- CreateTable
CREATE TABLE "NoteTopic" (
    "id" TEXT NOT NULL,
    "subjectId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "source" TEXT,
    "order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "NoteTopic_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NoteSubtopic" (
    "id" TEXT NOT NULL,
    "topicId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "NoteSubtopic_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Note" (
    "id" TEXT NOT NULL,
    "origin" "NoteOrigin" NOT NULL DEFAULT 'USER',
    "subjectId" TEXT,
    "topicId" TEXT,
    "subtopicId" TEXT,
    "title" TEXT NOT NULL DEFAULT '',
    "content" TEXT NOT NULL DEFAULT '',
    "contentType" "NoteContentType" NOT NULL DEFAULT 'MARKDOWN',
    "importance" "NoteImportance",
    "source" TEXT,
    "order" INTEGER NOT NULL DEFAULT 0,
    "searchText" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Note_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NoteFlag" (
    "id" TEXT NOT NULL,
    "subtopicId" TEXT NOT NULL,
    "listNo" INTEGER,
    "status" "NoteFlagStatus" NOT NULL,
    "text" TEXT NOT NULL,
    "resolution" TEXT,
    "source" TEXT,
    "order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "NoteFlag_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "NoteTopic_subjectId_order_idx" ON "NoteTopic"("subjectId", "order");

-- CreateIndex
CREATE INDEX "NoteSubtopic_topicId_order_idx" ON "NoteSubtopic"("topicId", "order");

-- CreateIndex
CREATE INDEX "Note_subjectId_topicId_order_idx" ON "Note"("subjectId", "topicId", "order");

-- CreateIndex
CREATE INDEX "Note_subtopicId_order_idx" ON "Note"("subtopicId", "order");

-- CreateIndex
CREATE INDEX "Note_origin_idx" ON "Note"("origin");

-- CreateIndex
CREATE INDEX "Note_importance_idx" ON "Note"("importance");

-- CreateIndex
CREATE INDEX "NoteFlag_subtopicId_order_idx" ON "NoteFlag"("subtopicId", "order");

-- CreateIndex
CREATE INDEX "NoteFlag_status_idx" ON "NoteFlag"("status");

-- AddForeignKey
ALTER TABLE "NoteTopic" ADD CONSTRAINT "NoteTopic_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NoteSubtopic" ADD CONSTRAINT "NoteSubtopic_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "NoteTopic"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Note" ADD CONSTRAINT "Note_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Note" ADD CONSTRAINT "Note_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "NoteTopic"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Note" ADD CONSTRAINT "Note_subtopicId_fkey" FOREIGN KEY ("subtopicId") REFERENCES "NoteSubtopic"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NoteFlag" ADD CONSTRAINT "NoteFlag_subtopicId_fkey" FOREIGN KEY ("subtopicId") REFERENCES "NoteSubtopic"("id") ON DELETE CASCADE ON UPDATE CASCADE;
