import { NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { requireClaimScope } from "@/lib/auth/session";
import { apiError } from "@/lib/api/http";
import { renderStatusFromDbState } from "@/lib/agent/states";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const db = await getDb();

  const scope = await requireClaimScope(req, db, id);
  if ("response" in scope) return scope.response;

  const claim = await db.get<{
    id: string;
    claim_code: string;
    plot_code_raw: string | null;
    crop_declared: string | null;
    loss_date: string | null;
    status: string;
    route: string | null;
    missing_slots_json: string;
    updated_at: string;
  }>(
    "SELECT id, claim_code, plot_code_raw, crop_declared, loss_date, status, route, missing_slots_json, updated_at FROM claims WHERE id = ?",
    [id]
  );

  if (!claim) {
    return apiError(404, "CLAIM_NOT_FOUND", `Claim ${id} not found.`);
  }

  const finalDecisionRow = await db.get<{
    decision: string;
    reason: string;
    adjuster_name: string | null;
  }>(
    `SELECT d.decision, d.reason, a.name as adjuster_name
     FROM decisions d
     LEFT JOIN adjusters a ON a.id = d.adjuster_id
     WHERE d.claim_id = ? AND d.decision IN ('approve', 'reject')
     ORDER BY d.created_at DESC LIMIT 1`,
    [id]
  );

  const latestDecision = finalDecisionRow
    ? {
        decision: finalDecisionRow.decision,
        reason: finalDecisionRow.reason,
        adjuster_name: finalDecisionRow.adjuster_name ?? "Adjuster",
      }
    : await db.get<{
        decision: string;
        reason: string;
        adjuster_name: string;
      }>(
        `SELECT d.decision, d.reason, a.name as adjuster_name
         FROM decisions d
         JOIN adjusters a ON a.id = d.adjuster_id
         WHERE d.claim_id = ? AND d.decision IN ('approve', 'reject', 'send_surveyor')
         ORDER BY d.created_at DESC LIMIT 1`,
        [id]
      );

  const finalDecision = finalDecisionRow?.decision ?? null;
  const normalizedStatus = finalDecision ? "CLOSED" : claim.status;

  const messages = await db.all<{
    id: string;
    direction: string;
    template_id: string | null;
    content: string;
    content_en: string | null;
    created_at: string;
  }>(
    "SELECT id, direction, template_id, content, content_en, created_at FROM messages WHERE claim_id = ? ORDER BY created_at ASC",
    [id]
  );

  const missingSlots = JSON.parse(claim.missing_slots_json || "[]") as string[];
  const statusBanner = renderStatusFromDbState({
    status: normalizedStatus,
    claim_code: claim.claim_code,
    route: claim.route,
    missing_slots: missingSlots,
    decision: latestDecision,
  });

  return Response.json({
    claim_id: claim.id,
    claim_code: claim.claim_code,
    status: normalizedStatus,
    final_decision: finalDecision,
    route: claim.route,
    extracted: {
      plot_code: claim.plot_code_raw,
      crop: claim.crop_declared,
      loss_date: claim.loss_date,
    },
    missing_slots: missingSlots,
    status_banner: statusBanner,
    messages,
    updated_at: claim.updated_at,
  });
}
