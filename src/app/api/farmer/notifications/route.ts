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
    id: string;
    claim_id: string;
    claim_token: string;
    claim_code: string;
    plot_code_raw: string | null;
    status: string;
    route: string | null;
    template_id: string | null;
    content: string;
    content_en: string | null;
    created_at: string;
  }>(
    `SELECT m.id, m.claim_id, fac.claim_token, c.claim_code, c.plot_code_raw,
            c.status, c.route, m.template_id, m.content, m.content_en, m.created_at
     FROM messages m
     JOIN farmer_account_claims fac ON fac.claim_id = m.claim_id
     JOIN claims c ON c.id = m.claim_id
     WHERE fac.account_id = ?
       AND m.direction = 'outbound'
       AND m.template_id IN ('T-OUT-APPROVED', 'T-OUT-REJECTED', 'T-OUT-FIELD', 'T-OUT-PARKED')
     ORDER BY m.created_at DESC
     LIMIT 30`,
    [farmer.account_id]
  );

  return Response.json({
    ok: true,
    notifications: rows.map((r) => ({
      id: r.id,
      claim_id: r.claim_id,
      claim_token: r.claim_token,
      claim_code: r.claim_code,
      plot_code: r.plot_code_raw,
      status: r.status,
      route: r.route,
      template_id: r.template_id,
      ur: r.content,
      en: r.content_en || r.content,
      created_at: r.created_at,
    })),
  });
}
