import { THRESHOLDS } from "@/config/thresholds";
import { DbClient } from "@/lib/db/client";
import { ToolEnvelope } from "@/lib/schemas/envelope";
import {
  PolicyRulesInput,
  PolicyRulesInputSchema,
  PolicyRulesOutput,
} from "@/lib/schemas/tools";
import { executeTool } from "./base";

export interface PurePolicyEvaluationInput {
  policy: {
    policy_no: string;
    farmer_id: string;
    crop: string;
    sum_insured: number;
    deductible_pct: number;
    perils: string[];
    start_date: string;
    end_date: string;
    status: string;
  } | null;
  claim_farmer_id: string | null;
  crop_declared: string | null;
  loss_date: string | null;
  filed_date?: string | null;
  enforce_claim_window?: boolean;
  tenure_type: "owner" | "tenant" | "sharecropper";
  has_tenure_evidence: boolean;
  flooded_pct: number;
}

export function evaluatePolicyRulesPure(
  input: PurePolicyEvaluationInput
): PolicyRulesOutput {
  const reasons: string[] = [];
  const flags: string[] = [];

  if (!input.policy) {
    return {
      eligible: false,
      reasons: ["No matching crop insurance policy found for this plot."],
      flags,
      sum_insured: 0,
      deductible_pct: 0,
      payout_range: {
        low: 0,
        high: 0,
        currency: "PKR",
        basis: "indicative",
      },
    };
  }

  const p = input.policy;

  if (p.status !== "active") {
    reasons.push(`Policy ${p.policy_no} status is "${p.status}", not active.`);
  }

  if (input.loss_date) {
    if (input.loss_date < p.start_date || input.loss_date > p.end_date) {
      reasons.push(
        `Loss date ${input.loss_date} is outside policy coverage (${p.start_date} to ${p.end_date}).`
      );
    }

    if (input.enforce_claim_window && input.filed_date) {
      const lossMs = new Date(`${input.loss_date}T00:00:00Z`).getTime();
      const filedMs = new Date(`${input.filed_date.slice(0, 10)}T00:00:00Z`).getTime();
      const daysDiff = Math.round((filedMs - lossMs) / 86400000);
      if (daysDiff > THRESHOLDS.policy_rules.claim_window_days) {
        reasons.push(
          `Claim filed ${daysDiff} days after loss date, exceeding the ${THRESHOLDS.policy_rules.claim_window_days}-day window.`
        );
      }
    }
  } else {
    reasons.push("Loss date missing; cannot verify coverage window.");
  }

  if (!p.perils.includes("flood")) {
    reasons.push("Policy does not include flood as a covered peril.");
  }

  if (
    input.crop_declared &&
    input.crop_declared.toLowerCase() !== p.crop.toLowerCase()
  ) {
    reasons.push(
      `Declared crop (${input.crop_declared}) differs from policy crop (${p.crop}).`
    );
  }

  if (input.claim_farmer_id && input.claim_farmer_id !== p.farmer_id) {
    reasons.push("Claimant farmer does not match the policy holder on record.");
  }

  // RAI-6 / FR-18: Tenant without evidence is flagged, NOT rejected
  if (
    (input.tenure_type === "tenant" || input.tenure_type === "sharecropper") &&
    !input.has_tenure_evidence
  ) {
    flags.push(
      "TENANCY_EVIDENCE_MISSING: Tenant/sharecropper claim lacks attached lease or patwari document; flagged for adjuster verification (not rejected)."
    );
  } else if (
    (input.tenure_type === "tenant" || input.tenure_type === "sharecropper") &&
    input.has_tenure_evidence
  ) {
    flags.push("TENANCY_EVIDENCE_PRESENT: Lease/tenancy evidence on file.");
  }

  const eligible = reasons.length === 0;
  const floodedFraction = Math.max(0, Math.min(1, input.flooded_pct / 100));
  const lossLow =
    p.sum_insured * floodedFraction * THRESHOLDS.policy_rules.loss_low_multiplier;
  const lossHigh =
    p.sum_insured * floodedFraction * THRESHOLDS.policy_rules.loss_high_multiplier;
  const deductibleAmt = p.deductible_pct * p.sum_insured;

  const payoutLow = eligible ? Math.round(Math.max(0, lossLow - deductibleAmt)) : 0;
  const payoutHigh = eligible ? Math.round(Math.max(0, lossHigh - deductibleAmt)) : 0;

  if (eligible) {
    reasons.push(
      `Policy ${p.policy_no} is active for ${p.crop} with flood coverage up to PKR ${p.sum_insured.toLocaleString("en-US")}.`
    );
  }

  return {
    eligible,
    reasons,
    flags,
    sum_insured: p.sum_insured,
    deductible_pct: p.deductible_pct,
    payout_range: {
      low: payoutLow,
      high: payoutHigh,
      currency: "PKR",
      basis: "indicative",
    },
  };
}

