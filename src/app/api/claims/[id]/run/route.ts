import { NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { requireAdmin } from "@/lib/auth/session";
import { runClaimOrchestrator } from "@/lib/agent/orchestrator";
import { apiError } from "@/lib/api/http";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const db = await getDb();

  const auth = await requireAdmin(req, db, id);
  if ("response" in auth) return auth.response;

  const claim = await db.get<{ id: string }>(
    "SELECT id FROM claims WHERE id = ?",
    [id]
  );
  if (!claim) {
    return apiError(404, "CLAIM_NOT_FOUND", `Claim ${id} not found.`);
  }

  const res = await runClaimOrchestrator(db, id, { skipIntake: true });
  return Response.json({ ok: true, result: res });
}
