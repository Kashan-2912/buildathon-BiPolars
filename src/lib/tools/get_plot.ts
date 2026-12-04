import area from "@turf/area";
import { polygon as turfPolygon } from "@turf/helpers";
import { hashIdentifier } from "@/lib/auth/session";
import { DbClient } from "@/lib/db/client";
import {
  fallbackCoordForPlotCode,
  resolveLocationFromText,
} from "@/lib/geo/pakistan-districts";
import { ToolEnvelope } from "@/lib/schemas/envelope";
import {
  GetPlotInput,
  GetPlotInputSchema,
  GetPlotOutput,
} from "@/lib/schemas/tools";
import { executeTool } from "./base";

function buildRectPolygon(
  centerLng: number,
  centerLat: number,
  halfWidthDeg = 0.0009,
  halfHeightDeg = 0.00075
): { type: "Polygon"; coordinates: [number, number][][] } {
  const ring: [number, number][] = [
    [Number((centerLng - halfWidthDeg).toFixed(6)), Number((centerLat - halfHeightDeg).toFixed(6))],
    [Number((centerLng + halfWidthDeg).toFixed(6)), Number((centerLat - halfHeightDeg).toFixed(6))],
    [Number((centerLng + halfWidthDeg).toFixed(6)), Number((centerLat + halfHeightDeg).toFixed(6))],
    [Number((centerLng - halfWidthDeg).toFixed(6)), Number((centerLat + halfHeightDeg).toFixed(6))],
    [Number((centerLng - halfWidthDeg).toFixed(6)), Number((centerLat - halfHeightDeg).toFixed(6))],
  ];
  return { type: "Polygon", coordinates: [ring] };
}

async function resolveOrRegisterPlot(
  db: DbClient,
  claimId: string,
  plotCodeRaw: string
): Promise<{
  id: string;
  plot_code: string;
  farmer_id: string;
  geom_geojson: string;
  area_ha: number;
  district: string;
  declared_crop: string;
  tenure_evidence_ref: string | null;
  dynamic: boolean;
}> {
  const existing = await db.get<{
    id: string;
    plot_code: string;
    farmer_id: string;
    geom_geojson: string;
    area_ha: number;
    district: string;
    declared_crop: string;
    tenure_evidence_ref: string | null;
  }>("SELECT * FROM plots WHERE UPPER(plot_code) = UPPER(?)", [plotCodeRaw]);

  if (existing) {
    return { ...existing, dynamic: false };
  }

  const normalizedCode = plotCodeRaw.trim().toUpperCase();
  const slug =
    normalizedCode.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") ||
    claimId.slice(0, 8);

  const claim = await db.get<{
    farmer_id: string | null;
    crop_declared: string | null;
    description_raw: string | null;
  }>("SELECT farmer_id, crop_declared, description_raw FROM claims WHERE id = ?", [
    claimId,
  ]);

  const msgRows = await db.all<{ content: string }>(
    "SELECT content FROM messages WHERE claim_id = ? AND direction = 'inbound' ORDER BY created_at ASC",
    [claimId]
  );

  const evRows = await db.all<{
    exif_gps_json: string | null;
    meta_json: string | null;
  }>("SELECT exif_gps_json, meta_json FROM evidence WHERE claim_id = ?", [claimId]);

  let coords: { district: string; lng: number; lat: number } | null = null;

  // 1. Photo EXIF GPS or browser GPS pin attached to evidence
  for (const ev of evRows) {
    if (ev.exif_gps_json) {
      try {
        const g = JSON.parse(ev.exif_gps_json) as { lat?: number; lng?: number };
        if (typeof g.lat === "number" && typeof g.lng === "number") {
          coords = { district: "Field EXIF GPS", lng: g.lng, lat: g.lat };
          break;
        }
      } catch {
        // ignore invalid json
      }
    }
    if (!coords && ev.meta_json) {
      try {
        const m = JSON.parse(ev.meta_json) as {
          browser_gps?: { lat?: number; lng?: number };
        };
        if (
          typeof m.browser_gps?.lat === "number" &&
          typeof m.browser_gps?.lng === "number"
        ) {
          coords = {
            district: "Field Browser GPS",
            lng: m.browser_gps.lng,
            lat: m.browser_gps.lat,
          };
          break;
        }
      } catch {
        // ignore invalid json
      }
    }
  }

  // 2. Explicit coordinates or Pakistani district name in claim text / messages
  const combinedText = [
    claim?.description_raw || "",
    ...msgRows.map((m) => m.content),
    normalizedCode,
  ].join(" ");
  if (!coords) {
    coords = resolveLocationFromText(combinedText);
  }

  // 3. Fallback floodplain coordinates for arbitrary custom plot codes
  if (!coords) {
    coords = fallbackCoordForPlotCode(normalizedCode);
  }

  const geom = buildRectPolygon(coords.lng, coords.lat);
  const computedAreaHa = Number((area(turfPolygon(geom.coordinates)) / 10000).toFixed(2));
  const declaredCrop = claim?.crop_declared || "rice";

  const farmerId = claim?.farmer_id || `farmer-dyn-${slug}`;
  const plotId = `plot-dyn-${slug}`;
  const policyId = `policy-dyn-${slug}`;
  const now = new Date().toISOString();

  const farmerHash = await hashIdentifier(`dyn-id-${slug}`);
  const phoneHash = await hashIdentifier(`dyn-phone-${slug}`);

  await db.run(
    "INSERT OR IGNORE INTO farmers (id, farmer_hash, name_masked, phone_hash, language, tenure_type, created_at) VALUES (?, ?, ?, ?, 'ur', 'owner', ?)",
    [farmerId, farmerHash, `Farmer (${normalizedCode})`, phoneHash, now]
  );

  await db.run(
    "INSERT OR IGNORE INTO plots (id, plot_code, farmer_id, geom_geojson, area_ha, district, declared_crop, tenure_evidence_ref) VALUES (?, ?, ?, ?, ?, ?, ?, NULL)",
    [
      plotId,
      normalizedCode,
      farmerId,
      JSON.stringify(geom),
      computedAreaHa,
      coords.district,
      declaredCrop,
    ]
  );

  await db.run(
    "INSERT OR IGNORE INTO policies (id, policy_no, farmer_id, plot_id, insurer, crop, sum_insured, deductible_pct, perils_json, start_date, end_date, status) VALUES (?, ?, ?, ?, 'Adamjee Agri Takaful', ?, 240000, 0.1, ?, '2022-01-01', '2026-12-31', 'active')",
    [
      policyId,
      `PK-DYN-${slug.toUpperCase().slice(0, 12)}`,
      farmerId,
      plotId,
      declaredCrop,
      JSON.stringify(["flood", "heavy_rain"]),
    ]
  );

  await db.run(
    "UPDATE claims SET farmer_id = COALESCE(farmer_id, ?), plot_id = ?, policy_id = COALESCE(policy_id, ?) WHERE id = ?",
    [farmerId, plotId, policyId, claimId]
  );

  const created = await db.get<{
    id: string;
    plot_code: string;
    farmer_id: string;
    geom_geojson: string;
    area_ha: number;
    district: string;
    declared_crop: string;
    tenure_evidence_ref: string | null;
  }>("SELECT * FROM plots WHERE UPPER(plot_code) = UPPER(?)", [normalizedCode]);

  if (created) {
    return { ...created, dynamic: true };
  }

  return {
    id: plotId,
    plot_code: normalizedCode,
    farmer_id: farmerId,
    geom_geojson: JSON.stringify(geom),
    area_ha: computedAreaHa,
    district: coords.district,
    declared_crop: declaredCrop,
    tenure_evidence_ref: null,
    dynamic: true,
  };
}

