import { THRESHOLDS } from "@/config/thresholds";
import { DbClient, getSystemFlag } from "@/lib/db/client";
import { appendActionLog, canonicalJson, sha256Hex } from "@/lib/audit/action-log";
import { ConfidenceLevel, TOOL_SCHEMA_VERSION, ToolEnvelope } from "@/lib/schemas/envelope";

export interface ToolExecContext {
  db: DbClient;
  claimId: string;
  actorId?: string;
  bypassCache?: boolean;
}

export async function assertAgentEnabled(db: DbClient): Promise<void> {
  const flag = await getSystemFlag(db, "agent_enabled", "true");
  if (flag !== "true") {
    throw new ToolGuardError(
      "AGENT_PAUSED",
      "Global stop switch is active (agent_enabled=false). No tool may execute."
    );
  }
}

export class ToolGuardError extends Error {
  constructor(
    public readonly code: string,
    message: string
  ) {
    super(message);
    this.name = "ToolGuardError";
  }
}

export async function executeTool<TInput, TOutput>(
  ctx: ToolExecContext,
  params: {
    tool: string;
    evidencePrefix: string;
    input: TInput;
    skipStopSwitch?: boolean;
    handler: (runId: string) => Promise<{
      data: TOutput;
      confidence: ConfidenceLevel | null;
      evidenceRef?: string;
    }>;
  }
): Promise<ToolEnvelope<TOutput>> {
  const startedMs = Date.now();
  const startedAt = new Date(startedMs).toISOString();

  if (!params.skipStopSwitch) {
    await assertAgentEnabled(ctx.db);
  }

  // Enforce GR-4: max 25 tool calls per claim
  const claimRow = await ctx.db.get<{ tool_calls_count: number }>(
    "SELECT tool_calls_count FROM claims WHERE id = ?",
    [ctx.claimId]
  );
  if (
    claimRow &&
    claimRow.tool_calls_count >= THRESHOLDS.orchestrator.max_tool_calls_per_claim
  ) {
    await ctx.db.run(
      "UPDATE claims SET status = 'PARKED', route = 'parked', updated_at = ? WHERE id = ?",
      [new Date().toISOString(), ctx.claimId]
    );
    throw new ToolGuardError(
      "TOOL_BUDGET_EXCEEDED",
      `Maximum ${THRESHOLDS.orchestrator.max_tool_calls_per_claim} tool calls exceeded for claim ${ctx.claimId}. Claim parked for human review.`
    );
  }

  const inputCanonical = canonicalJson(params.input);
  const inputHash = await sha256Hex(`${params.tool}:${inputCanonical}`);

  if (!ctx.bypassCache) {
    const cached = await ctx.db.get<{ run_id: string; output_json: string }>(
      "SELECT run_id, output_json FROM tool_runs WHERE claim_id = ? AND tool = ? AND input_hash = ? AND status = 'ok' ORDER BY started_at DESC LIMIT 1",
      [ctx.claimId, params.tool, inputHash]
    );
    if (cached) {
      return JSON.parse(cached.output_json) as ToolEnvelope<TOutput>;
    }
  }

  const runId = crypto.randomUUID();
  const defaultEvidenceRef = `ev:${params.evidencePrefix}:${runId.slice(0, 6)}`;

  try {
    const result = await params.handler(runId);
    const envelope: ToolEnvelope<TOutput> = {
      ok: true,
      tool: params.tool,
      version: TOOL_SCHEMA_VERSION,
      run_id: runId,
      data: result.data,
      error: null,
      evidence_ref: result.evidenceRef ?? defaultEvidenceRef,
      confidence: result.confidence,
    };
    const durationMs = Date.now() - startedMs;

    await ctx.db.run(
      `INSERT INTO tool_runs (id, run_id, claim_id, tool, input_hash, input_json, output_json, status, duration_ms, started_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'ok', ?, ?)`,
      [
        crypto.randomUUID(),
        runId,
        ctx.claimId,
        params.tool,
        inputHash,
        inputCanonical,
        canonicalJson(envelope),
        durationMs,
        startedAt,
      ]
    );

    if (claimRow) {
      await ctx.db.run(
        "UPDATE claims SET tool_calls_count = tool_calls_count + 1, updated_at = ? WHERE id = ?",
        [new Date().toISOString(), ctx.claimId]
      );
    }

    await appendActionLog(ctx.db, {
      actor_type: "tool",
      actor_id: params.tool,
      action: `tool_${params.tool}`,
      claim_id: ctx.claimId,
      input: params.input,
      output: {
        ok: true,
        evidence_ref: envelope.evidence_ref,
        confidence: envelope.confidence,
        duration_ms: durationMs,
      },
    });

    return envelope;
  } catch (err) {
    const durationMs = Date.now() - startedMs;
    const errCode = err instanceof ToolGuardError ? err.code : "TOOL_EXECUTION_ERROR";
    const errMsg = err instanceof Error ? err.message : String(err);

    const envelope: ToolEnvelope<TOutput> = {
      ok: false,
      tool: params.tool,
      version: TOOL_SCHEMA_VERSION,
      run_id: runId,
      data: null,
      error: { code: errCode, message: errMsg },
      evidence_ref: defaultEvidenceRef,
      confidence: null,
    };

    await ctx.db.run(
      `INSERT INTO tool_runs (id, run_id, claim_id, tool, input_hash, input_json, output_json, status, duration_ms, started_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'error', ?, ?)`,
      [
        crypto.randomUUID(),
        runId,
        ctx.claimId,
        params.tool,
        inputHash,
        inputCanonical,
        canonicalJson(envelope),
        durationMs,
        startedAt,
      ]
    );

    await appendActionLog(ctx.db, {
      actor_type: "tool",
      actor_id: params.tool,
      action: `tool_${params.tool}_error`,
      claim_id: ctx.claimId,
      input: params.input,
      output: envelope.error,
    });

    throw err;
  }
}
