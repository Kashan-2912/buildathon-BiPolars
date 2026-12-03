export interface ThresholdsConfig {
  flood_mask: {
    pre_window_days: number;
    post_window_days: number;
    speckle_radius_m: number;
    diff_db_threshold: number;
    post_db_threshold: number;
    jrc_seasonality_months: number;
    slope_max_pct: number;
    min_connected_pixels: number;
    pixel_size_m: number;
    confidence: {
      high_valid_share: number;
      high_min_area_ha: number;
      high_max_gap_days: number;
      low_valid_share: number;
      low_min_area_ha: number;
      low_max_gap_days: number;
    };
    no_flooding_pct_cutoff: number;
  };
  cultivation_check: {
    lookback_days: number;
    min_acquisitions: number;
    confirmed_amplitude_db: number;
    confirmed_trend_db: number;
    uncertain_amplitude_db: number;
  };
  photo_check: {
    max_photos: number;
    max_file_size_bytes: number;
    distance_ok_m: number;
    distance_warn_m: number;
    phash_bits: number;
    phash_hamming_max: number;
  };
  fraud_score: {
    max_score: number;
    rules: {
      r1_gps_mismatch_gt_2km: number;
      r1_gps_warn_500m_to_2km: number;
      r2_photo_reused_cross_claim: number;
      r2_photo_dup_within_claim: number;
      r3_no_flooding_radar: number;
      r4_cultivation_not_detected: number;
      r5_duplicate_claim_overlap: number;
      r6_photo_before_loss_date: number;
      r7_no_photo_metadata: number;
    };
  };
  policy_rules: {
    claim_window_days: number;
    loss_low_multiplier: number;
    loss_high_multiplier: number;
    supported_crops: readonly string[];
  };
  routing: {
    field_verification_fraud_min: number;
    field_verification_min_conflicts: number;
    standard_fraud_min: number;
    fast_track_flood_min_pct: number;
    fast_track_fraud_max_exclusive: number;
  };
  orchestrator: {
    max_tool_calls_per_claim: number;
    max_llm_retries: number;
    max_request_more_attempts: number;
    ee_timeout_ms: number;
    tool_timeout_ms: number;
    min_decision_reason_length: number;
  };
}

export const THRESHOLDS: ThresholdsConfig = {
  flood_mask: {
    pre_window_days: 24,
    post_window_days: 12,
    speckle_radius_m: 50,
    diff_db_threshold: -3.0,
    post_db_threshold: -15.0,
    jrc_seasonality_months: 5,
    slope_max_pct: 5,
    min_connected_pixels: 8,
    pixel_size_m: 10,
    confidence: {
      high_valid_share: 0.9,
      high_min_area_ha: 1.0,
      high_max_gap_days: 12,
      low_valid_share: 0.7,
      low_min_area_ha: 0.5,
      low_max_gap_days: 12,
    },
    no_flooding_pct_cutoff: 5.0,
  },
  cultivation_check: {
    lookback_days: 90,
    min_acquisitions: 4,
    confirmed_amplitude_db: 2.5,
    confirmed_trend_db: 0.8,
    uncertain_amplitude_db: 1.2,
  },
  photo_check: {
    max_photos: 5,
    max_file_size_bytes: 10485760,
    distance_ok_m: 500,
    distance_warn_m: 2000,
    phash_bits: 64,
    phash_hamming_max: 6,
  },
  fraud_score: {
    max_score: 100,
    rules: {
      r1_gps_mismatch_gt_2km: 30,
      r1_gps_warn_500m_to_2km: 15,
      r2_photo_reused_cross_claim: 40,
      r2_photo_dup_within_claim: 10,
      r3_no_flooding_radar: 30,
      r4_cultivation_not_detected: 20,
      r5_duplicate_claim_overlap: 30,
      r6_photo_before_loss_date: 20,
      r7_no_photo_metadata: 5,
    },
  },
  policy_rules: {
    claim_window_days: 30,
    loss_low_multiplier: 0.5,
    loss_high_multiplier: 1.0,
    supported_crops: ["rice", "cotton", "sugarcane", "maize"],
  },
  routing: {
    field_verification_fraud_min: 70,
    field_verification_min_conflicts: 2,
    standard_fraud_min: 30,
    fast_track_flood_min_pct: 50.0,
    fast_track_fraud_max_exclusive: 30,
  },
  orchestrator: {
    max_tool_calls_per_claim: 25,
    max_llm_retries: 2,
    max_request_more_attempts: 2,
    ee_timeout_ms: 90000,
    tool_timeout_ms: 10000,
    min_decision_reason_length: 10,
  },
};
