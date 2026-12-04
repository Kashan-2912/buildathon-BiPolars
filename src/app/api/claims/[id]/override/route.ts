import { NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { requireAdjuster } from "@/lib/auth/session";
import { OverrideBodySchema } from "@/lib/schemas/api";
import { apiError } from "@/lib/api/http";
import { appendActionLog } from "@/lib/audit/action-log";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const db = await getDb();

  const auth = await requireAdjuster(req, db, id);
  if ("response" in auth) return auth.response;

  const claim = await db.get<{
    id: string;
    claim_code: string;
    status: string;
    route: string | null;
    fraud_score: number | null;
  }>("SELECT id, claim_code, status, route, fraud_score FROM claims WHERE id = ?", [id]);

  if (!claim) {
    return apiError(404, "CLAIM_NOT_FOUND", `Claim ${id} not found.`);
  }

  const existingFinalDecision = await db.get<{ decision: string }>(
    "SELECT decision FROM decisions WHERE claim_id = ? AND decision IN ('approve', 'reject') ORDER BY created_at DESC LIMIT 1",
    [id]
  );

  if (
    claim.status === "CLOSED" ||
    claim.status === "DECIDED" ||
    existingFinalDecision
  ) {
    return apiError(
      409,
      "CLAIM_ALREADY_CLOSED",
      `Claim ${claim.claim_code ?? id} is already finalized and completed.`
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return apiError(422, "INVALID_JSON", "Invalid JSON body.");
  }

  const parsed = OverrideBodySchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      422,
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message || "new_route and >=10 char reason required."
    );
  }

  const now = new Date().toISOString();
  const decisionId = crypto.randomUUID();

  await db.run(
    `INSERT INTO decisions (id, claim_id, adjuster_id, decision, reason, previous_route, new_route, idempotency_key, created_at)
     VALUES (?, ?, ?, 'override', ?, ?, ?, NULL, ?)`,
    [
      decisionId,
      id,
      auth.user.id,
      parsed.data.reason,
      claim.route,
      parsed.data.new_route,
      now,
    ]
  );

  await db.run(
    `UPDATE claims
     SET route = ?, fraud_score = COALESCE(?, fraud_score),
         status = CASE WHEN status = 'PARKED' THEN 'AWAITING_HUMAN' ELSE status END,
         updated_at = ?
     WHERE id = ?`,
    [
      parsed.data.new_route,
      parsed.data.new_fraud_score ?? null,
      now,
      id,
    ]
  );

  await appendActionLog(db, {
    actor_type: "human",
    actor_id: auth.user.id,
    action: "human_override",
    claim_id: id,
    input: {
      previous_route: claim.route,
      new_route: parsed.data.new_route,
      new_fraud_score: parsed.data.new_fraud_score ?? null,
      reason: parsed.data.reason,
    },
    output: { decision_id: decisionId, route: parsed.data.new_route },
  });

  return Response.json({
    ok: true,
    decision_id: decisionId,
    previous_route: claim.route,
    new_route: parsed.data.new_route,
  });
}
