import { z } from "zod";

export const ConfidenceSchema = z.enum(["high", "medium", "low"]);
export type ConfidenceLevel = z.infer<typeof ConfidenceSchema>;

export const ToolErrorSchema = z.object({
  code: z.string(),
  message: z.string(),
});
export type ToolError = z.infer<typeof ToolErrorSchema>;

export function createToolEnvelopeSchema<T extends z.ZodTypeAny>(dataSchema: T) {
  return z.object({
    ok: z.boolean(),
    tool: z.string(),
    version: z.string(),
    run_id: z.string(),
    data: dataSchema.nullable(),
    error: ToolErrorSchema.nullable(),
    evidence_ref: z.string(),
    confidence: ConfidenceSchema.nullable(),
  });
}

export interface ToolEnvelope<T = unknown> {
  ok: boolean;
  tool: string;
  version: string;
  run_id: string;
  data: T | null;
  error: ToolError | null;
  evidence_ref: string;
  confidence: ConfidenceLevel | null;
}

export const TOOL_SCHEMA_VERSION = "1.0.0";
