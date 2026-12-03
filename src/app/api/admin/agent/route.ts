import { NextRequest } from "next/server";
import { getDb, setSystemFlag } from "@/lib/db/client";
import { requireAdmin } from "@/lib/auth/session";
import { AdminAgentBodySchema } from "@/lib/schemas/api";
import { apiError } from "@/lib/api/http";
import { appendActionLog } from "@/lib/audit/action-log";

export async function POST(req: NextRequest) {
  const db = await getDb();
  const auth = await requireAdmin(req, db);
  if ("response" in auth) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return apiError(422, "INVALID_JSON", "Invalid JSON body.");
  }

  const parsed = AdminAgentBodySchema.safeParse(body);
  if (!parsed.success) {
    return apiError(422, "VALIDATION_ERROR", parsed.error.issues[0]?.message || "Invalid payload.");
  }

  const val = parsed.data.enabled ? "true" : "false";
  await setSystemFlag(db, "agent_enabled", val);

  await appendActionLog(db, {
    actor_type: "human",
    actor_id: auth.user.id,
    action: parsed.data.enabled ? "stop_switch_resumed" : "stop_switch_paused",
    claim_id: null,
    input: { enabled: parsed.data.enabled },
    output: { agent_enabled: val },
  });

  return Response.json({ ok: true, agent_enabled: parsed.data.enabled });
}
