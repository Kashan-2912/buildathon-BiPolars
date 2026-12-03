import { THRESHOLDS } from "@/config/thresholds";
import {
  ConflictItem,
  CultivationCheckOutput,
  FloodMaskOutput,
  GetPlotOutput,
  PhotoCheckOutput,
} from "@/lib/schemas/tools";

export interface ConflictDetectionInput {
  crop_declared: string | null;
  loss_date: string | null;
  plot: GetPlotOutput | null;
  plot_ref: string;
  photos: PhotoCheckOutput | null;
  photo_ref: string;
  flood: FloodMaskOutput | null;
  flood_ref: string;
  cultivation: CultivationCheckOutput | null;
  cultivation_ref: string;
}

/**
 * Deterministic Conflict Catalogue (SRD Section 16: C-01 through C-07).
 * Conflicts are recorded and highlighted in the dossier, never resolved silently.
 */
export function detectConflicts(input: ConflictDetectionInput): ConflictItem[] {
  const conflicts: ConflictItem[] = [];
  const photos = input.photos?.photos ?? [];

  // C-01: A photo shows water (VLM water_visible) but radar flooded % is under 5 with confidence medium or higher
  const anyWaterPhoto = photos.some((p) => p.vlm?.water_visible === true);
  if (
    anyWaterPhoto &&
    input.flood &&
    input.flood.flooded_pct < THRESHOLDS.flood_mask.no_flooding_pct_cutoff &&
    (input.flood.confidence === "medium" || input.flood.confidence === "high")
  ) {
    conflicts.push({
      conflict_id: "C-01",
      severity: "High",
      title: "Photo shows water vs. dry Sentinel-1 radar",
      detail: `Field photo shows visible standing water, but Sentinel-1 radar reports only ${input.flood.flooded_pct.toFixed(1)}% flooded with ${input.flood.confidence} confidence.`,
      evidence_refs: [input.photo_ref, input.flood_ref],
    });
  }

  // C-02: Radar shows flooding (>= 5%) but all photos with GPS are in the mismatch distance band (> 2 km)
  const gpsPhotos = photos.filter((p) => p.gps !== null);
  const allMismatch =
    gpsPhotos.length > 0 &&
    gpsPhotos.every((p) => p.distance_band === "mismatch");
  if (
    input.flood &&
    input.flood.flooded_pct >= THRESHOLDS.flood_mask.no_flooding_pct_cutoff &&
    allMismatch
  ) {
    conflicts.push({
      conflict_id: "C-02",
      severity: "Medium",
      title: "Flooded plot vs. off-plot photo GPS",
      detail: `Radar indicates ${input.flood.flooded_pct.toFixed(1)}% flooding, but all submitted photo GPS pins are >${THRESHOLDS.photo_check.distance_warn_m} m away from the plot.`,
      evidence_refs: [input.flood_ref, input.photo_ref],
    });
  }

  // C-03: Declared crop differs from the policy crop
  if (
    input.crop_declared &&
    input.plot?.policy?.crop &&
    input.crop_declared.toLowerCase() !== input.plot.policy.crop.toLowerCase()
  ) {
    conflicts.push({
      conflict_id: "C-03",
      severity: "Medium",
      title: "Declared crop differs from policy crop",
      detail: `Claimed crop "${input.crop_declared}" does not match insured crop "${input.plot.policy.crop}" on policy ${input.plot.policy.policy_no}.`,
      evidence_refs: [input.plot_ref],
    });
  }

  // C-04: Cultivation check says not_detected but the claim asserts a standing crop
  if (input.cultivation?.status === "not_detected" && input.crop_declared) {
    conflicts.push({
      conflict_id: "C-04",
      severity: "Medium",
      title: "Standing crop unconfirmed in VH time series",
      detail: `Claim declares standing ${input.crop_declared}, but 90-day pre-loss Sentinel-1 VH series did not detect vegetation growth.`,
      evidence_refs: [input.cultivation_ref],
    });
  }

  // C-05: No Sentinel-1 pass within the allowed window around the loss date
  if (
    input.flood &&
    (input.flood.pre.dates.length === 0 ||
      input.flood.post.dates.length === 0 ||
      (input.flood.gap_days !== null &&
        input.flood.gap_days > THRESHOLDS.flood_mask.confidence.low_max_gap_days))
  ) {
    conflicts.push({
      conflict_id: "C-05",
      severity: "Medium",
      title: "No timely Sentinel-1 radar pass",
      detail:
        "No matching pre/post Sentinel-1 acquisition pair fell within the allowed window around the loss date.",
      evidence_refs: [input.flood_ref],
    });
  }

  // C-06: A photo duplicates one from another claim
  if (photos.some((p) => p.dup_scope === "cross_claim")) {
    conflicts.push({
      conflict_id: "C-06",
      severity: "High",
      title: "Cross-claim duplicate photo detected",
      detail:
        "A submitted photo matches an image already used in a previous claim (SHA-256 / perceptual hash match).",
      evidence_refs: [input.photo_ref],
    });
  }

  // C-07: Loss date falls before the policy start date
  if (
    input.loss_date &&
    input.plot?.policy?.start_date &&
    input.loss_date < input.plot.policy.start_date
  ) {
    conflicts.push({
      conflict_id: "C-07",
      severity: "High",
      title: "Loss date predates policy start",
      detail: `Reported loss date ${input.loss_date} falls before policy start date ${input.plot.policy.start_date}.`,
      evidence_refs: [input.plot_ref],
    });
  }

  return conflicts;
}
