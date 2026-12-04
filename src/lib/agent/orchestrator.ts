import { DbClient, getSystemFlag } from "@/lib/db/client";
import { appendActionLog } from "@/lib/audit/action-log";
import { geminiChooseNextTool } from "@/lib/ai/gemini";
import { assertAgentEnabled, ToolGuardError } from "@/lib/tools/base";
import { toolIntakeParse } from "@/lib/tools/intake_parse";
import { toolGetPlot } from "@/lib/tools/get_plot";
import { toolPhotoCheck } from "@/lib/tools/photo_check";
import { toolFloodMask } from "@/lib/tools/flood_mask";
import { toolCultivationCheck } from "@/lib/tools/cultivation_check";
import { toolPolicyRules } from "@/lib/tools/policy_rules";
import { toolFraudScore } from "@/lib/tools/fraud_score";
import { toolBuildDossier } from "@/lib/tools/build_dossier";
import { toolRequestMore } from "@/lib/tools/request_more";
import {
  BuildDossierOutput,
  ClaimState,
  ConflictItem,
  FloodMaskOutput,
  MissingSlot,
} from "@/lib/schemas/tools";
import { assertToolAllowedInState } from "./guards";
import { STATE_TOOL_ALLOWLIST } from "./states";
import { emitClaimEvent } from "./events";

export interface OrchestratorRunOptions {
  text?: string;
  audioBase64?: string;
  audioMimeType?: string;
  farmerIdentifier?: string;
  skipIntake?: boolean;
  enforceClaimWindow?: boolean;
  injectedConflicts?: ConflictItem[];
}

export interface OrchestratorResult {
  claim_id: string;
  status: ClaimState;
  dossier: BuildDossierOutput | null;
  paused: boolean;
  needs_info: boolean;
  missing_slots: MissingSlot[];
}

async function setClaimState(
  db: DbClient,
  claimId: string,
  state: ClaimState
): Promise<void> {
  await db.run("UPDATE claims SET status = ?, updated_at = ? WHERE id = ?", [
    state,
    new Date().toISOString(),
    claimId,
  ]);
  emitClaimEvent({
    type: "state_change",
    claim_id: claimId,
    state,
    ts: new Date().toISOString(),
  });
}

async function runGuardedStep<T>(
  db: DbClient,
  claimId: string,
  state: ClaimState,
  toolName: string,
  fn: () => Promise<T>
): Promise<T> {
  await assertAgentEnabled(db);
  await assertToolAllowedInState(db, claimId, state, toolName);
  emitClaimEvent({
    type: "tool_start",
    claim_id: claimId,
    state,
    tool: toolName,
    ts: new Date().toISOString(),
  });
  const res = await fn();
  emitClaimEvent({
    type: "tool_finish",
    claim_id: claimId,
    state,
    tool: toolName,
    ts: new Date().toISOString(),
  });
  return res;
}

