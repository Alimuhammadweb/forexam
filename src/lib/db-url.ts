/**
 * DATABASE_URL helpers shared by the app, the seed and the inspection scripts.
 * Never exposes the password.
 */
export interface DbTarget {
  host: string; port: string; database: string; schema: string; user: string; isLocal: boolean;
}

export function parseDatabaseUrl(url: string): DbTarget {
  let u: URL;
  try { u = new URL(url); } catch { throw new Error("DATABASE_URL is not a valid URL (expected postgresql://user:password@host:port/database)."); }
  if (u.protocol !== "postgresql:" && u.protocol !== "postgres:") throw new Error(`DATABASE_URL must start with postgresql:// (found ${u.protocol}//).`);
  const host = u.hostname || "(unix socket)";
  return {
    host, port: u.port || "5432", database: decodeURIComponent(u.pathname.replace(/^\//, "")) || "(none)",
    schema: u.searchParams.get("schema") || "public", user: decodeURIComponent(u.username) || "(none)",
    isLocal: ["localhost", "127.0.0.1", "::1", "[::1]"].includes(host),
  };
}

export function describeTarget(t: DbTarget): string {
  return [`  Host:     ${t.host}:${t.port}${t.isLocal ? "  (local machine)" : "  (REMOTE server)"}`, `  Database: ${t.database}`, `  Schema:   ${t.schema}`, `  User:     ${t.user}`].join("\n");
}

/** Connection string without the Prisma-only `schema` parameter, which `pg` does not understand. */
export function pgConnectionString(url: string): string {
  const u = new URL(url);
  u.searchParams.delete("schema");
  return u.toString();
}
