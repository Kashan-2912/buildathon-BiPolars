import area from "@turf/area";
import { polygon as turfPolygon } from "@turf/helpers";
import { generateRadarThumbs } from "@/lib/earthengine/radar-visuals";

export interface SeedFarmerSpec {
  id: string;
  name_masked: string;
  raw_identifier: string;
  raw_phone: string;
  language: "ur" | "pa";
  tenure_type: "owner" | "tenant" | "sharecropper";
}

export interface SeedPlotSpec {
  id: string;
  plot_code: string;
  farmer_id: string;
  district: string;
  declared_crop: "rice" | "cotton" | "sugarcane" | "maize";
  tenure_evidence_ref: string | null;
  center: [number, number]; // [lng, lat]
  geom_geojson: { type: "Polygon"; coordinates: [number, number][][] };
  area_ha: number;
}

export interface SeedPolicySpec {
  id: string;
  policy_no: string;
  farmer_id: string;
  plot_id: string;
  insurer: string;
  crop: "rice" | "cotton" | "sugarcane" | "maize";
  sum_insured: number;
  deductible_pct: number;
  perils: string[];
  start_date: string;
  end_date: string;
  status: "active" | "expired";
}

export interface SeedFloodCacheSpec {
  id: string;
  plot_id: string;
  loss_date: string;
  pre_dates: string[];
  post_dates: string[];
  orbit: number;
  pass: "ASCENDING" | "DESCENDING";
  flooded_pct: number;
  flooded_ha: number;
  valid_pixel_share: number;
  gap_days: number;
  confidence: "high" | "medium" | "low";
  thumbs: { pre: string; post: string; mask: string };
  vh_series: Array<{ date: string; db: number }>;
  source: "precomputed";
}

const DISTRICTS: Array<{ name: string; baseLng: number; baseLat: number }> = [
  { name: "Muzaffargarh", baseLng: 71.192, baseLat: 30.073 },
  { name: "Rajanpur", baseLng: 70.329, baseLat: 29.104 },
  { name: "Jhang", baseLng: 72.318, baseLat: 31.268 },
  { name: "Multan", baseLng: 71.475, baseLat: 30.157 },
  { name: "Bahawalpur", baseLng: 71.683, baseLat: 29.395 },
];

const CROPS: Array<"rice" | "cotton" | "sugarcane" | "maize"> = [
  "rice",
  "cotton",
  "sugarcane",
  "maize",
];

const INSURERS = [
  "Adamjee Agri Takaful",
  "EFU General Crop Insurance",
  "Jubilee Kissan Shield",
  "Askari Zari Takaful",
];

const MASKED_NAMES = [
  "M. A***m",
  "R. K***n",
  "S. B***i",
  "A. R***a",
  "Z. H***n",
  "N. B***m",
  "F. M***d",
  "K. I***l",
  "T. S***h",
  "H. N***z",
];