export async function runClaimOrchestrator(
  db: DbClient,
  claimId: string,
  options: OrchestratorRunOptions = {}
): Promise<OrchestratorResult> {
  try {
    await assertAgentEnabled(db);
  } catch (err) {
    if (err instanceof ToolGuardError && err.code === "AGENT_PAUSED") {
      await setClaimState(db, claimId, "PAUSED");
      await appendActionLog(db, {
        actor_type: "system",
        actor_id: "orchestrator",
        action: "orchestrator_paused",
        claim_id: claimId,
        input: {},
        output: { reason: "agent_enabled=false" },
      });
      return {
        claim_id: claimId,
        status: "PAUSED",
        dossier: null,
        paused: true,
        needs_info: false,
        missing_slots: [],
      };
    }
    throw err;
  }

  let currentState: ClaimState = options.skipIntake ? "INTAKE_PARSED" : "RECEIVED";

  if (!options.skipIntake) {
    await setClaimState(db, claimId, "RECEIVED");
    const intakeRes = await runGuardedStep(
      db,
      claimId,
      "RECEIVED",
      "intake_parse",
      () =>
        toolIntakeParse(db, {
          session_claim_id: claimId,
          text: options.text,
          audio_base64: options.audioBase64,
          audio_mime_type: options.audioMimeType,
          farmer_identifier: options.farmerIdentifier,
        })
    );
    currentState = "INTAKE_PARSED";
    await setClaimState(db, claimId, "INTAKE_PARSED");

    // Check if required fields are missing
    const missing = intakeRes.data?.missing ?? [];
    if (missing.length > 0) {
      currentState = "NEEDS_INFO";
      const claimRow = await db.get<{ requests_count: number }>(
        "SELECT requests_count FROM claims WHERE id = ?",
        [claimId]
      );
      const attempt = (claimRow?.requests_count ?? 0) + 1;
      const reqRes = await runGuardedStep(
        db,
        claimId,
        "NEEDS_INFO",
        "request_more",
        () =>
          toolRequestMore(db, {
            claim_id: claimId,
            missing,
            attempt,
          })
      );
      const parked = Boolean(reqRes.data?.parked);
      const finalState: ClaimState = parked ? "PARKED" : "NEEDS_INFO";
      emitClaimEvent({
        type: "complete",
        claim_id: claimId,
        state: finalState,
        ts: new Date().toISOString(),
      });
      return {
        claim_id: claimId,
        status: finalState,
        dossier: null,
        paused: false,
        needs_info: !parked,
        missing_slots: missing,
      };
    }
  }

  const claim = await db.get<{
    id: string;
    plot_id: string | null;
    plot_code_raw: string | null;
    loss_date: string | null;
    missing_slots_json: string;
  }>(
    "SELECT id, plot_id, plot_code_raw, loss_date, missing_slots_json FROM claims WHERE id = ?",
    [claimId]
  );

  if (!claim || !claim.plot_code_raw || !claim.loss_date) {
    const missingSlots = JSON.parse(
      claim?.missing_slots_json || '["plot_code","loss_date"]'
    ) as MissingSlot[];
    return {
      claim_id: claimId,
      status: "NEEDS_INFO",
      dossier: null,
      paused: false,
      needs_info: true,
      missing_slots: missingSlots,
    };
  }

  // EVIDENCE state: get_plot + photo_check (LLM chooses order in llm mode, verified by guard)
  currentState = "EVIDENCE";
  await setClaimState(db, claimId, "EVIDENCE");
  const evidenceDone: string[] = [];
  let resolvedPlotId = claim.plot_id;

  const evidenceAllowed = STATE_TOOL_ALLOWLIST.EVIDENCE;
  while (evidenceDone.length < evidenceAllowed.length) {
    let nextTool = await geminiChooseNextTool(
      db,
      claimId,
      "EVIDENCE",
      evidenceAllowed,
      evidenceDone
    );
    // Register dynamically supplied custom plot codes before photo_check computes plot GPS distance
    if (!resolvedPlotId && !evidenceDone.includes("get_plot")) {
      nextTool = "get_plot";
    }

    if (nextTool === "get_plot") {
      const plotEnv = await runGuardedStep(
        db,
        claimId,
        "EVIDENCE",
        "get_plot",
        () => toolGetPlot(db, claimId, { plot_code: claim.plot_code_raw! })
      );
      if (plotEnv.data?.plot_id) {
        resolvedPlotId = plotEnv.data.plot_id;
        await db.run("UPDATE claims SET plot_id = ? WHERE id = ?", [
          resolvedPlotId,
          claimId,
        ]);
      }
    } else if (nextTool === "photo_check") {
      const evRows = await db.all<{ id: string }>(
        "SELECT id FROM evidence WHERE claim_id = ? AND type = 'photo'",
        [claimId]
      );
      await runGuardedStep(db, claimId, "EVIDENCE", "photo_check", () =>
        toolPhotoCheck(db, {
          claim_id: claimId,
          evidence_ids: evRows.map((e) => e.id),
        })
      );
    }
    evidenceDone.push(nextTool);
  }

  if (!resolvedPlotId) {
    throw new ToolGuardError("PLOT_NOT_RESOLVED", "Could not resolve plot ID.");
  }

  // ANALYSIS state: flood_mask + cultivation_check
  currentState = "ANALYSIS";
  await setClaimState(db, claimId, "ANALYSIS");
  const demoModeRaw = await getSystemFlag(
    db,
    "demo_mode",
    process.env.DEMO_MODE || "cached"
  );
  const floodMode = demoModeRaw === "live" ? "live" : "cached";

  const floodEnv = await runGuardedStep(
    db,
    claimId,
    "ANALYSIS",
    "flood_mask",
    () =>
      toolFloodMask(db, claimId, {
        plot_id: resolvedPlotId!,
        loss_date: claim.loss_date!,
        mode: floodMode,
      })
  );

  await runGuardedStep(db, claimId, "ANALYSIS", "cultivation_check", () =>
    toolCultivationCheck(db, claimId, {
      plot_id: resolvedPlotId!,
      loss_date: claim.loss_date!,
    })
  );

  // RECONCILE state (deterministic conflict detection + narration happens inside build_dossier)
  currentState = "RECONCILE";
  await setClaimState(db, claimId, "RECONCILE");

  // SCORE state: policy_rules + fraud_score
  currentState = "SCORE";
  await setClaimState(db, claimId, "SCORE");
  const floodData = floodEnv.data as FloodMaskOutput;

  await runGuardedStep(db, claimId, "SCORE", "policy_rules", () =>
    toolPolicyRules(db, {
      claim_id: claimId,
      flooded_pct: floodData.flooded_pct,
      flood_confidence: floodData.confidence,
      enforce_claim_window: options.enforceClaimWindow,
    })
  );

  await runGuardedStep(db, claimId, "SCORE", "fraud_score", () =>
    toolFraudScore(db, { claim_id: claimId })
  );

  // DOSSIER state: build_dossier
  currentState = "DOSSIER";
  await setClaimState(db, claimId, "DOSSIER");

  const dossierEnv = await runGuardedStep(
    db,
    claimId,
    "DOSSIER",
    "build_dossier",
    () =>
      toolBuildDossier(db, {
        claim_id: claimId,
        injected_conflicts: options.injectedConflicts,
      })
  );

  const finalStatus: ClaimState =
    dossierEnv.data?.route === "parked" ? "PARKED" : "AWAITING_HUMAN";

  emitClaimEvent({
    type: "complete",
    claim_id: claimId,
    state: finalStatus,
    ts: new Date().toISOString(),
  });

  return {
    claim_id: claimId,
    status: finalStatus,
    dossier: dossierEnv.data ?? null,
    paused: false,
    needs_info: false,
    missing_slots: [],
  };
}
