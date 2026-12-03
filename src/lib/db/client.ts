import { SCHEMA_SQL } from "./schema-sql";

export type SqlParam = string | number | null | Uint8Array;

export interface RunResult {
  changes: number;
  lastInsertRowid: number;
}

export interface DbClient {
  all<T = Record<string, unknown>>(sql: string, params?: SqlParam[]): Promise<T[]>;
  get<T = Record<string, unknown>>(sql: string, params?: SqlParam[]): Promise<T | null>;
  run(sql: string, params?: SqlParam[]): Promise<RunResult>;
  exec(sql: string): Promise<void>;
}

interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  all<T = unknown>(): Promise<{ results?: T[] }>;
  first<T = unknown>(): Promise<T | null>;
  run(): Promise<{ meta?: { changes?: number; last_row_id?: number } }>;
}

interface D1DatabaseLike {
  prepare(query: string): D1PreparedStatement;
  exec(query: string): Promise<unknown>;
}

interface NodeSqliteStatement {
  all(...params: unknown[]): unknown[];
  get(...params: unknown[]): unknown;
  run(...params: unknown[]): { changes?: number | bigint; lastInsertRowid?: number | bigint };
}

interface NodeSqliteDatabase {
  exec(sql: string): void;
  prepare(sql: string): NodeSqliteStatement;
  close(): void;
}

class D1DbClient implements DbClient {
  constructor(private readonly d1: D1DatabaseLike) {}

  async all<T = Record<string, unknown>>(sql: string, params: SqlParam[] = []): Promise<T[]> {
    const stmt = this.d1.prepare(sql).bind(...params);
    const res = await stmt.all<T>();
    return res.results ?? [];
  }

  async get<T = Record<string, unknown>>(sql: string, params: SqlParam[] = []): Promise<T | null> {
    const stmt = this.d1.prepare(sql).bind(...params);
    const row = await stmt.first<T>();
    return row ?? null;
  }

  async run(sql: string, params: SqlParam[] = []): Promise<RunResult> {
    const stmt = this.d1.prepare(sql).bind(...params);
    const res = await stmt.run();
    return {
      changes: Number(res.meta?.changes ?? 0),
      lastInsertRowid: Number(res.meta?.last_row_id ?? 0),
    };
  }

  async exec(sql: string): Promise<void> {
    // Cloudflare D1's d1.exec() splits on newlines/semicolons poorly for multi-line DDL and triggers.
    // Split into complete SQL statements (keeping BEGIN...END trigger blocks intact) and run via prepare().run().
    const statements = splitSqlStatements(sql);
    for (const stmt of statements) {
      await this.d1.prepare(stmt).run();
    }
  }
}

export function splitSqlStatements(sql: string): string[] {
  const cleaned = sql
    .split("\n")
    .filter((line) => !line.trim().startsWith("--"))
    .join(" ");

  const out: string[] = [];
  let current = "";
  let inTrigger = false;

  const tokens = cleaned.split(";");
  for (let i = 0; i < tokens.length; i++) {
    const part = tokens[i].trim();
    if (!part) continue;
    current = current ? `${current}; ${part}` : part;

    if (/\bCREATE\s+TRIGGER\b/i.test(current) && /\bBEGIN\b/i.test(current)) {
      inTrigger = true;
    }

    if (inTrigger) {
      if (/\bEND\s*$/i.test(current)) {
        out.push(`${current};`);
        current = "";
        inTrigger = false;
      }
    } else {
      out.push(`${current};`);
      current = "";
    }
  }
  if (current.trim()) {
    out.push(current.trim());
  }
  return out;
}

class NodeSqliteDbClient implements DbClient {
  constructor(private readonly db: NodeSqliteDatabase) {}

  async all<T = Record<string, unknown>>(sql: string, params: SqlParam[] = []): Promise<T[]> {
    const stmt = this.db.prepare(sql);
    return stmt.all(...params) as T[];
  }

