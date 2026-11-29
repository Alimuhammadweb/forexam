/**
 * READ-ONLY inspection of the database named in DATABASE_URL.
 *
 *   npm run db:target     # only parses DATABASE_URL and prints host / database / schema (no connection)
 *   npm run db:inspect    # connects and runs SELECT statements inside a READ ONLY transaction
 *
 * It never writes, never alters and never prints the password.
 */
import "dotenv/config";
import { existsSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { PrismaPg } from "@prisma/adapter-pg";
import { Prisma, PrismaClient } from "../src/generated/prisma/client";
import { describeTarget, parseDatabaseUrl, pgConnectionString } from "../src/lib/db-url";

const UNIPREP_TABLES = ["Subject", "Topic", "Exam", "Question", "AnswerOption", "NoteTopic", "NoteSubtopic", "Note", "NoteFlag"];

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) { console.error("DATABASE_URL is not set (create .env from .env.example)."); process.exitCode = 1; return; }
  const t = parseDatabaseUrl(url);
  console.log("DATABASE_URL points to (password hidden):\n" + describeTarget(t));
  if (process.argv.includes("--offline")) { console.log("\n(--offline: no connection was made)"); return; }
  if (!/^[A-Za-z0-9_]+$/.test(t.schema)) throw new Error(`Unsupported schema name "${t.schema}"`);

  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: pgConnectionString(url) }, { schema: t.schema }) });
  try {
    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SET TRANSACTION READ ONLY`;
      const tables = await tx.$queryRaw<{ table_name: string; est_rows: bigint | null }[]>`
        SELECT t.table_name, s.n_live_tup AS est_rows
        FROM information_schema.tables t
        LEFT JOIN pg_stat_user_tables s ON s.relname = t.table_name AND s.schemaname = t.table_schema
        WHERE t.table_schema = ${t.schema} AND t.table_type = 'BASE TABLE' ORDER BY t.table_name`;
      console.log(`\nTables in schema "${t.schema}": ${tables.length}`);
      const foreign: string[] = [];
      for (const r of tables) {
        const mine = UNIPREP_TABLES.includes(r.table_name) || r.table_name === "_prisma_migrations";
        if (!mine) foreign.push(r.table_name);
        console.log(`  ${mine ? "UniPrep  " : "UNRELATED"}  ${r.table_name}${r.est_rows !== null ? `  (~${r.est_rows} rows)` : ""}`);
      }

      const ours = existsSync("prisma/migrations") ? new Set(readdirSync("prisma/migrations").filter((d) => statSync(path.join("prisma/migrations", d)).isDirectory())) : new Set<string>();
      let foreignMigrations: string[] = [];
      if (tables.some((r) => r.table_name === "_prisma_migrations")) {
        const rows = await tx.$queryRaw<{ migration_name: string; finished_at: Date | null; rolled_back_at: Date | null }[]>(
          Prisma.sql`SELECT migration_name, finished_at, rolled_back_at FROM ${Prisma.raw(`"${t.schema}"."_prisma_migrations"`)} ORDER BY started_at`);
        console.log(`\nApplied migrations (${rows.length}):`);
        for (const m of rows) {
          const mine = ours.has(m.migration_name);
          if (!mine) foreignMigrations.push(m.migration_name);
          console.log(`  ${mine ? "UniPrep  " : "UNRELATED"}  ${m.migration_name}${m.finished_at ? "" : "  (NOT finished)"}${m.rolled_back_at ? "  (rolled back)" : ""}`);
        }
        const pending = [...ours].filter((n) => !rows.some((m) => m.migration_name === n));
        console.log(pending.length ? `\nMigrations not applied yet: ${pending.join(", ")}` : "\nAll UniPrep migrations are applied.");
      } else {
        console.log("\nNo _prisma_migrations table: Prisma migrations have never been applied here.");
      }

      if (tables.some((r) => r.table_name === "Question")) {
        const [q] = await tx.$queryRaw<{ n: bigint }[]>`SELECT count(*) AS n FROM "Question"`.catch(() => [{ n: BigInt(-1) }]);
        console.log(`\nQuestion rows currently stored: ${q.n}`);
      }
      if (tables.some((r) => r.table_name === "Note")) {
        const rows = await tx.$queryRaw<{ origin: string; n: bigint }[]>`SELECT origin::text AS origin, count(*) AS n FROM "Note" GROUP BY origin`.catch(() => []);
        console.log(`Notes stored: ${rows.map((r) => `${r.origin}=${r.n}`).join(", ") || "none"}`);
      }

      console.log("\nVerdict:");
      if (foreign.length === 0 && foreignMigrations.length === 0) console.log("  ✔ Nothing unrelated to UniPrep was found. This looks like an empty or UniPrep-only database.");
      else {
        console.log("  ✖ This database contains objects that do not belong to UniPrep (see UNRELATED above).");
        console.log("    It is most likely another project's database. Create a separate database for UniPrep (README_IMPORT.md, section 2).");
      }
    });
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exitCode = 1; });
