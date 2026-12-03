import { THRESHOLDS } from "@/config/thresholds";
import { DbClient } from "@/lib/db/client";
import { ToolEnvelope } from "@/lib/schemas/envelope";
import {
  CultivationCheckOutput,
  FloodMaskOutput,
  FraudReason,
  FraudScoreInput,
  FraudScoreInputSchema,
  FraudScoreOutput,
  PhotoCheckOutput,
} from "@/lib/schemas/tools";
import { executeTool } from "./base";

export interface PureFraudEvaluationInput {
  photos: PhotoCheckOutput | null;
  photo_evidence_ref: string;
  any_before_loss_date: boolean;
  flood: FloodMaskOutput | null;
  flood_evidence_ref: string;
  cultivation: CultivationCheckOutput | null;
  cultivation_evidence_ref: string;
  has_duplicate_claim_overlap: boolean;
  duplicate_claim_ref: string;
}

export function evaluateFraudScorePure(
  input: PureFraudEvaluationInput
): FraudScoreOutput {
  const rules = THRESHOLDS.fraud_score.rules;
  const reasons: FraudReason[] = [];

  const photos = input.photos?.photos ?? [];

  // R1: Photo GPS over 2 km (all photos with GPS > 2000m) -> 30; 500m to 2 km -> 15
  const gpsPhotos = photos.filter((p) => p.distance_m !== null);
  if (gpsPhotos.length > 0) {
    const allOver2km = gpsPhotos.every(
      (p) => (p.distance_m as number) > THRESHOLDS.photo_check.distance_warn_m
    );
    const anyWarn = gpsPhotos.some(
      (p) =>
        (p.distance_m as number) > THRESHOLDS.photo_check.distance_ok_m &&
        (p.distance_m as number) <= THRESHOLDS.photo_check.distance_warn_m
    );
    const anyOver2km = gpsPhotos.some(
      (p) => (p.distance_m as number) > THRESHOLDS.photo_check.distance_warn_m
    );

    if (allOver2km) {
      reasons.push({
        rule_id: "R1",
        points: rules.r1_gps_mismatch_gt_2km,
        evidence_ref: input.photo_evidence_ref,
        text: `All submitted photo GPS coordinates are >${THRESHOLDS.photo_check.distance_warn_m} m from the insured plot polygon.`,
      });
    } else if (anyWarn || anyOver2km) {
      reasons.push({
        rule_id: "R1",
        points: rules.r1_gps_warn_500m_to_2km,
        evidence_ref: input.photo_evidence_ref,
        text: `Photo GPS coordinates fall in the 500 m to 2 km warning distance band from the plot polygon.`,
      });
    }
  }

  // R2: Photo reused from another claim (40) or duplicate within same claim (10)
  const hasCrossClaimDup = photos.some((p) => p.dup_scope === "cross_claim");
  const hasWithinClaimDup = photos.some((p) => p.dup_scope === "within_claim");
  if (hasCrossClaimDup) {
    reasons.push({
      rule_id: "R2",
      points: rules.r2_photo_reused_cross_claim,
      evidence_ref: input.photo_evidence_ref,
      text: "Submitted photo matches an image previously filed in another claim (SHA-256 or perceptual hash match).",
    });
  } else if (hasWithinClaimDup) {
    reasons.push({
      rule_id: "R2",
      points: rules.r2_photo_dup_within_claim,
      evidence_ref: input.photo_evidence_ref,
      text: "Duplicate photo detected within the same claim submission.",
    });
  }

  // R3: No flooding on radar: flooded_pct < 5 with confidence medium or higher -> 30
  if (
    input.flood &&
    input.flood.flooded_pct < THRESHOLDS.flood_mask.no_flooding_pct_cutoff &&
    (input.flood.confidence === "medium" || input.flood.confidence === "high")
  ) {
    reasons.push({
      rule_id: "R3",
      points: rules.r3_no_flooding_radar,
      evidence_ref: input.flood_evidence_ref,
      text: `Sentinel-1 radar shows ${input.flood.flooded_pct.toFixed(1)}% flooding (<${THRESHOLDS.flood_mask.no_flooding_pct_cutoff}%) with ${input.flood.confidence} confidence.`,
    });
  }

  // R4: Cultivation check: not_detected -> 20
  if (input.cultivation && input.cultivation.status === "not_detected") {
    reasons.push({
      rule_id: "R4",
      points: rules.r4_cultivation_not_detected,
      evidence_ref: input.cultivation_evidence_ref,
      text: "90-day Sentinel-1 VH vegetation curve shows flat backscatter (crop cultivation not detected).",
    });
  }

  // R5: Duplicate claim on the same plot with overlapping loss window -> 30
  if (input.has_duplicate_claim_overlap) {
    reasons.push({
      rule_id: "R5",
      points: rules.r5_duplicate_claim_overlap,
      evidence_ref: input.duplicate_claim_ref,
      text: "An earlier active or processed claim already exists on the same plot with an overlapping loss date window.",
    });
  }

  // R6: Photo timestamp earlier than the loss date -> 20
  if (input.any_before_loss_date) {
    reasons.push({
      rule_id: "R6",
      points: rules.r6_photo_before_loss_date,
      evidence_ref: input.photo_evidence_ref,
      text: "Photo EXIF capture timestamp predates the declared flood loss date.",
    });
  }

  // R7: No photo has metadata -> 5 (low-weight flag, never proof of fraud)
  if (photos.length > 0 && input.photos?.any_missing_metadata) {
    reasons.push({
      rule_id: "R7",
      points: rules.r7_no_photo_metadata,
      evidence_ref: input.photo_evidence_ref,
      text: "No photo contains EXIF GPS/timestamp metadata (low-weight check; messaging apps commonly strip metadata).",
    });
  }

  const rawTotal = reasons.reduce((acc, r) => acc + r.points, 0);
  const capped = rawTotal > THRESHOLDS.fraud_score.max_score;
  const score = Math.min(THRESHOLDS.fraud_score.max_score, rawTotal);

  return {
    score,
    reasons,
    capped,
  };
}

