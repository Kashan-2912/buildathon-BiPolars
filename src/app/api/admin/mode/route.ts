import { NextRequest } from "next/server";
import { getDb, getSystemFlag, setSystemFlag } from "@/lib/db/client";
import { requireAdmin } from "@/lib/auth/session";
import { AdminModeBodySchema } from "@/lib/schemas/api";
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

  const parsed = AdminModeBodySchema.safeParse(body);
  if (!parsed.success) {
    return apiError(422, "VALIDATION_ERROR", parsed.error.issues[0]?.message || "Invalid payload.");
  }

  if (parsed.data.demo_mode !== undefined) {
    await setSystemFlag(db, "demo_mode", parsed.data.demo_mode);
  }
  if (parsed.data.agent_mode !== undefined) {
    await setSystemFlag(db, "agent_mode", parsed.data.agent_mode);
  }
  if (parsed.data.require_crop_confirmed !== undefined) {
    await setSystemFlag(
      db,
      "require_crop_confirmed",
      parsed.data.require_crop_confirmed ? "true" : "false"
    );
  }

  const flags = {
    demo_mode: await getSystemFlag(db, "demo_mode", "cached"),
    agent_mode: await getSystemFlag(db, "agent_mode", "llm"),
    require_crop_confirmed:
      (await getSystemFlag(db, "require_crop_confirmed", "true")) === "true",
  };

  await appendActionLog(db, {
    actor_type: "human",
    actor_id: auth.user.id,
    action: "admin_mode_updated",
    claim_id: null,
    input: parsed.data,
    output: flags,
  });

  return Response.json({ ok: true, ...flags });
}
