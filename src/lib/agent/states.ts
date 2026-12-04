import { ClaimState } from "@/lib/schemas/tools";
import {
  missingSlotToEnglishLabel,
  missingSlotToUrduLabel,
  renderTemplate,
} from "@/lib/schemas/templates";

/**
 * GR-1: Allow-list per state, enforced in code (not in prompt).
 */
export const STATE_TOOL_ALLOWLIST: Record<ClaimState, readonly string[]> = {
  RECEIVED: ["intake_parse"],
  INTAKE_PARSED: [],
  NEEDS_INFO: ["request_more"],
  EVIDENCE: ["get_plot", "photo_check"],
  ANALYSIS: ["flood_mask", "cultivation_check"],
  RECONCILE: [],
  SCORE: ["policy_rules", "fraud_score"],
  DOSSIER: ["build_dossier"],
  AWAITING_HUMAN: [],
  DECIDED: ["notify_farmer"],
  CLOSED: [],
  PARKED: [],
  PAUSED: [],
};

/**
 * GR-2 / INV-1: These tools do NOT exist in the agent tool registry and must never be registered or callable by the agent.
 */
export const FORBIDDEN_AGENT_TOOLS = [
  "approve",
  "reject",
  "payout",
  "close",
  "approve_claim",
  "reject_claim",
  "issue_payout",
  "write_decision",
] as const;

export const AGENT_TOOL_REGISTRY = [
  "intake_parse",
  "get_plot",
  "photo_check",
  "flood_mask",
  "cultivation_check",
  "policy_rules",
  "fraud_score",
  "build_dossier",
  "request_more",
] as const;

/**
 * GR-5: Farmer-facing status text rendered strictly from database state & templates, never from LLM prose.
 */
export function renderStatusFromDbState(params: {
  status: string;
  claim_code: string;
  route: string | null;
  missing_slots: string[];
  decision?: { decision: string; reason: string; adjuster_name: string } | null;
}): { ur: string; en: string; template_id: string } {
  const code = params.claim_code;

  if (params.decision) {
    if (params.decision.decision === "approve") {
      return renderTemplate("T-OUT-APPROVED", {
        code,
        adjuster: params.decision.adjuster_name,
      });
    }
    if (params.decision.decision === "reject") {
      return renderTemplate("T-OUT-REJECTED", {
        code,
        reason: params.decision.reason,
      });
    }
    if (params.decision.decision === "send_surveyor") {
      return renderTemplate("T-OUT-FIELD", { code });
    }
  }

  switch (params.status) {
    case "PAUSED":
      return renderTemplate("T-STATUS-PAUSED", { code });
    case "PARKED":
    case "NEEDS_INFO": {
      const missingUr =
        params.missing_slots.map(missingSlotToUrduLabel).join("، ") ||
        "مطلوبہ معلومات";
      const missingEn =
        params.missing_slots.map(missingSlotToEnglishLabel).join(", ") ||
        "required details";
      const renderedUr = renderTemplate("T-OUT-PARKED", {
        code,
        missing: missingUr,
      });
      const renderedEn = renderTemplate("T-OUT-PARKED", {
        code,
        missing: missingEn,
      });
      return {
        template_id: renderedUr.template_id,
        ur: renderedUr.ur,
        en: renderedEn.en,
      };
    }
    case "AWAITING_HUMAN":
    case "DOSSIER":
      return renderTemplate("T-STATUS-AWAITING_HUMAN", { code });
    case "EVIDENCE":
    case "ANALYSIS":
    case "RECONCILE":
    case "SCORE":
      return renderTemplate("T-STATUS-ANALYSING", { code });
    default:
      return renderTemplate("T-STATUS-RECEIVED", { code });
  }
}