export async function toolPolicyRules(
  db: DbClient,
  rawInput: PolicyRulesInput & { enforce_claim_window?: boolean }
): Promise<ToolEnvelope<PolicyRulesOutput>> {
  const input = PolicyRulesInputSchema.parse(rawInput);

  return executeTool(
    { db, claimId: input.claim_id },
    {
      tool: "policy_rules",
      evidencePrefix: "policy",
      input,
      handler: async () => {
        const claim = await db.get<{
          farmer_id: string | null;
          plot_id: string | null;
          policy_id: string | null;
          crop_declared: string | null;
          loss_date: string | null;
          created_at: string;
        }>(
          "SELECT farmer_id, plot_id, policy_id, crop_declared, loss_date, created_at FROM claims WHERE id = ?",
          [input.claim_id]
        );

        const plot = claim?.plot_id
          ? await db.get<{
              farmer_id: string;
              tenure_evidence_ref: string | null;
            }>("SELECT farmer_id, tenure_evidence_ref FROM plots WHERE id = ?", [
              claim.plot_id,
            ])
          : null;

        const farmer = plot
          ? await db.get<{ tenure_type: "owner" | "tenant" | "sharecropper" }>(
              "SELECT tenure_type FROM farmers WHERE id = ?",
              [plot.farmer_id]
            )
          : null;

        const tenancyEv = await db.get<{ id: string }>(
          "SELECT id FROM evidence WHERE claim_id = ? AND type = 'tenancy_doc' LIMIT 1",
          [input.claim_id]
        );

        const policyRow = claim?.policy_id
          ? await db.get<{
              policy_no: string;
              farmer_id: string;
              crop: string;
              sum_insured: number;
              deductible_pct: number;
              perils_json: string;
              start_date: string;
              end_date: string;
              status: string;
            }>("SELECT * FROM policies WHERE id = ?", [claim.policy_id])
          : claim?.plot_id
            ? await db.get<{
                policy_no: string;
                farmer_id: string;
                crop: string;
                sum_insured: number;
                deductible_pct: number;
                perils_json: string;
                start_date: string;
                end_date: string;
                status: string;
              }>("SELECT * FROM policies WHERE plot_id = ? LIMIT 1", [
                claim.plot_id,
              ])
            : null;

        const out = evaluatePolicyRulesPure({
          policy: policyRow
            ? {
                policy_no: policyRow.policy_no,
                farmer_id: policyRow.farmer_id,
                crop: policyRow.crop,
                sum_insured: policyRow.sum_insured,
                deductible_pct: policyRow.deductible_pct,
                perils: JSON.parse(policyRow.perils_json) as string[],
                start_date: policyRow.start_date,
                end_date: policyRow.end_date,
                status: policyRow.status,
              }
            : null,
          claim_farmer_id: claim?.farmer_id ?? null,
          crop_declared: claim?.crop_declared ?? null,
          loss_date: claim?.loss_date ?? null,
          filed_date: claim?.created_at ?? null,
          enforce_claim_window: Boolean(rawInput.enforce_claim_window),
          tenure_type: farmer?.tenure_type ?? "owner",
          has_tenure_evidence: Boolean(plot?.tenure_evidence_ref || tenancyEv),
          flooded_pct: input.flooded_pct,
        });

        return {
          data: out,
          confidence: "high",
        };
      },
    }
  );
}
