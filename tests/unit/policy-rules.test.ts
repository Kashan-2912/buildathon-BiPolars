import { describe, it, expect } from "vitest";
import { evaluatePolicyRulesPure } from "@/lib/tools/policy_rules";

const basePolicy = {
  policy_no: "PK-2025-001",
  farmer_id: "farmer-001",
  crop: "rice",
  sum_insured: 200000,
  deductible_pct: 0.1,
  perils: ["flood"],
  start_date: "2025-05-01",
  end_date: "2025-11-30",
  status: "active",
};

describe("policy_rules deterministic arithmetic & eligibility", () => {
  it("computes indicative payout range correctly and clamps at 0", () => {
    const res = evaluatePolicyRulesPure({
      policy: basePolicy,
      claim_farmer_id: "farmer-001",
      crop_declared: "rice",
      loss_date: "2025-08-18",
      tenure_type: "owner",
      has_tenure_evidence: false,
      flooded_pct: 80,
    });

    // loss_low = 200000 * 0.8 * 0.5 = 80000; minus 20000 deductible = 60000
    // loss_high = 200000 * 0.8 * 1.0 = 160000; minus 20000 = 140000
    expect(res.eligible).toBe(true);
    expect(res.payout_range.low).toBe(60000);
    expect(res.payout_range.high).toBe(140000);

    const lowFlood = evaluatePolicyRulesPure({
      policy: basePolicy,
      claim_farmer_id: "farmer-001",
      crop_declared: "rice",
      loss_date: "2025-08-18",
      tenure_type: "owner",
      has_tenure_evidence: false,
      flooded_pct: 5,
    });
    expect(lowFlood.payout_range.low).toBe(0);
    expect(lowFlood.payout_range.high).toBe(0);
  });

  it("rejects expired policy or wrong crop", () => {
    const expired = evaluatePolicyRulesPure({
      policy: { ...basePolicy, status: "expired", end_date: "2025-08-01" },
      claim_farmer_id: "farmer-001",
      crop_declared: "rice",
      loss_date: "2025-08-18",
      tenure_type: "owner",
      has_tenure_evidence: false,
      flooded_pct: 70,
    });
    expect(expired.eligible).toBe(false);

    const wrongCrop = evaluatePolicyRulesPure({
      policy: basePolicy,
      claim_farmer_id: "farmer-001",
      crop_declared: "cotton",
      loss_date: "2025-08-18",
      tenure_type: "owner",
      has_tenure_evidence: false,
      flooded_pct: 70,
    });
    expect(wrongCrop.eligible).toBe(false);
  });

  it("flags tenant without evidence instead of rejecting (FR-18 / RAI-6)", () => {
    const res = evaluatePolicyRulesPure({
      policy: basePolicy,
      claim_farmer_id: "farmer-001",
      crop_declared: "rice",
      loss_date: "2025-08-18",
      tenure_type: "tenant",
      has_tenure_evidence: false,
      flooded_pct: 75,
    });
    expect(res.eligible).toBe(true);
    expect(res.flags.some((f) => f.includes("TENANCY_EVIDENCE_MISSING"))).toBe(true);
  });
});