function buildRectPolygon(
  centerLng: number,
  centerLat: number,
  halfWidthDeg: number,
  halfHeightDeg: number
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

function buildVhSeries(
  lossDate: string,
  growing: boolean
): Array<{ date: string; db: number }> {
  const base = new Date(`${lossDate}T00:00:00Z`);
  const pts: Array<{ date: string; db: number }> = [];
  const offsets = [-84, -72, -60, -48, -36, -24, -12];
  offsets.forEach((off, idx) => {
    const d = new Date(base.getTime() + off * 86400000);
    const iso = d.toISOString().slice(0, 10);
    const db = growing
      ? Number((-18.5 + idx * 0.85).toFixed(2))
      : Number((-19.2 + (idx % 2 === 0 ? 0.2 : -0.15)).toFixed(2));
    pts.push({ date: iso, db });
  });
  return pts;
}

export function generatePunjabDataset(): {
  farmers: SeedFarmerSpec[];
  plots: SeedPlotSpec[];
  policies: SeedPolicySpec[];
  floodCache: SeedFloodCacheSpec[];
} {
  const farmers: SeedFarmerSpec[] = [];
  const plots: SeedPlotSpec[] = [];
  const policies: SeedPolicySpec[] = [];
  const floodCache: SeedFloodCacheSpec[] = [];

  for (let i = 1; i <= 50; i++) {
    const pad = String(i).padStart(3, "0");
    const farmerId = `farmer-${pad}`;
    const plotId = `plot-${pad}`;
    const plotCode = `MZ-${100 + i}`;
    const policyId = `policy-${pad}`;
    const district =
      i === 3 ? DISTRICTS[0] : DISTRICTS[(i - 1) % DISTRICTS.length];
    const crop = CROPS[(i - 1) % CROPS.length];

    // Special overrides for canonical test scenarios S-01..S-11
    let tenure: "owner" | "tenant" | "sharecropper" =
      i % 4 === 0 ? "tenant" : i % 7 === 0 ? "sharecropper" : "owner";
    let tenureRef: string | null =
      tenure === "owner" ? null : `tenancy-doc-${pad}`;

    if (i === 1) {
      tenure = "owner";
      tenureRef = null;
    } else if (i === 8) {
      // S-08: Tenant with lease evidence, otherwise identical to S-01
      tenure = "tenant";
      tenureRef = "lease-patwari-mz108.pdf";
    }

    const rowOffset = Math.floor((i - 1) / 5);
    const colOffset = (i - 1) % 5;
    // Place plot-003 (MZ-103) adjacent (~320m) to plot-001 (MZ-101) so neighbor photo reuse tests R2+R3=70 cleanly
    const centerLng =
      i === 3
        ? Number((DISTRICTS[0].baseLng + 0.0032).toFixed(6))
        : Number((district.baseLng + colOffset * 0.008).toFixed(6));
    const centerLat =
      i === 3
        ? DISTRICTS[0].baseLat
        : Number((district.baseLat + rowOffset * 0.006).toFixed(6));
    const geom = buildRectPolygon(centerLng, centerLat, 0.0009, 0.00075); // ~2.8 ha
    const computedAreaHa = Number(
      (area(turfPolygon(geom.coordinates)) / 10000).toFixed(2)
    );

    farmers.push({
      id: farmerId,
      name_masked: MASKED_NAMES[(i - 1) % MASKED_NAMES.length],
      raw_identifier: `cnic-punjab-${pad}`,
      raw_phone: `+923001000${pad}`,
      language: i % 5 === 0 ? "pa" : "ur",
      tenure_type: tenure,
    });

    plots.push({
      id: plotId,
      plot_code: plotCode,
      farmer_id: farmerId,
      district: district.name,
      declared_crop: i === 1 ? "rice" : i === 8 ? "rice" : crop,
      tenure_evidence_ref: tenureRef,
      center: [centerLng, centerLat],
      geom_geojson: geom,
      area_ha: computedAreaHa,
    });

    const isExpired = i === 11; // S-11: Policy expired on the loss date
    policies.push({
      id: policyId,
      policy_no: `PK-AGRI-2025-${pad}`,
      farmer_id: farmerId,
      plot_id: plotId,
      insurer: INSURERS[(i - 1) % INSURERS.length],
      crop: i === 1 ? "rice" : i === 8 ? "rice" : crop,
      sum_insured: 180000 + (i % 5) * 30000,
      deductible_pct: 0.1,
      perils: ["flood", "heavy_rain"],
      start_date: isExpired ? "2025-05-01" : "2022-01-01",
      end_date: isExpired ? "2025-08-01" : "2026-12-31",
      status: isExpired ? "expired" : "active",
    });

    // Flood cache profiles matched to scenarios S-01..S-11 and general Punjab 2025 monsoon plots
    const lossDate = "2025-08-18";
    let floodedPct = 64.5;
    let growing = true;
    const validShare = 0.94;
    const gapDays = 6;

    if (i === 1 || i === 8) {
      floodedPct = 78.0; // S-01 / S-08: 78% flooded -> fast_track
    } else if (i === 2 || i === 10) {
      floodedPct = 35.0; // S-02 / S-10: 35% flooded -> standard
    } else if (i === 3 || i === 5) {
      floodedPct = 1.8; // S-03 / S-05: dry plot (<5%) -> field_verification
    } else if (i === 4) {
      floodedPct = 66.0; // S-04: plot flooded, photos 5 km away -> standard, score 30
    } else if (i === 6) {
      floodedPct = 20.0; // S-06: radar 20% flooded, photo shows water
    } else if (i === 9) {
      floodedPct = 58.0; // S-09: second claim on same plot & event
    } else if (i === 11) {
      floodedPct = 68.0; // S-11: expired policy
    } else if (i % 6 === 0) {
      floodedPct = 2.4;
      growing = false;
    } else {
      floodedPct = Number((42 + ((i * 7) % 45)).toFixed(1));
    }

    const preDate = "2025-08-14";
    const postDate = "2025-08-20";
    const floodedHa = Number(((computedAreaHa * floodedPct) / 100).toFixed(2));
    const thumbs = generateRadarThumbs({
      plotId,
      ring: geom.coordinates[0],
      floodedPct,
      preDate,
      postDate,
    });

    floodCache.push({
      id: `fc-${pad}`,
      plot_id: plotId,
      loss_date: lossDate,
      pre_dates: [preDate],
      post_dates: [postDate],
      orbit: 107,
      pass: "DESCENDING",
      flooded_pct: floodedPct,
      flooded_ha: floodedHa,
      valid_pixel_share: validShare,
      gap_days: gapDays,
      confidence: "high",
      thumbs,
      vh_series: buildVhSeries(lossDate, growing),
      source: "precomputed",
    });
  }

  return { farmers, plots, policies, floodCache };
}
