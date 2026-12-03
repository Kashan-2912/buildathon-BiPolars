import { describe, it, expect } from "vitest";
import { computeRouting } from "@/lib/tools/routing";

describe("SRD 17.6 routing precedence", () => {
  it("Order 1: missing evidence after 2 requests -> parked", () => {
    const res = computeRouting({
      missing_evidence_after_two_requests: true,
      fraud_score: 0,
      flooded_pct: 80,
      flood_confidence: "high",
      conflicts: [],
      policy_eligible: true,
      policy_reasons: [],
      cultivation_status: "confirmed",
      require_crop_confirmed: true,
    });
    expect(res.route).toBe("parked");
  });

  it("Order 2: fraud 70 -> field_verification; fraud 69 -> standard", () => {
    const at70 = computeRouting({
      missing_evidence_after_two_requests: false,
      fraud_score: 70,
      flooded_pct: 60,
      flood_confidence: "high",
      conflicts: [],
      policy_eligible: true,
      policy_reasons: [],
      cultivation_status: "confirmed",
      require_crop_confirmed: true,
    });
    expect(at70.route).toBe("field_verification");

    const at69 = computeRouting({
      missing_evidence_after_two_requests: false,
      fraud_score: 69,
      flooded_pct: 60,
      flood_confidence: "high",
      conflicts: [],
      policy_eligible: true,
      policy_reasons: [],
      cultivation_status: "confirmed",
      require_crop_confirmed: true,
    });
    expect(at69.route).toBe("standard");
  });

  it("Order 2 vs Order 4: dry plot with low confidence does NOT trigger no-flooding field_verification", () => {
    const res = computeRouting({
      missing_evidence_after_two_requests: false,
      fraud_score: 0,
      flooded_pct: 2.0,
      flood_confidence: "low",
      conflicts: [],
      policy_eligible: true,
      policy_reasons: [],
      cultivation_status: "confirmed",
      require_crop_confirmed: true,
    });
    expect(res.route).toBe("standard");
  });

  it("Order 3: policy ineligible -> standard", () => {
    const res = computeRouting({
      missing_evidence_after_two_requests: false,
      fraud_score: 0,
      flooded_pct: 80,
      flood_confidence: "high",
      conflicts: [],
      policy_eligible: false,
      policy_reasons: ["Expired"],
      cultivation_status: "confirmed",
      require_crop_confirmed: true,
    });
    expect(res.route).toBe("standard");
    expect(res.reason).toContain("ineligible");
  });

  it("Order 5: clean 50%+ flooded, crop confirmed, eligible, 0 conflicts -> fast_track", () => {
    const res = computeRouting({
      missing_evidence_after_two_requests: false,
      fraud_score: 5,
      flooded_pct: 50,
      flood_confidence: "medium",
      conflicts: [],
      policy_eligible: true,
      policy_reasons: [],
      cultivation_status: "confirmed",
      require_crop_confirmed: true,
    });
    expect(res.route).toBe("fast_track");
  });

  it("Gate-2 REQUIRE_CROP_CONFIRMED=false allows fast_track with not_assessed cultivation", () => {
    const res = computeRouting({
      missing_evidence_after_two_requests: false,
      fraud_score: 0,
      flooded_pct: 75,
      flood_confidence: "high",
      conflicts: [],
      policy_eligible: true,
      policy_reasons: [],
      cultivation_status: "not_assessed",
      require_crop_confirmed: false,
    });
    expect(res.route).toBe("fast_track");
  });
});
