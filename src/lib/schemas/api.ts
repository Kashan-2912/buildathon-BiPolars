import { z } from "zod";
import { THRESHOLDS } from "@/config/thresholds";

export const ApiErrorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
  }),
});

export const DecisionBodySchema = z.object({
  decision: z.enum(["approve", "reject"]),
  reason: z
    .string()
    .trim()
    .min(
      THRESHOLDS.orchestrator.min_decision_reason_length,
      `Reason must be at least ${THRESHOLDS.orchestrator.min_decision_reason_length} characters`
    ),
});

export const OverrideBodySchema = z.object({
  new_route: z.enum(["fast_track", "standard", "field_verification", "parked"]),
  new_fraud_score: z.number().min(0).max(100).optional(),
  reason: z
    .string()
    .trim()
    .min(
      THRESHOLDS.orchestrator.min_decision_reason_length,
      `Reason must be at least ${THRESHOLDS.orchestrator.min_decision_reason_length} characters`
    ),
});

export const DispatchBodySchema = z.object({
  reason: z
    .string()
    .trim()
    .min(
      THRESHOLDS.orchestrator.min_decision_reason_length,
      `Note must be at least ${THRESHOLDS.orchestrator.min_decision_reason_length} characters`
    ),
});

export const AdminAgentBodySchema = z.object({
  enabled: z.boolean(),
});

export const AdminModeBodySchema = z.object({
  demo_mode: z.enum(["cached", "live"]).optional(),
  agent_mode: z.enum(["llm", "deterministic"]).optional(),
  require_crop_confirmed: z.boolean().optional(),
});

export const LoginBodySchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export const FarmerMessageBodySchema = z.object({
  text: z.string().optional(),
  confirm: z.boolean().optional(),
  fix: z.boolean().optional(),
  farmer_identifier: z.string().optional(),
});