export async function toolGetPlot(
  db: DbClient,
  claimId: string,
  rawInput: GetPlotInput
): Promise<ToolEnvelope<GetPlotOutput>> {
  const input = GetPlotInputSchema.parse(rawInput);

  return executeTool(
    { db, claimId },
    {
      tool: "get_plot",
      evidencePrefix: "plot",
      input,
      handler: async () => {
        const plot = await resolveOrRegisterPlot(db, claimId, input.plot_code);

        const farmer = await db.get<{
          tenure_type: "owner" | "tenant" | "sharecropper";
        }>("SELECT tenure_type FROM farmers WHERE id = ?", [plot.farmer_id]);

        const policy = await db.get<{
          policy_no: string;
          crop: string;
          sum_insured: number;
          deductible_pct: number;
          perils_json: string;
          start_date: string;
          end_date: string;
          status: string;
        }>("SELECT * FROM policies WHERE plot_id = ? LIMIT 1", [plot.id]);

        const data: GetPlotOutput = {
          plot_id: plot.id,
          plot_code: plot.plot_code,
          farmer_id: plot.farmer_id,
          geom_geojson: JSON.parse(plot.geom_geojson),
          area_ha: plot.area_ha,
          district: plot.district,
          declared_crop: plot.declared_crop,
          tenure_type: farmer?.tenure_type ?? "owner",
          tenure_evidence_ref: plot.tenure_evidence_ref,
          policy: policy
            ? {
                policy_no: policy.policy_no,
                crop: policy.crop,
                sum_insured: policy.sum_insured,
                deductible_pct: policy.deductible_pct,
                perils: JSON.parse(policy.perils_json) as string[],
                start_date: policy.start_date,
                end_date: policy.end_date,
                status: policy.status,
              }
            : null,
        };

        return {
          data,
          confidence: plot.dynamic ? "medium" : "high",
        };
      },
    }
  );
}
