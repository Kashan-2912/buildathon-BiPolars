import { DbClient, getSystemFlag } from "@/lib/db/client";
import { geminiNarrateDossier } from "@/lib/ai/gemini";
import { ToolEnvelope } from "@/lib/schemas/envelope";
import {
  BuildDossierInput,
  BuildDossierInputSchema,
  BuildDossierOutput,
  ConflictItem,
  CultivationCheckOutput,
  FloodMaskOutput,
  FraudScoreOutput,
  GetPlotOutput,
  NarrativeSentence,
  PhotoCheckOutput,
  PolicyRulesOutput,
} from "@/lib/schemas/tools";
import { executeTool } from "./base";
import { detectConflicts } from "./conflicts";
import { computeRouting } from "./routing";

/**
 * INV-5 / FR-20: Filters narrative sentences so ONLY sentences with >= 1 valid,
 * existing evidence_ref survive; all unsupported sentences are dropped.
 */
export function enforceEvidenceCitations(
  sentences: NarrativeSentence[],
  validEvidenceRefs: Set<string>
): { kept: NarrativeSentence[]; droppedCount: number } {
  const kept: NarrativeSentence[] = [];
  let droppedCount = 0;

  for (const s of sentences) {
    const resolved = (s.evidence_refs ?? []).filter((ref) =>
      validEvidenceRefs.has(ref)
    );
    if (s.sentence.trim().length > 0 && resolved.length > 0) {
      kept.push({
        sentence: s.sentence.trim(),
        evidence_refs: resolved,
        model_generated: s.model_generated,
      });
    } else {
      droppedCount += 1;
    }
  }

  return { kept, droppedCount };
}