  async get<T = Record<string, unknown>>(sql: string, params: SqlParam[] = []): Promise<T | null> {
    const stmt = this.db.prepare(sql);
    const row = stmt.get(...params);
    return (row as T | undefined) ?? null;
  }

  async run(sql: string, params: SqlParam[] = []): Promise<RunResult> {
    const stmt = this.db.prepare(sql);
    const info = stmt.run(...params);
    return {
      changes: Number(info.changes ?? 0),
      lastInsertRowid: Number(info.lastInsertRowid ?? 0),
    };
  }

  async exec(sql: string): Promise<void> {
    this.db.exec(sql);
  }

  close(): void {
    this.db.close();
  }
}

let localDbSingleton: NodeSqliteDbClient | null = null;
let d1Initialized = false;

export async function getCloudflareEnv(): Promise<Record<string, unknown> | null> {
  try {
    const mod = await import("@opennextjs/cloudflare");
    const ctx = await mod.getCloudflareContext({ async: true });
    return (ctx?.env as Record<string, unknown>) ?? null;
  } catch {
    return null;
  }
}

export async function getDb(): Promise<DbClient> {
  const cfEnv = await getCloudflareEnv();
  const d1 = cfEnv?.DB as D1DatabaseLike | undefined;

  if (d1) {
    const client = new D1DbClient(d1);
    if (!d1Initialized) {
      await ensureSchema(client);
      d1Initialized = true;
    }
    return client;
  }

  // Google Cloud (Cloud Run + Cloud SQL Postgres)
  if (process.env.DATABASE_URL) {
    const { getPgDb } = await import("./pg-client");
    return getPgDb(process.env.DATABASE_URL);
  }

  if (localDbSingleton) {
    return localDbSingleton;
  }

  const [{ DatabaseSync }, fsMod, pathMod] = await Promise.all([
    import(/* webpackIgnore: true */ "node:sqlite") as Promise<{
      DatabaseSync: new (path: string) => NodeSqliteDatabase;
    }>,
    import(/* webpackIgnore: true */ "node:fs") as Promise<typeof import("node:fs")>,
    import(/* webpackIgnore: true */ "node:path") as Promise<typeof import("node:path")>,
  ]);

  const dbPath =
    process.env.LOCAL_DB_PATH ||
    pathMod.join(process.cwd(), ".local", "flood-claim.sqlite");

  if (dbPath !== ":memory:") {
    fsMod.mkdirSync(pathMod.dirname(dbPath), { recursive: true });
  }

  const rawDb = new DatabaseSync(dbPath);
  rawDb.exec("PRAGMA journal_mode = WAL;");
  rawDb.exec("PRAGMA foreign_keys = ON;");
  const client = new NodeSqliteDbClient(rawDb);
  await ensureSchema(client);
  localDbSingleton = client;
  return client;
}

export async function createTestDb(): Promise<DbClient & { close: () => void }> {
  const { DatabaseSync } = (await import(
    /* webpackIgnore: true */ "node:sqlite"
  )) as {
    DatabaseSync: new (path: string) => NodeSqliteDatabase;
  };
  const rawDb = new DatabaseSync(":memory:");
  rawDb.exec("PRAGMA foreign_keys = ON;");
  const client = new NodeSqliteDbClient(rawDb);
  await ensureSchema(client);
  return client;
}

export async function ensureSchema(db: DbClient): Promise<void> {
  const existing = await db.get<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type='table' AND name='action_log'"
  );
  if (!existing) {
    await db.exec(SCHEMA_SQL);
  }
}

export async function getSystemFlag(db: DbClient, key: string, fallback: string): Promise<string> {
  const row = await db.get<{ value: string }>(
    "SELECT value FROM system_flags WHERE key = ?",
    [key]
  );
  return row?.value ?? fallback;
}

export async function setSystemFlag(db: DbClient, key: string, value: string): Promise<void> {
  await db.run(
    "INSERT INTO system_flags (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    [key, value]
  );
}
