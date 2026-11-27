-- Additive migration: only adds optional / defaulted columns to "Question".
-- No data is modified or removed; existing rows get NULL / the defaults.
ALTER TABLE "Question"
    ADD COLUMN "code" TEXT,
    ADD COLUMN "sourceLevel" TEXT,
    ADD COLUMN "sourceTopic" TEXT,
    ADD COLUMN "sourceFile" TEXT,
    ADD COLUMN "verificationStatus" TEXT,
    ADD COLUMN "discrepancyNote" TEXT,
    ADD COLUMN "supplementary" BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN "language" TEXT NOT NULL DEFAULT 'uz';
