import { z } from "zod";
import { isValidCalendarDate } from "@/lib/validation/validators";
import { ConfidenceSchema } from "./envelope";

export const ClaimStateSchema = z.enum([
  "RECEIVED",
  "INTAKE_PARSED",
  "NEEDS_INFO",
  "EVIDENCE",
  "ANALYSIS",
  "RECONCILE",
  "SCORE",
  "DOSSIER",
  "AWAITING_HUMAN",
  "DECIDED",
  "CLOSED",
  "PARKED",
  "PAUSED",
]);
export type ClaimState = z.infer<typeof ClaimStateSchema>;

export const RouteTypeSchema = z.enum([
  "fast_track",
  "standard",
  "field_verification",
  "parked",
]);
export type RouteType = z.infer<typeof RouteTypeSchema>;

export const MissingSlotSchema = z.enum([
  "plot_code",
  "loss_date",
  "crop",
  "photo",
  "location",
  "photo_doc",
]);
export type MissingSlot = z.infer<typeof MissingSlotSchema>;

// 1. intake_parse
export const IntakeParseInputSchema = z.object({
  session_claim_id: z.string().min(1),
  text: z.string().optional(),
  audio_ref: z.string().optional(),
  audio_base64: z.string().optional(),
  audio_mime_type: z.string().optional(),
  farmer_identifier: z.string().optional(),
});
export type IntakeParseInput = z.infer<typeof IntakeParseInputSchema>;

export const IntakeParseOutputSchema = z.object({
  farmer_hash: z.string(),
  plot_code: z.string().nullable(),
  crop: z.string().nullable(),
  loss_date: z
    .string()
    .refine(isValidCalendarDate, "Valid ISO calendar date YYYY-MM-DD required")
    .nullable(),
  description: z.string(),
  missing: z.array(MissingSlotSchema),
  ambiguities: z.array(
    z.object({
      field: z.string(),
      note: z.string(),
    })
  ),
  transcript: z.string().nullable(),
  language: z.enum(["ur", "pa", "en", "mixed"]),
  injection_detected: z.boolean().optional(),
});
export type IntakeParseOutput = z.infer<typeof IntakeParseOutputSchema>;

// 2. get_plot
export const GetPlotInputSchema = z.object({
  plot_code: z.string().min(1),
});
export type GetPlotInput = z.infer<typeof GetPlotInputSchema>;

export const PolicySummarySchema = z.object({
  policy_no: z.string(),
  crop: z.string(),
  sum_insured: z.number(),
  deductible_pct: z.number(),
  perils: z.array(z.string()),
  start_date: z.string(),
  end_date: z.string(),
  status: z.string(),
});

export const GetPlotOutputSchema = z.object({
  plot_id: z.string(),
  plot_code: z.string(),
  farmer_id: z.string(),
  geom_geojson: z.any(),
  area_ha: z.number(),
  district: z.string(),
  declared_crop: z.string(),
  tenure_type: z.enum(["owner", "tenant", "sharecropper"]),
  tenure_evidence_ref: z.string().nullable(),
  policy: PolicySummarySchema.nullable(),
});
export type GetPlotOutput = z.infer<typeof GetPlotOutputSchema>;

// 3. photo_check
export const PhotoCheckInputSchema = z.object({
  claim_id: z.string().min(1),
  evidence_ids: z.array(z.string()),
});
export type PhotoCheckInput = z.infer<typeof PhotoCheckInputSchema>;

export const PhotoVisionSchema = z.object({
  water_visible: z.boolean(),
  description: z.string(),
  quality_flags: z.array(z.string()),
  text_in_image: z.string().nullable(),
  model_generated: z.literal(true),
});

export const PhotoCheckItemSchema = z.object({
  evidence_id: z.string(),
  gps: z
    .object({
      lat: z.number(),
      lng: z.number(),
      source: z.enum(["exif", "browser_fallback"]),
    })
    .nullable(),
  taken_at: z.string().nullable(),
  distance_m: z.number().nullable(),
  distance_band: z.enum(["ok", "warn", "mismatch", "unknown"]),
  duplicate_of: z.string().nullable(),
  dup_scope: z.enum(["none", "within_claim", "cross_claim"]),
  sha256: z.string(),
  phash: z.string().nullable(),
  has_exif_metadata: z.boolean(),
  vlm: PhotoVisionSchema.nullable(),
});
export type PhotoCheckItem = z.infer<typeof PhotoCheckItemSchema>;

export const PhotoCheckOutputSchema = z.object({
  photos: z.array(PhotoCheckItemSchema),
  any_missing_metadata: z.boolean(),
  any_before_loss_date: z.boolean(),
});
export type PhotoCheckOutput = z.infer<typeof PhotoCheckOutputSchema>;

// 4. flood_mask
export const FloodMaskInputSchema = z.object({
  plot_id: z.string().min(1),
  loss_date: z
    .string()
    .refine(isValidCalendarDate, "Valid ISO calendar date YYYY-MM-DD required"),
  mode: z.enum(["cached", "live"]),
});
export type FloodMaskInput = z.infer<typeof FloodMaskInputSchema>;

export const RadarPassInfoSchema = z.object({
  dates: z.array(z.string()),
  orbit: z.number().nullable(),
  pass: z.enum(["ASCENDING", "DESCENDING"]).nullable(),
});

