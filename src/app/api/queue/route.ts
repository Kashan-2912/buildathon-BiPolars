import { NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { ensureSeeded } from "@/lib/seed/seed";
import { ensureFarmerAccountTables } from "@/lib/db/farmer-accounts";
import { requireAdjuster } from "@/lib/auth/session";

export async function GET(req: NextRequest) {
  const db = await getDb();
  await ensureSeeded(db);
  await ensureFarmerAccountTables(db);

  const auth = await requireAdjuster(req, db);
  if ("response" in auth) return auth.response;

  const url = new URL(req.url);
  const routeFilter = url.searchParams.get("route");

  const claims = await db.all<{
    id: string;
    claim_code: string;
    crop_declared: string | null;
    loss_date: string | null;
    status: string;
    route: string | null;
    fraud_score: number | null;
    created_at: string;
    updated_at: string;
    name_masked: string | null;
    account_name: string | null;
    plot_code: string | null;
    district: string | null;
    dossier_json: string | null;
  }>(
    `SELECT c.id, c.claim_code, c.crop_declared, c.loss_date, c.status, c.route,
            c.fraud_score, c.created_at, c.updated_at,
            f.name_masked, p.plot_code, p.district,
            (SELECT fa.display_name FROM farmer_account_claims fac JOIN farmer_accounts fa ON fa.id = fac.account_id WHERE fac.claim_id = c.id LIMIT 1) as account_name,
            (SELECT d.json FROM dossiers d WHERE d.claim_id = c.id ORDER BY d.version DESC LIMIT 1) as dossier_json
     FROM claims c
     LEFT JOIN farmers f ON f.id = c.farmer_id
     LEFT JOIN plots p ON p.id = c.plot_id
     WHERE c.status NOT IN ('RECEIVED', 'INTAKE_PARSED', 'NEEDS_INFO')
     ORDER BY c.created_at DESC`
  );

  const counts = {
    fast_track: 0,
    standard: 0,
    field_verification: 0,
    parked: 0,
  };

  const items = claims.map((c) => {
    const r = (c.route ?? (c.status === "PARKED" ? "parked" : "standard")) as keyof typeof counts;
    if (r in counts) counts[r] += 1;

    let floodedPct: number | null = null;
    let conflictsCount = 0;
    if (c.dossier_json) {
      try {
        const d = JSON.parse(c.dossier_json) as {
          flood_mask?: { flooded_pct?: number };
          conflicts?: unknown[];
        };
        floodedPct = d.flood_mask?.flooded_pct ?? null;
        conflictsCount = d.conflicts?.length ?? 0;
      } catch {
        // ignore parse error
      }
    }

    return {
      id: c.id,
      claim_code: c.claim_code,
      farmer_masked: c.account_name ?? c.name_masked ?? "Anonymous",
      plot_code: c.plot_code ?? "Unresolved",
      district: c.district ?? "Punjab",
      crop: c.crop_declared ?? "Unknown",
      loss_date: c.loss_date,
      flooded_pct: floodedPct,
      fraud_score: c.fraud_score,
      conflicts_count: conflictsCount,
      route: r,
      status: c.status,
      created_at: c.created_at,
      updated_at: c.updated_at,
    };
  });

  const filtered = routeFilter
    ? items.filter((item) => item.route === routeFilter)
    : items;

  return Response.json({
    counts,
    total: items.length,
    claims: filtered,
  });
}
