import { NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { requireAdjuster } from "@/lib/auth/session";
import { DispatchBodySchema } from "@/lib/schemas/api";
import { apiError } from "@/lib/api/http";
import { appendActionLog } from "@/lib/audit/action-log";
import { renderTemplate } from "@/lib/schemas/templates";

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

  const parsed = DispatchBodySchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      422,
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message || "Surveyor dispatch note must be >= 10 chars."
    );
  }

  const now = new Date().toISOString();
  const decisionId = crypto.randomUUID();

  await db.run(
    `INSERT INTO decisions (id, claim_id, adjuster_id, decision, reason, previous_route, new_route, idempotency_key, created_at)
     VALUES (?, ?, ?, 'send_surveyor', ?, ?, 'field_verification', NULL, ?)`,
    [decisionId, id, auth.user.id, parsed.data.reason, claim.route, now]
  );

  await db.run(
    "UPDATE claims SET route = 'field_verification', status = 'AWAITING_HUMAN', updated_at = ? WHERE id = ?",
    [now, id]
  );

  const rendered = renderTemplate("T-OUT-FIELD", { code: claim.claim_code });
  await db.run(
    `INSERT INTO messages (id, claim_id, direction, channel, template_id, content, content_en, audio_ref, created_at)
     VALUES (?, ?, 'outbound', 'chat', ?, ?, ?, NULL, ?)`,
    [crypto.randomUUID(), id, rendered.template_id, rendered.ur, rendered.en, now]
  );

  await appendActionLog(db, {
    actor_type: "human",
    actor_id: auth.user.id,
    action: "human_surveyor_dispatch",
    claim_id: id,
    input: { reason: parsed.data.reason, adjuster_name: auth.user.name },
    output: { decision_id: decisionId, route: "field_verification" },
  });

  return Response.json({
    ok: true,
    decision_id: decisionId,
    route: "field_verification",
    message: rendered,
  });
}
