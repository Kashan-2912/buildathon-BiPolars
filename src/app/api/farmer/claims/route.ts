import { NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { ensureFarmerAccountTables } from "@/lib/db/farmer-accounts";
import { getFarmerSessionFromRequest } from "@/lib/auth/session";
import { apiError } from "@/lib/api/http";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const farmer = await getFarmerSessionFromRequest(req);
  if (!farmer) {
    return apiError(401, "UNAUTHORIZED", "Farmer sign in required.");
  }

  const db = await getDb();
  await ensureFarmerAccountTables(db);

  const rows = await db.all<{
    claim_id: string;
    claim_token: string;
    claim_code: string;
    plot_code_raw: string | null;
    crop_declared: string | null;
    loss_date: string | null;
    status: string;
    final_decision: string | null;
    route: string | null;
    created_at: string;
    updated_at: string;
  }>(
    `SELECT fac.claim_id, fac.claim_token, c.claim_code, c.plot_code_raw,
            c.crop_declared, c.loss_date, c.status, c.route, c.created_at, c.updated_at,
            (SELECT decision FROM decisions WHERE claim_id = c.id AND decision IN ('approve', 'reject') ORDER BY created_at DESC LIMIT 1) as final_decision
     FROM farmer_account_claims fac
     JOIN claims c ON c.id = fac.claim_id
     WHERE fac.account_id = ?
     ORDER BY fac.created_at DESC`,
    [farmer.account_id]
  );

  return Response.json({
    ok: true,
    claims: rows.map((r) => ({
      claim_id: r.claim_id,
      claim_token: r.claim_token,
      claim_code: r.claim_code,
      plot_code: r.plot_code_raw,
      crop: r.crop_declared,
      loss_date: r.loss_date,
      status: r.final_decision ? "CLOSED" : r.status,
      final_decision: r.final_decision ?? null,
      route: r.route,
      created_at: r.created_at,
      updated_at: r.updated_at,
    })),
  });
}
