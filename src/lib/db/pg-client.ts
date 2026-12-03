import type { Pool as PgPool } from "pg";
import type { DbClient, RunResult, SqlParam } from "./client";
import { SCHEMA_SQL } from "./schema-sql";

/**
 * Postgres (Cloud SQL) adapter for the SQLite-dialect DbClient used across the app.
 * Translates the few SQLite-isms in use so callers stay unchanged:
 *   ?  -> $1..$n,  INSERT OR IGNORE -> ON CONFLICT DO NOTHING,  action_log inserts RETURNING id.
 */
export function toPgSql(sql: string): string {
  let s = sql;
  let ignore = false;
  if (/INSERT\s+OR\s+IGNORE\s+INTO/i.test(s)) {
    s = s.replace(/INSERT\s+OR\s+IGNORE\s+INTO/i, "INSERT INTO");
    ignore = true;
  }
  let out = "";
  let n = 0;
  let inStr = false;
  for (const ch of s) {
    if (ch === "'") inStr = !inStr;
    out += ch === "?" && !inStr ? `$${++n}` : ch;
  }
  s = out.trimEnd().replace(/;\s*$/, "");
  if (ignore) s += " ON CONFLICT DO NOTHING";
  if (/^\s*INSERT\s+INTO\s+action_log\b/i.test(s) && !/\bRETURNING\b/i.test(s)) {
    s += " RETURNING id";
  }
  return s;
}

/** Derive the Postgres schema from the canonical SQLite schema (single source of truth). */
export function toPgSchema(sqliteSchema: string): string {
  const withoutTriggers = sqliteSchema.replace(
    /CREATE TRIGGER[\s\S]*?END;/gi,
    ""
  );
  // Postgres resolves REFERENCES at CREATE time: hoist `adjusters` (referenced by decisions).
  const adjusters = withoutTriggers.match(/CREATE TABLE IF NOT EXISTS adjusters \([\s\S]*?\n\);/);
  const ordered = adjusters
    ? adjusters[0] + "\n" + withoutTriggers.replace(adjusters[0], "")
    : withoutTriggers;
  const body = ordered
    .replace(/INTEGER PRIMARY KEY AUTOINCREMENT/gi, "BIGSERIAL PRIMARY KEY")
    .replace(/\bREAL\b/g, "DOUBLE PRECISION");
  return `${body}
-- INV-6: append-only action_log (Postgres equivalent of the SQLite RAISE(ABORT) triggers)
CREATE OR REPLACE FUNCTION action_log_append_only() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'action_log is append-only: % forbidden', TG_OP;
END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trg_action_log_no_update ON action_log;
CREATE TRIGGER trg_action_log_no_update BEFORE UPDATE ON action_log
  FOR EACH ROW EXECUTE FUNCTION action_log_append_only();
DROP TRIGGER IF EXISTS trg_action_log_no_delete ON action_log;
CREATE TRIGGER trg_action_log_no_delete BEFORE DELETE ON action_log
  FOR EACH ROW EXECUTE FUNCTION action_log_append_only();
`;
}

function normalizeParams(params: SqlParam[]): unknown[] {
  return params.map((p) => (p instanceof Uint8Array ? Buffer.from(p) : p));
}

export class PgDbClient implements DbClient {
  constructor(private readonly pool: PgPool) {}

  async all<T = Record<string, unknown>>(sql: string, params: SqlParam[] = []): Promise<T[]> {
    const res = await this.pool.query(toPgSql(sql), normalizeParams(params));
    return res.rows as T[];
  }

  async get<T = Record<string, unknown>>(sql: string, params: SqlParam[] = []): Promise<T | null> {
    const rows = await this.all<T>(sql, params);
    return rows[0] ?? null;
  }

  async run(sql: string, params: SqlParam[] = []): Promise<RunResult> {
    const res = await this.pool.query(toPgSql(sql), normalizeParams(params));
    const id = (res.rows?.[0] as { id?: unknown } | undefined)?.id;
    return {
      changes: res.rowCount ?? 0,
      lastInsertRowid: typeof id === "number" ? id : Number(id ?? 0) || 0,
    };
  }

  async exec(sql: string): Promise<void> {
    await this.pool.query(sql); // simple-query protocol: multiple statements allowed
  }

  async ensureSchema(): Promise<void> {
    const r = await this.pool.query("SELECT to_regclass('public.action_log') AS t");
    if (!r.rows[0]?.t) {
      await this.exec(toPgSchema(SCHEMA_SQL));
    }
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}

let pgSingleton: PgDbClient | null = null;

export async function getPgDb(connectionString: string): Promise<PgDbClient> {
  if (pgSingleton) return pgSingleton;
  const pg = await import("pg");
  const mod = (pg.default ?? pg) as typeof import("pg");
  // BIGINT (COUNT(*), BIGSERIAL) and NUMERIC -> JS numbers, matching SQLite behaviour.
  mod.types.setTypeParser(20, (v: string) => Number(v));
  mod.types.setTypeParser(1700, (v: string) => Number(v));
  const pool = new mod.Pool({ connectionString, max: 5 });
  const client = new PgDbClient(pool);
  await client.ensureSchema();
  pgSingleton = client;
  return client;
}
