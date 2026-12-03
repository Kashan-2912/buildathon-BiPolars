import { THRESHOLDS } from "@/config/thresholds";
import { ConfidenceLevel } from "@/lib/schemas/envelope";
import { ConflictItem, CultivationCheckOutput, RouteType } from "@/lib/schemas/tools";

export interface RoutingInput {
  missing_evidence_after_two_requests: boolean;
  fraud_score: number;
  flooded_pct: number;
  flood_confidence: ConfidenceLevel;
  conflicts: ConflictItem[];
  policy_eligible: boolean;
  policy_reasons: string[];
  cultivation_status: CultivationCheckOutput["status"];
  require_crop_confirmed: boolean;
}

export interface RoutingResult {
  route: RouteType;
  reason: string;
}

/**
 * SRD Section 17.6 Routing Precedence (first matching rule wins).
 * Strictly deterministic; LLM-derived signals (like VLM water_visible) can only add conflicts
 * or raise scrutiny (RAI-5) — never make a claim eligible for fast_track.
 */
export function computeRouting(input: RoutingInput): RoutingResult {
  const r = THRESHOLDS.routing;
  const noFlooding =
    input.flooded_pct < THRESHOLDS.flood_mask.no_flooding_pct_cutoff &&
    (input.flood_confidence === "medium" || input.flood_confidence === "high");

  // Order 1: Required evidence still missing after 2 requests -> parked
  if (input.missing_evidence_after_two_requests) {
    return {
      route: "parked",
      reason: "Required intake fields or evidence remained missing after 2 farmer requests.",
    };
  }

  // Order 2: Fraud >= 70; or no flooding on radar with confidence medium+; or >= 2 conflicts -> field_verification
  if (
    input.fraud_score >= r.field_verification_fraud_min ||
    noFlooding ||
    input.conflicts.length >= r.field_verification_min_conflicts
  ) {
    const triggers: string[] = [];
    if (input.fraud_score >= r.field_verification_fraud_min) {
      triggers.push(`fraud score ${input.fraud_score} >= ${r.field_verification_fraud_min}`);
    }
    if (noFlooding) {
      triggers.push(
        `no flooding on radar (${input.flooded_pct.toFixed(1)}% with ${input.flood_confidence} confidence)`
      );
    }
    if (input.conflicts.length >= r.field_verification_min_conflicts) {
      triggers.push(`${input.conflicts.length} evidence conflicts`);
    }
    return {
      route: "field_verification",
      reason: `Routed to field verification: ${triggers.join("; ")}.`,
    };
  }

  // Order 3: Policy ineligible -> standard, labelled with reasons
  if (!input.policy_eligible) {
    return {
      route: "standard",
      reason: `Policy ineligible: ${input.policy_reasons.join(" ")}`,
    };
  }

  // Order 4: Fraud 30..69; or exactly 1 conflict; or flood 5..49%; or confidence low; or crop not confirmed -> standard
  const midFraud =
    input.fraud_score >= r.standard_fraud_min &&
    input.fraud_score < r.field_verification_fraud_min;
  const exactlyOneConflict = input.conflicts.length === 1;
  const partialFlood =
    input.flooded_pct >= THRESHOLDS.flood_mask.no_flooding_pct_cutoff &&
    input.flooded_pct < r.fast_track_flood_min_pct;
  const lowConfidence = input.flood_confidence === "low";
  const cropUnconfirmed =
    input.require_crop_confirmed && input.cultivation_status !== "confirmed";

  if (
    midFraud ||
    exactlyOneConflict ||
    partialFlood ||
    lowConfidence ||
    cropUnconfirmed
  ) {
    const reasons: string[] = [];
    if (midFraud) reasons.push(`fraud score ${input.fraud_score} in 30-69 band`);
    if (exactlyOneConflict) reasons.push(`1 evidence conflict (${input.conflicts[0].conflict_id})`);
    if (partialFlood) reasons.push(`partial flooding (${input.flooded_pct.toFixed(1)}% < 50%)`);
    if (lowConfidence) reasons.push("low radar confidence");
    if (cropUnconfirmed) reasons.push(`crop cultivation status is ${input.cultivation_status}`);
    return {
      route: "standard",
      reason: `Routed to standard adjuster review: ${reasons.join("; ")}.`,
    };
  }

  // Order 5: Fraud < 30, flood >= 50%, crop confirmed (or Gate-2 flag off), 0 conflicts, confidence >= medium, eligible -> fast_track
  return {
    route: "fast_track",
    reason:
      "Evidence consistent: eligible policy, flood >= 50% with high/medium confidence, crop confirmed, 0 conflicts, fraud score < 30.",
  };
}