export async function findOverlappingPlotClaim(
  db: DbClient,
  claimId: string,
  plotId: string | null,
  lossDate: string | null
): Promise<string | null> {
  if (!plotId || !lossDate) return null;
  const candidates = await db.all<{
    id: string;
    claim_code: string;
    loss_date: string | null;
    created_at: string;
  }>(
    "SELECT id, claim_code, loss_date, created_at FROM claims WHERE plot_id = ? AND id != ? AND status != 'PARKED'",
    [plotId, claimId]
  );

  const currentClaim = await db.get<{ created_at: string }>(
    "SELECT created_at FROM claims WHERE id = ?",
    [claimId]
  );

  const targetMs = new Date(`${lossDate}T00:00:00Z`).getTime();
  for (const c of candidates) {
    if (!c.loss_date) continue;
    const otherMs = new Date(`${c.loss_date}T00:00:00Z`).getTime();
    const diffDays = Math.abs(Math.round((targetMs - otherMs) / 86400000));
    if (diffDays <= 14) {
      // Only flag the later claim so the original claim S-01 isn't penalised for S-09 arriving after it
      if (
        !currentClaim ||
        c.created_at < currentClaim.created_at ||
        (c.created_at === currentClaim.created_at && c.id < claimId)
      ) {
        return c.claim_code;
      }
    }
  }
  return null;
}

export async function toolFraudScore(
  db: DbClient,
  rawInput: FraudScoreInput
): Promise<ToolEnvelope<FraudScoreOutput>> {
  const input = FraudScoreInputSchema.parse(rawInput);

  return executeTool(
    { db, claimId: input.claim_id },
    {
      tool: "fraud_score",
      evidencePrefix: "fraud",
      input,
      handler: async () => {
        const claim = await db.get<{
          plot_id: string | null;
          loss_date: string | null;
        }>("SELECT plot_id, loss_date FROM claims WHERE id = ?", [input.claim_id]);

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

        const photoEnv = latestByTool.get("photo_check") as
          | ToolEnvelope<PhotoCheckOutput>
          | undefined;
        const floodEnv = latestByTool.get("flood_mask") as
          | ToolEnvelope<FloodMaskOutput>
          | undefined;
        const cultEnv = latestByTool.get("cultivation_check") as
          | ToolEnvelope<CultivationCheckOutput>
          | undefined;

        const dupClaimCode = await findOverlappingPlotClaim(
          db,
          input.claim_id,
          claim?.plot_id ?? null,
          claim?.loss_date ?? null
        );

        const out = evaluateFraudScorePure({
          photos: photoEnv?.data ?? null,
          photo_evidence_ref: photoEnv?.evidence_ref ?? "ev:photo:none",
          any_before_loss_date: photoEnv?.data?.any_before_loss_date ?? false,
          flood: floodEnv?.data ?? null,
          flood_evidence_ref: floodEnv?.evidence_ref ?? "ev:flood:none",
          cultivation: cultEnv?.data ?? null,
          cultivation_evidence_ref: cultEnv?.evidence_ref ?? "ev:cultivation:none",
          has_duplicate_claim_overlap: dupClaimCode !== null,
          duplicate_claim_ref: dupClaimCode
            ? `ev:claim:${dupClaimCode}`
            : "ev:claim:none",
        });

        await db.run(
          "UPDATE claims SET fraud_score = ?, updated_at = ? WHERE id = ?",
          [out.score, new Date().toISOString(), input.claim_id]
        );

        return {
          data: out,
          confidence: "high",
        };
      },
    }
  );
}
