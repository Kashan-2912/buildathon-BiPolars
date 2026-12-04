import { NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { ensureSeeded } from "@/lib/seed/seed";
import { PAKISTAN_DISTRICTS } from "@/lib/geo/pakistan-districts";

export const dynamic = "force-dynamic";

export interface PlotDirectoryItem {
  code: string;
  district: string;
  crop: string | null;
  area_ha: number;
  lat: number;
  lng: number;
  kind: "registered" | "district";
  aliases: string[];
}

function ringCentroid(geomJson: string): { lat: number; lng: number } {
  try {
    const parsed = JSON.parse(geomJson) as {
      coordinates?: [number, number][][];
    };
    const ring = parsed.coordinates?.[0] ?? [];
    if (ring.length === 0) return { lat: 30.073, lng: 71.192 };
    const pts =
      ring.length > 1 &&
      ring[0][0] === ring[ring.length - 1][0] &&
      ring[0][1] === ring[ring.length - 1][1]
        ? ring.slice(0, -1)
        : ring;
    const sumLng = pts.reduce((acc, p) => acc + p[0], 0);
    const sumLat = pts.reduce((acc, p) => acc + p[1], 0);
    return {
      lat: Number((sumLat / pts.length).toFixed(4)),
      lng: Number((sumLng / pts.length).toFixed(4)),
    };
  } catch {
    return { lat: 30.073, lng: 71.192 };
  }
}

function suggestedDistrictCode(district: string): string {
  const clean = district
    .toUpperCase()
    .replace(/[^A-Z]+/g, "")
    .slice(0, 6);
  return `${clean || "PK"}-01`;
}

export async function GET(_req: NextRequest) {
  const db = await getDb();
  await ensureSeeded(db);

  const rows = await db.all<{
    plot_code: string;
    district: string;
    declared_crop: string;
    area_ha: number;
    geom_geojson: string;
    policy_crop: string | null;
  }>(
    `SELECT p.plot_code, p.district, p.declared_crop, p.area_ha, p.geom_geojson,
            pol.crop AS policy_crop
     FROM plots p
     LEFT JOIN policies pol ON pol.plot_id = p.id
     ORDER BY p.plot_code ASC`
  );

  const districtAliases = new Map<string, string[]>();
  for (const d of PAKISTAN_DISTRICTS) {
    districtAliases.set(d.district.toLowerCase(), d.aliases);
  }

  const registered: PlotDirectoryItem[] = rows.map((r) => {
    const center = ringCentroid(r.geom_geojson);
    return {
      code: r.plot_code,
      district: r.district,
      crop: r.policy_crop || r.declared_crop || null,
      area_ha: Number(r.area_ha.toFixed(2)),
      lat: center.lat,
      lng: center.lng,
      kind: "registered",
      aliases: districtAliases.get(r.district.toLowerCase()) ?? [],
    };
  });

  const existingCodes = new Set(registered.map((p) => p.code.toUpperCase()));
  const districtItems: PlotDirectoryItem[] = PAKISTAN_DISTRICTS.map((d) => {
    const code = suggestedDistrictCode(d.district);
    return {
      code,
      district: d.district,
      crop: null,
      area_ha: 2.98,
      lat: Number(d.lat.toFixed(4)),
      lng: Number(d.lng.toFixed(4)),
      kind: "district" as const,
      aliases: d.aliases,
    };
  }).filter((item) => !existingCodes.has(item.code.toUpperCase()));

  return Response.json({
    ok: true,
    plots: [...registered, ...districtItems],
  });
}
