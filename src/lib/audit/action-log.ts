import { DbClient } from "@/lib/db/client";

export type ActorType = "agent" | "tool" | "human" | "system";

export interface ActionLogEntryInput {
  actor_type: ActorType;
  actor_id: string;
  action: string;
  claim_id?: string | null;
  input: unknown;
  output: unknown;
  ts?: string;
}

export interface ActionLogRow {
  id: number;
  ts: string;
  actor_type: ActorType;
  actor_id: string;
  action: string;
  claim_id: string | null;
  input_json: string;
  output_json: string;
  prev_hash: string;
  hash: string;
}

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return "[" + value.map((v) => canonicalJson(v)).join(",") + "]";
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return (
    "{" +
    keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`).join(",") +
    "}"
  );
}

export async function sha256Hex(input: string | Uint8Array): Promise<string> {
  const bytes =
    typeof input === "string" ? new TextEncoder().encode(input) : input;
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await crypto.subtle.digest("SHA-256", copy.buffer);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function buildActionLogHashPayload(params: {
  ts: string;
  actor_type: string;
  actor_id: string;
  action: string;
  claim_id: string | null;
  input_json: string;
  output_json: string;
}): string {
  return canonicalJson({
    ts: params.ts,
    actor_type: params.actor_type,
    actor_id: params.actor_id,
    action: params.action,
    claim_id: params.claim_id,
    input_json: params.input_json,
    output_json: params.output_json,
  });
}

export async function appendActionLog(
  db: DbClient,
  entry: ActionLogEntryInput
): Promise<ActionLogRow> {
  const ts = entry.ts ?? new Date().toISOString();
  const claimId = entry.claim_id ?? null;
  const inputJson = canonicalJson(entry.input ?? {});
  const outputJson = canonicalJson(entry.output ?? {});

  const last = await db.get<{ hash: string }>(
    "SELECT hash FROM action_log ORDER BY id DESC LIMIT 1"
  );
  const prevHash = last?.hash ?? "GENESIS";
  const payload = buildActionLogHashPayload({
    ts,
    actor_type: entry.actor_type,
    actor_id: entry.actor_id,
    action: entry.action,
    claim_id: claimId,
    input_json: inputJson,
    output_json: outputJson,
  });
  const hash = await sha256Hex(`${prevHash}|${payload}`);

  const res = await db.run(
    `INSERT INTO action_log (ts, actor_type, actor_id, action, claim_id, input_json, output_json, prev_hash, hash)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      ts,
      entry.actor_type,
      entry.actor_id,
      entry.action,
      claimId,
      inputJson,
      outputJson,
      prevHash,
      hash,
    ]
  );

  return {
    id: res.lastInsertRowid,
    ts,
    actor_type: entry.actor_type,
    actor_id: entry.actor_id,
    action: entry.action,
    claim_id: claimId,
    input_json: inputJson,
    output_json: outputJson,
    prev_hash: prevHash,
    hash,
  };
}

export interface ChainVerifyResult {
  valid: boolean;
  total_entries: number;
  broken_at_id: number | null;
  reason: string | null;
  head_hash: string;
}

export async function verifyActionLogChain(
  db: DbClient
): Promise<ChainVerifyResult> {
  const rows = await db.all<ActionLogRow>(
    "SELECT id, ts, actor_type, actor_id, action, claim_id, input_json, output_json, prev_hash, hash FROM action_log ORDER BY id ASC"
  );

  let expectedPrev = "GENESIS";
  for (const row of rows) {
    if (row.prev_hash !== expectedPrev) {
      return {
        valid: false,
        total_entries: rows.length,
        broken_at_id: row.id,
        reason: `prev_hash mismatch at row ${row.id}`,
        head_hash: expectedPrev,
      };
    }
    const payload = buildActionLogHashPayload({
      ts: row.ts,
      actor_type: row.actor_type,
      actor_id: row.actor_id,
      action: row.action,
      claim_id: row.claim_id,
      input_json: row.input_json,
      output_json: row.output_json,
    });
    const expectedHash = await sha256Hex(`${row.prev_hash}|${payload}`);
    if (row.hash !== expectedHash) {
      return {
        valid: false,
        total_entries: rows.length,
        broken_at_id: row.id,
        reason: `hash mismatch at row ${row.id}`,
        head_hash: row.hash,
      };
    }
    expectedPrev = row.hash;
  }

  return {
    valid: true,
    total_entries: rows.length,
    broken_at_id: null,
    reason: null,
    head_hash: expectedPrev,
  };
}
