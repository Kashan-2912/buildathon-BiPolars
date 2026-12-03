import { NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { requireAdjuster } from "@/lib/auth/session";
import { apiError } from "@/lib/api/http";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const db = await getDb();

  const auth = await requireAdjuster(req, db, id);
  if ("response" in auth) return auth.response;

  const claim = await db.get<{ id: string }>(
    "SELECT id FROM claims WHERE id = ? OR claim_code = ?",
    [id, id]
  );
  if (!claim) {
    return apiError(404, "CLAIM_NOT_FOUND", `Claim ${id} not found.`);
  }

  const rows = await db.all<Record<string, unknown>>(
    "SELECT id, ts, actor_type, actor_id, action, claim_id, input_json, output_json, prev_hash, hash FROM action_log WHERE claim_id = ? ORDER BY id ASC",
    [claim.id]
  );

  return Response.json({
    claim_id: claim.id,
    entries: rows.map((r) => ({
      ...r,
      input: JSON.parse(String(r.input_json)),
      output: JSON.parse(String(r.output_json)),
    })),
  });
}