export const FloodMaskOutputSchema = z.object({
  flooded_pct: z.number(),
  flooded_ha: z.number(),
  valid_pixel_share: z.number(),
  pre: RadarPassInfoSchema,
  post: RadarPassInfoSchema,
  gap_days: z.number().nullable(),
  thresholds: z.record(z.string(), z.union([z.number(), z.string()])),
  thumbs: z.object({
    pre: z.string(),
    post: z.string(),
    mask: z.string(),
  }),
  source: z.enum(["live", "precomputed"]),
  limitations: z.array(z.string()),
  confidence: ConfidenceSchema,
});
export type FloodMaskOutput = z.infer<typeof FloodMaskOutputSchema>;

// 5. cultivation_check
export const CultivationCheckInputSchema = z.object({
  plot_id: z.string().min(1),
  loss_date: z
    .string()
    .refine(isValidCalendarDate, "Valid ISO calendar date YYYY-MM-DD required"),
});
export type CultivationCheckInput = z.infer<typeof CultivationCheckInputSchema>;

export const CultivationCheckOutputSchema = z.object({
  status: z.enum(["confirmed", "uncertain", "not_detected", "not_assessed"]),
  vh_series: z.array(
    z.object({
      date: z.string(),
      db: z.number(),
    })
  ),
  amplitude_db: z.number(),
  trend_db: z.number(),
  method: z.string(),
});
export type CultivationCheckOutput = z.infer<typeof CultivationCheckOutputSchema>;

// 6. policy_rules
export const PolicyRulesInputSchema = z.object({
  claim_id: z.string().min(1),
  flooded_pct: z.number(),
  flood_confidence: ConfidenceSchema,
});
export type PolicyRulesInput = z.infer<typeof PolicyRulesInputSchema>;

export const PolicyRulesOutputSchema = z.object({
  eligible: z.boolean(),
  reasons: z.array(z.string()),
  flags: z.array(z.string()),
  sum_insured: z.number(),
  deductible_pct: z.number(),
  payout_range: z.object({
    low: z.number(),
    high: z.number(),
    currency: z.literal("PKR"),
    basis: z.literal("indicative"),
  }),
});
export type PolicyRulesOutput = z.infer<typeof PolicyRulesOutputSchema>;

// 7. fraud_score
export const FraudScoreInputSchema = z.object({
  claim_id: z.string().min(1),
});
export type FraudScoreInput = z.infer<typeof FraudScoreInputSchema>;

export const FraudReasonSchema = z.object({
  rule_id: z.enum(["R1", "R2", "R3", "R4", "R5", "R6", "R7"]),
  points: z.number(),
  evidence_ref: z.string(),
  text: z.string(),
});
export type FraudReason = z.infer<typeof FraudReasonSchema>;

export const FraudScoreOutputSchema = z.object({
  score: z.number().min(0).max(100),
  reasons: z.array(FraudReasonSchema),
  capped: z.boolean(),
});
export type FraudScoreOutput = z.infer<typeof FraudScoreOutputSchema>;

// 8. build_dossier
export const ConflictItemSchema = z.object({
  conflict_id: z.enum(["C-01", "C-02", "C-03", "C-04", "C-05", "C-06", "C-07"]),
  severity: z.enum(["High", "Medium"]),
  title: z.string(),
  detail: z.string(),
  evidence_refs: z.array(z.string()),
});
export type ConflictItem = z.infer<typeof ConflictItemSchema>;

export const NarrativeSentenceSchema = z.object({
  sentence: z.string(),
  evidence_refs: z.array(z.string()).min(1),
  model_generated: z.boolean(),
});
export type NarrativeSentence = z.infer<typeof NarrativeSentenceSchema>;

export const BuildDossierInputSchema = z.object({
  claim_id: z.string().min(1),
});
export type BuildDossierInput = z.infer<typeof BuildDossierInputSchema>;

export const BuildDossierOutputSchema = z.object({
  dossier_id: z.string(),
  version: z.number(),
  route: RouteTypeSchema,
  route_reason: z.string(),
  conflicts: z.array(ConflictItemSchema),
  narrative: z.array(NarrativeSentenceSchema),
  dropped_uncited_count: z.number(),
});
export type BuildDossierOutput = z.infer<typeof BuildDossierOutputSchema>;

// 9. request_more
export const RequestMoreInputSchema = z.object({
  claim_id: z.string().min(1),
  missing: z.array(MissingSlotSchema).min(1),
  attempt: z.number().int().min(1),
  latest_user_message: z.string().optional(),
  injection_detected: z.boolean().optional(),
  had_audio: z.boolean().optional(),
  audio_transcript_failed: z.boolean().optional(),
  made_progress: z.boolean().optional(),
  validation_notes: z.array(z.string()).optional(),
});
export type RequestMoreInput = z.infer<typeof RequestMoreInputSchema>;

export const RequestMoreOutputSchema = z.object({
  message_id: z.string(),
  template_id: z.string(),
  slot_values: z.record(z.string(), z.string()),
  parked: z.boolean(),
});
export type RequestMoreOutput = z.infer<typeof RequestMoreOutputSchema>;

// 10. notify_farmer (Human-triggered ONLY)
export const NotifyFarmerInputSchema = z.object({
  claim_id: z.string().min(1),
  decision_id: z.string().min(1),
});
export type NotifyFarmerInput = z.infer<typeof NotifyFarmerInputSchema>;

export const NotifyFarmerOutputSchema = z.object({
  message_id: z.string(),
  template_id: z.string(),
  text_ur: z.string(),
  text_en: z.string(),
});
export type NotifyFarmerOutput = z.infer<typeof NotifyFarmerOutputSchema>;
