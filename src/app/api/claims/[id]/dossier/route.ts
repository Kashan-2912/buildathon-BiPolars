import { NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { ensureSeeded } from "@/lib/seed/seed";
import { ensureFarmerAccountTables } from "@/lib/db/farmer-accounts";
import { requireAdjuster } from "@/lib/auth/session";
import { apiError } from "@/lib/api/http";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const db = await getDb();
  await ensureSeeded(db);
  await ensureFarmerAccountTables(db);

  const auth = await requireAdjuster(req, db, id);
  if ("response" in auth) return auth.response;

  const claim = await db.get<Record<string, unknown>>(
    `SELECT c.*,
            COALESCE(
              (SELECT fa.display_name FROM farmer_account_claims fac JOIN farmer_accounts fa ON fa.id = fac.account_id WHERE fac.claim_id = c.id LIMIT 1),
              f.name_masked
            ) as name_masked,
            f.tenure_type, f.language,
            p.plot_code, p.district, p.area_ha, p.geom_geojson
     FROM claims c
     LEFT JOIN farmers f ON f.id = c.farmer_id
     LEFT JOIN plots p ON p.id = c.plot_id
     WHERE c.id = ? OR c.claim_code = ?`,
    [id, id]
  );

  if (!claim) {
    return apiError(404, "CLAIM_NOT_FOUND", `Claim ${id} not found.`);
  }

  const claimId = String(claim.id);

  const dossierRow = await db.get<{
    id: string;
    version: number;
    json: string;
    route: string;
    created_at: string;
  }>(
    "SELECT id, version, json, route, created_at FROM dossiers WHERE claim_id = ? ORDER BY version DESC LIMIT 1",
    [claimId]
  );

  const evidence = await db.all<Record<string, unknown>>(
    "SELECT id, claim_id, type, file_ref, mime_type, sha256, phash, exif_gps_json, exif_time, distance_m, duplicate_of, meta_json, created_at FROM evidence WHERE claim_id = ? ORDER BY created_at ASC",
    [claimId]
  );

  const messages = await db.all<Record<string, unknown>>(
    "SELECT id, direction, channel, template_id, content, content_en, created_at FROM messages WHERE claim_id = ? ORDER BY created_at ASC",
    [claimId]
  );

  const decisions = await db.all<Record<string, unknown>>(
    `SELECT d.*, a.name as adjuster_name, a.role as adjuster_role
     FROM decisions d
     JOIN adjusters a ON a.id = d.adjuster_id
     WHERE d.claim_id = ?
     ORDER BY d.created_at DESC`,
    [claimId]
  );

  const toolRuns = await db.all<Record<string, unknown>>(
    "SELECT id, run_id, tool, status, duration_ms, started_at, output_json FROM tool_runs WHERE claim_id = ? ORDER BY started_at ASC",
    [claimId]
  );

  return Response.json({
    claim: {
      ...claim,
      geom_geojson: claim.geom_geojson ? JSON.parse(String(claim.geom_geojson)) : null,
      missing_slots: JSON.parse(String(claim.missing_slots_json || "[]")),
    },
    dossier: dossierRow ? JSON.parse(dossierRow.json) : null,
    evidence: evidence.map((e) => ({
      ...e,
      exif_gps: e.exif_gps_json ? JSON.parse(String(e.exif_gps_json)) : null,
      meta: e.meta_json ? JSON.parse(String(e.meta_json)) : {},
      url: `/api/evidence/${e.id}`,
    })),
    messages,
    decisions,
    tool_runs: toolRuns.map((tr) => ({
      ...tr,
      envelope: JSON.parse(String(tr.output_json)),
    })),
  });
}