export async function toolBuildDossier(
  db: DbClient,
  rawInput: BuildDossierInput & { injected_conflicts?: ConflictItem[] }
): Promise<ToolEnvelope<BuildDossierOutput>> {
  const input = BuildDossierInputSchema.parse(rawInput);

  return executeTool(
    { db, claimId: input.claim_id, bypassCache: true },
    {
      tool: "build_dossier",
      evidencePrefix: "dossier",
      input,
      handler: async () => {
        const claim = await db.get<{
          id: string;
          claim_code: string;
          crop_declared: string | null;
          loss_date: string | null;
          description_raw: string | null;
          status: string;
          requests_count: number;
          missing_slots_json: string;
          created_at: string;
        }>("SELECT * FROM claims WHERE id = ?", [input.claim_id]);

        if (!claim) {
          throw new Error(`Claim ${input.claim_id} not found`);
        }

        const runs = await db.all<{ tool: string; output_json: string }>(
          "SELECT tool, output_json FROM tool_runs WHERE claim_id = ? AND status = 'ok' ORDER BY started_at DESC",
          [input.claim_id]
        );

        const latestByTool = new Map<string, ToolEnvelope<unknown>>();
        for (const r of runs) {
          if (!latestByTool.has(r.tool)) {
            latestByTool.set(r.tool, JSON.parse(r.output_json));
          }
        }

        const plotEnv = latestByTool.get("get_plot") as
          | ToolEnvelope<GetPlotOutput>
          | undefined;
        const photoEnv = latestByTool.get("photo_check") as
          | ToolEnvelope<PhotoCheckOutput>
          | undefined;
        const floodEnv = latestByTool.get("flood_mask") as
          | ToolEnvelope<FloodMaskOutput>
          | undefined;
        const cultEnv = latestByTool.get("cultivation_check") as
          | ToolEnvelope<CultivationCheckOutput>
          | undefined;
        const policyEnv = latestByTool.get("policy_rules") as
          | ToolEnvelope<PolicyRulesOutput>
          | undefined;
        const fraudEnv = latestByTool.get("fraud_score") as
          | ToolEnvelope<FraudScoreOutput>
          | undefined;
        const intakeEnv = latestByTool.get("intake_parse");

        const detectedConflicts = detectConflicts({
          crop_declared: claim.crop_declared,
          loss_date: claim.loss_date,
          plot: plotEnv?.data ?? null,
          plot_ref: plotEnv?.evidence_ref ?? "ev:plot:none",
          photos: photoEnv?.data ?? null,
          photo_ref: photoEnv?.evidence_ref ?? "ev:photo:none",
          flood: floodEnv?.data ?? null,
          flood_ref: floodEnv?.evidence_ref ?? "ev:flood:none",
          cultivation: cultEnv?.data ?? null,
          cultivation_ref: cultEnv?.evidence_ref ?? "ev:cultivation:none",
        });

        const conflicts: ConflictItem[] = [
          ...detectedConflicts,
          ...(rawInput.injected_conflicts ?? []),
        ];

        const requireCropFlag = await getSystemFlag(
          db,
          "require_crop_confirmed",
          process.env.REQUIRE_CROP_CONFIRMED || "true"
        );
        const requireCropConfirmed = requireCropFlag === "true";

        const missingSlots = JSON.parse(claim.missing_slots_json || "[]") as string[];
        const routing = computeRouting({
          missing_evidence_after_two_requests:
            claim.status === "PARKED" ||
            (claim.requests_count >= 2 && missingSlots.length > 0),
          fraud_score: fraudEnv?.data?.score ?? 0,
          flooded_pct: floodEnv?.data?.flooded_pct ?? 0,
          flood_confidence: floodEnv?.data?.confidence ?? "low",
          conflicts,
          policy_eligible: policyEnv?.data?.eligible ?? false,
          policy_reasons: policyEnv?.data?.reasons ?? ["Policy data missing."],
          cultivation_status: cultEnv?.data?.status ?? "not_assessed",
          require_crop_confirmed: requireCropConfirmed,
        });

        const validRefs = new Set<string>();
        for (const env of latestByTool.values()) {
          if (env.evidence_ref) validRefs.add(env.evidence_ref);
        }

        const rawNarrative = await geminiNarrateDossier(db, input.claim_id, {
          plotCode: plotEnv?.data?.plot_code ?? "Unknown",
          district: plotEnv?.data?.district ?? "Punjab",
          floodedPct: floodEnv?.data?.flooded_pct ?? 0,
          floodedHa: floodEnv?.data?.flooded_ha ?? 0,
          floodConfidence: floodEnv?.data?.confidence ?? "low",
          cultivationStatus: cultEnv?.data?.status ?? "not_assessed",
          fraudScore: fraudEnv?.data?.score ?? 0,
          route: routing.route,
          eligible: policyEnv?.data?.eligible ?? false,
          noSatelliteImagery: Boolean(
            floodEnv?.data &&
              floodEnv.data.valid_pixel_share === 0 &&
              floodEnv.data.pre.dates.length === 0
          ),
          lossDate: claim.loss_date,
          conflicts,
          evidenceRefs: {
            intake: intakeEnv?.evidence_ref,
            plot: plotEnv?.evidence_ref,
            photo: photoEnv?.evidence_ref,
            flood: floodEnv?.evidence_ref,
            cultivation: cultEnv?.evidence_ref,
            policy: policyEnv?.evidence_ref,
            fraud: fraudEnv?.evidence_ref,
          },
        });

        const { kept, droppedCount } = enforceEvidenceCitations(
          rawNarrative,
          validRefs
        );

        const prevVersionRow = await db.get<{ max_v: number | null }>(
          "SELECT MAX(version) as max_v FROM dossiers WHERE claim_id = ?",
          [input.claim_id]
        );
        const version = (prevVersionRow?.max_v ?? 0) + 1;
        const dossierId = crypto.randomUUID();

        const dossierDocument = {
          dossier_id: dossierId,
          claim_id: input.claim_id,
          claim_code: claim.claim_code,
          version,
          generated_at: new Date().toISOString(),
          claim: {
            crop_declared: claim.crop_declared,
            loss_date: claim.loss_date,
            description_raw: claim.description_raw,
            created_at: claim.created_at,
          },
          plot: plotEnv?.data ?? null,
          photos: photoEnv?.data ?? null,
          flood_mask: floodEnv?.data ?? null,
          cultivation_check: cultEnv?.data ?? null,
          policy_rules: policyEnv?.data ?? null,
          fraud_score: fraudEnv?.data ?? null,
          conflicts,
          route: routing.route,
          route_reason: routing.reason,
          narrative: kept,
          evidence_refs_map: Object.fromEntries(
            Array.from(latestByTool.entries()).map(([tool, env]) => [
              env.evidence_ref,
              { tool, run_id: env.run_id, confidence: env.confidence },
            ])
          ),
        };

        await db.run(
          `INSERT INTO dossiers (id, claim_id, version, json, pdf_ref, route, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            dossierId,
            input.claim_id,
            version,
            JSON.stringify(dossierDocument),
            null,
            routing.route,
            new Date().toISOString(),
          ]
        );

        const nextStatus =
          routing.route === "parked" ? "PARKED" : "AWAITING_HUMAN";
        await db.run(
          `UPDATE claims
           SET route = ?, fraud_score = ?, status = ?, updated_at = ?
           WHERE id = ?`,
          [
            routing.route,
            fraudEnv?.data?.score ?? 0,
            nextStatus,
            new Date().toISOString(),
            input.claim_id,
          ]
        );

        const out: BuildDossierOutput = {
          dossier_id: dossierId,
          version,
          route: routing.route,
          route_reason: routing.reason,
          conflicts,
          narrative: kept,
          dropped_uncited_count: droppedCount,
        };

        return {
          data: out,
          confidence: floodEnv?.data?.confidence ?? "medium",
        };
      },
    }
  );
}
