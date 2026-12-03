import { NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { requireAdjuster } from "@/lib/auth/session";
import { DecisionBodySchema } from "@/lib/schemas/api";
import { apiError } from "@/lib/api/http";
import { appendActionLog } from "@/lib/audit/action-log";
import { toolNotifyFarmer } from "@/lib/tools/notify_farmer";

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
  }>("SELECT id, claim_code, status, route FROM claims WHERE id = ?", [id]);

  if (!claim) {
    return apiError(404, "CLAIM_NOT_FOUND", `Claim ${id} not found.`);
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return apiError(422, "INVALID_JSON", "Invalid JSON body.");
  }

  const parsed = DecisionBodySchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      422,
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message || "Decision and >=10 char reason required."
    );
  }

  const idempotencyKey = req.headers.get("Idempotency-Key");
  if (idempotencyKey) {
    const existing = await db.get<{
      id: string;
      decision: string;
      reason: string;
      created_at: string;
    }>(
      "SELECT id, decision, reason, created_at FROM decisions WHERE idempotency_key = ?",
      [idempotencyKey]
    );
    if (existing) {
      return Response.json({
        ok: true,
        idempotent_replay: true,
        decision: existing,
      });
    }
  }

  if (claim.status === "CLOSED") {
    return apiError(
      409,
      "CLAIM_ALREADY_CLOSED",
      `Claim ${claim.claim_code} already has a finalized human decision.`
    );
  }

  const decisionId = crypto.randomUUID();
  const now = new Date().toISOString();

  await db.run(
    `INSERT INTO decisions (id, claim_id, adjuster_id, decision, reason, previous_route, new_route, idempotency_key, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      decisionId,
      id,
      auth.user.id,
      parsed.data.decision,
      parsed.data.reason,
      claim.route,
      claim.route,
      idempotencyKey || null,
      now,
    ]
  );

  await db.run(
    "UPDATE claims SET status = 'DECIDED', updated_at = ? WHERE id = ?",
    [now, id]
  );

  await appendActionLog(db, {
    actor_type: "human",
    actor_id: auth.user.id,
    action: `human_decision_${parsed.data.decision}`,
    claim_id: id,
    input: {
      decision: parsed.data.decision,
      reason: parsed.data.reason,
      adjuster_name: auth.user.name,
    },
    output: { decision_id: decisionId, status: "DECIDED" },
  });

  // Automatically trigger templated Urdu notification after recorded human decision (FR-27)
  const notifyEnv = await toolNotifyFarmer(db, {
    claim_id: id,
    decision_id: decisionId,
  });

  return Response.json({
    ok: true,
    decision: {
      id: decisionId,
      decision: parsed.data.decision,
      reason: parsed.data.reason,
      adjuster_id: auth.user.id,
      adjuster_name: auth.user.name,
      created_at: now,
    },
    notification: notifyEnv.data,
    status: "CLOSED",
  });
}
