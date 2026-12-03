import { describe, it, expect } from "vitest";
import { evaluateFraudScorePure } from "@/lib/tools/fraud_score";
import { FloodMaskOutput, PhotoCheckItem, PhotoCheckOutput } from "@/lib/schemas/tools";

function makePhoto(overrides: Partial<PhotoCheckItem> = {}): PhotoCheckItem {
  return {
    evidence_id: "ev-1",
    gps: { lat: 30.073, lng: 71.192, source: "exif" },
    taken_at: "2025-08-19T10:00:00Z",
    distance_m: 0,
    distance_band: "ok",
    duplicate_of: null,
    dup_scope: "none",
    sha256: "abc",
    phash: "0000000000000000",
    has_exif_metadata: true,
    vlm: null,
    ...overrides,
  };
}

function makeFlood(pct: number, confidence: "high" | "medium" | "low" = "high"): FloodMaskOutput {
  return {
    flooded_pct: pct,
    flooded_ha: 1.5,
    valid_pixel_share: 0.95,
    pre: { dates: ["2025-08-14"], orbit: 107, pass: "DESCENDING" },
    post: { dates: ["2025-08-20"], orbit: 107, pass: "DESCENDING" },
    gap_days: 6,
    thresholds: {},
    thumbs: { pre: "", post: "", mask: "" },
    source: "precomputed",
    limitations: [],
    confidence,
  };
}

describe("fraud_score rules R1-R7 boundary tests", () => {
  it("R1 boundary: 500m = 0, 501m = 15, 2000m = 15, 2001m = 30", () => {
    const basePhotos = (d: number): PhotoCheckOutput => ({
      photos: [makePhoto({ distance_m: d, distance_band: d <= 500 ? "ok" : d <= 2000 ? "warn" : "mismatch" })],
      any_missing_metadata: false,
      any_before_loss_date: false,
    });

    expect(
      evaluateFraudScorePure({
        photos: basePhotos(500),
        photo_evidence_ref: "ev:photo:1",
        any_before_loss_date: false,
        flood: makeFlood(60),
        flood_evidence_ref: "ev:flood:1",
        cultivation: null,
        cultivation_evidence_ref: "ev:cult:1",
        has_duplicate_claim_overlap: false,
        duplicate_claim_ref: "ev:claim:none",
      }).score
    ).toBe(0);

    expect(
      evaluateFraudScorePure({
        photos: basePhotos(501),
        photo_evidence_ref: "ev:photo:1",
        any_before_loss_date: false,
        flood: makeFlood(60),
        flood_evidence_ref: "ev:flood:1",
        cultivation: null,
        cultivation_evidence_ref: "ev:cult:1",
        has_duplicate_claim_overlap: false,
        duplicate_claim_ref: "ev:claim:none",
      }).score
    ).toBe(15);

    expect(
      evaluateFraudScorePure({
        photos: basePhotos(2000),
        photo_evidence_ref: "ev:photo:1",
        any_before_loss_date: false,
        flood: makeFlood(60),
        flood_evidence_ref: "ev:flood:1",
        cultivation: null,
        cultivation_evidence_ref: "ev:cult:1",
        has_duplicate_claim_overlap: false,
        duplicate_claim_ref: "ev:claim:none",
      }).score
    ).toBe(15);

    expect(
      evaluateFraudScorePure({
        photos: basePhotos(2001),
        photo_evidence_ref: "ev:photo:1",
        any_before_loss_date: false,
        flood: makeFlood(60),
        flood_evidence_ref: "ev:flood:1",
        cultivation: null,
        cultivation_evidence_ref: "ev:cult:1",
        has_duplicate_claim_overlap: false,
        duplicate_claim_ref: "ev:claim:none",
      }).score
    ).toBe(30);
  });

  it("R3 boundary: 4.9% medium/high = 30, 5.0% = 0, low confidence never fires R3", () => {
    const run = (pct: number, conf: "high" | "medium" | "low") =>
      evaluateFraudScorePure({
        photos: { photos: [makePhoto()], any_missing_metadata: false, any_before_loss_date: false },
        photo_evidence_ref: "ev:photo:1",
        any_before_loss_date: false,
        flood: makeFlood(pct, conf),
        flood_evidence_ref: "ev:flood:1",
        cultivation: null,
        cultivation_evidence_ref: "ev:cult:1",
        has_duplicate_claim_overlap: false,
        duplicate_claim_ref: "ev:claim:none",
      }).score;

    expect(run(4.9, "medium")).toBe(30);
    expect(run(5.0, "high")).toBe(0);
    expect(run(1.0, "low")).toBe(0);
  });

  it("Sanity check: reused photo on a dry plot scores exactly 70", () => {
    const res = evaluateFraudScorePure({
      photos: {
        photos: [makePhoto({ dup_scope: "cross_claim", duplicate_of: "ev-orig" })],
        any_missing_metadata: false,
        any_before_loss_date: false,
      },
      photo_evidence_ref: "ev:photo:1",
      any_before_loss_date: false,
      flood: makeFlood(1.8, "high"),
      flood_evidence_ref: "ev:flood:1",
      cultivation: null,
      cultivation_evidence_ref: "ev:cult:1",
      has_duplicate_claim_overlap: false,
      duplicate_claim_ref: "ev:claim:none",
    });

    expect(res.score).toBe(70);
    expect(res.reasons.map((r) => r.rule_id)).toEqual(["R2", "R3"]);
  });

  it("Caps total fraud score at 100", () => {
    const res = evaluateFraudScorePure({
      photos: {
        photos: [makePhoto({ distance_m: 5000, distance_band: "mismatch", dup_scope: "cross_claim", duplicate_of: "ev-0" })],
        any_missing_metadata: true,
        any_before_loss_date: true,
      },
      photo_evidence_ref: "ev:photo:1",
      any_before_loss_date: true,
      flood: makeFlood(0, "high"),
      flood_evidence_ref: "ev:flood:1",
      cultivation: { status: "not_detected", vh_series: [], amplitude_db: 0.2, trend_db: 0, method: "VH" },
      cultivation_evidence_ref: "ev:cult:1",
      has_duplicate_claim_overlap: true,
      duplicate_claim_ref: "ev:claim:S-01",
    });

    expect(res.score).toBe(100);
    expect(res.capped).toBe(true);
  });
});
