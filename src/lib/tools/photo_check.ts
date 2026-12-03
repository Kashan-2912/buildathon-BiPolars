import * as exifr from "exifr";
import * as jpeg from "jpeg-js";
import { PNG } from "pngjs";
import booleanPointInPolygon from "@turf/boolean-point-in-polygon";
import pointToLineDistance from "@turf/point-to-line-distance";
import { point as turfPoint, polygon as turfPolygon, lineString as turfLine } from "@turf/helpers";
import { THRESHOLDS } from "@/config/thresholds";
import { DbClient } from "@/lib/db/client";
import { loadEvidenceBlob } from "@/lib/storage/blobs";
import { geminiAnalyzePhotoVision } from "@/lib/ai/gemini";
import { ToolEnvelope } from "@/lib/schemas/envelope";
import {
  PhotoCheckInput,
  PhotoCheckInputSchema,
  PhotoCheckItem,
  PhotoCheckOutput,
} from "@/lib/schemas/tools";
import { executeTool } from "./base";

/**
 * Pure-JS 64-bit Difference Hash (dHash) over a 9x8 grayscale grid.
 */
export function computePerceptualHash64(
  bytes: Uint8Array,
  mimeType: string
): string | null {
  try {
    let width = 0;
    let height = 0;
    let rgba: Uint8Array | null = null;

    if (mimeType.includes("png")) {
      const png = PNG.sync.read(Buffer.from(bytes));
      width = png.width;
      height = png.height;
      rgba = new Uint8Array(png.data);
    } else {
      const decoded = jpeg.decode(bytes, { useTArray: true, formatAsRGBA: true });
      width = decoded.width;
      height = decoded.height;
      rgba = decoded.data;
    }

    if (!rgba || width < 9 || height < 8) return null;

    const cols = 9;
    const rows = 8;
    const lum: number[][] = [];
    for (let y = 0; y < rows; y++) {
      const rowVals: number[] = [];
      const y0 = Math.floor((y / rows) * height);
      const y1 = Math.max(y0 + 1, Math.floor(((y + 1) / rows) * height));
      for (let x = 0; x < cols; x++) {
        const x0 = Math.floor((x / cols) * width);
        const x1 = Math.max(x0 + 1, Math.floor(((x + 1) / cols) * width));
        let sum = 0;
        let count = 0;
        for (let py = y0; py < y1; py++) {
          for (let px = x0; px < x1; px++) {
            const idx = (py * width + px) * 4;
            sum += 0.299 * rgba[idx] + 0.587 * rgba[idx + 1] + 0.114 * rgba[idx + 2];
            count++;
          }
        }
        rowVals.push(sum / Math.max(1, count));
      }
      lum.push(rowVals);
    }

    let bits = "";
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols - 1; x++) {
        bits += lum[y][x] > lum[y][x + 1] ? "1" : "0";
      }
    }

    // Convert 64-bit string to 16-char hex
    let hex = "";
    for (let i = 0; i < 64; i += 4) {
      hex += parseInt(bits.slice(i, i + 4), 2).toString(16);
    }
    return hex;
  } catch {
    return null;
  }
}

export function hammingDistanceHex64(a: string, b: string): number {
  if (a.length !== 16 || b.length !== 16) return 64;
  let dist = 0;
  for (let i = 0; i < 16; i++) {
    const xor = parseInt(a[i], 16) ^ parseInt(b[i], 16);
    dist +=
      (xor & 1) + ((xor >> 1) & 1) + ((xor >> 2) & 1) + ((xor >> 3) & 1);
  }
  return dist;
}

export function computeDistanceToPolygonMeters(
  lat: number,
  lng: number,
  geomGeojson: { type: "Polygon"; coordinates: [number, number][][] }
): number {
  const pt = turfPoint([lng, lat]);
  const poly = turfPolygon(geomGeojson.coordinates);
  if (booleanPointInPolygon(pt, poly)) {
    return 0;
  }
  const outerRing = turfLine(geomGeojson.coordinates[0]);
  const km = pointToLineDistance(pt, outerRing, { units: "kilometers" });
  return Math.round(km * 1000);
}

export function classifyDistanceBand(
  distanceM: number | null
): "ok" | "warn" | "mismatch" | "unknown" {
  if (distanceM === null) return "unknown";
  if (distanceM <= THRESHOLDS.photo_check.distance_ok_m) return "ok";
  if (distanceM <= THRESHOLDS.photo_check.distance_warn_m) return "warn";
  return "mismatch";
}

export async function extractPhotoExif(
  bytes: Uint8Array
): Promise<{
  gps: { lat: number; lng: number } | null;
  taken_at: string | null;
}> {
  try {
    const parsed = (await exifr.parse(bytes, {
      gps: true,
    })) as
      | {
          latitude?: number;
          longitude?: number;
          DateTimeOriginal?: Date | string;
          CreateDate?: Date | string;
        }
      | undefined;

    if (!parsed) return { gps: null, taken_at: null };

    const gps =
      typeof parsed.latitude === "number" &&
      typeof parsed.longitude === "number" &&
      Number.isFinite(parsed.latitude) &&
      Number.isFinite(parsed.longitude)
        ? { lat: parsed.latitude, lng: parsed.longitude }
        : null;

    const rawTime = parsed.DateTimeOriginal ?? parsed.CreateDate ?? null;
    let takenAt: string | null = null;
    if (rawTime instanceof Date && !isNaN(rawTime.getTime())) {
      takenAt = rawTime.toISOString();
    } else if (typeof rawTime === "string") {
      const normalized = rawTime.replace(/^(\d{4}):(\d{2}):(\d{2})/, "$1-$2-$3");
      const d = new Date(normalized);
      takenAt = isNaN(d.getTime()) ? rawTime : d.toISOString();
    }

    return { gps, taken_at: takenAt };
  } catch {
    return { gps: null, taken_at: null };
  }
}

export async function toolPhotoCheck(
  db: DbClient,
  rawInput: PhotoCheckInput
): Promise<ToolEnvelope<PhotoCheckOutput>> {
  const input = PhotoCheckInputSchema.parse(rawInput);

  return executeTool(
    { db, claimId: input.claim_id },
    {
      tool: "photo_check",
      evidencePrefix: "photo",
      input,
      handler: async () => {
        const claim = await db.get<{
          plot_id: string | null;
          loss_date: string | null;
        }>("SELECT plot_id, loss_date FROM claims WHERE id = ?", [input.claim_id]);

        let plotGeom: { type: "Polygon"; coordinates: [number, number][][] } | null = null;
        if (claim?.plot_id) {
          const plot = await db.get<{ geom_geojson: string }>(
            "SELECT geom_geojson FROM plots WHERE id = ?",
            [claim.plot_id]
          );
          if (plot) plotGeom = JSON.parse(plot.geom_geojson);
        }

        const photoRows = await db.all<{
          id: string;
          claim_id: string;
          file_ref: string;
          mime_type: string;
          sha256: string;
          phash: string | null;
          meta_json: string;
        }>(
          "SELECT id, claim_id, file_ref, mime_type, sha256, phash, meta_json FROM evidence WHERE claim_id = ? AND type = 'photo' ORDER BY created_at ASC",
          [input.claim_id]
        );

        const targetPhotos =
          input.evidence_ids.length > 0
            ? photoRows.filter((p) => input.evidence_ids.includes(p.id))
            : photoRows;

        const allExistingPhotos = await db.all<{
          id: string;
          claim_id: string;
          sha256: string;
          phash: string | null;
        }>(
          "SELECT id, claim_id, sha256, phash FROM evidence WHERE type = 'photo'"
        );

        const results: PhotoCheckItem[] = [];
        let anyBeforeLossDate = false;
        let allMissingMetadata = targetPhotos.length > 0;

        for (let idx = 0; idx < targetPhotos.length; idx++) {
          const row = targetPhotos[idx];
          const meta = JSON.parse(row.meta_json || "{}") as {
            browser_gps?: { lat: number; lng: number };
            simulated_vlm?: {
              water_visible: boolean;
              description: string;
              quality_flags: string[];
              text_in_image: string | null;
            };
          };

          const blob = await loadEvidenceBlob(db, row.file_ref);
          const bytes = blob?.bytes ?? new Uint8Array();
          const exif = bytes.length > 0 ? await extractPhotoExif(bytes) : { gps: null, taken_at: null };
          const phash =
            row.phash ??
            (bytes.length > 0
              ? computePerceptualHash64(bytes, row.mime_type)
              : null);

          const hasExifMetadata = Boolean(exif.gps || exif.taken_at);
          if (hasExifMetadata) {
            allMissingMetadata = false;
          }

          let gps: PhotoCheckItem["gps"] = null;
          if (exif.gps) {
            gps = { lat: exif.gps.lat, lng: exif.gps.lng, source: "exif" };
          } else if (meta.browser_gps) {
            gps = {
              lat: meta.browser_gps.lat,
              lng: meta.browser_gps.lng,
              source: "browser_fallback",
            };
            allMissingMetadata = false;
          }

          const distanceM =
            gps && plotGeom
              ? computeDistanceToPolygonMeters(gps.lat, gps.lng, plotGeom)
              : null;
          const distanceBand = classifyDistanceBand(distanceM);

          if (exif.taken_at && claim?.loss_date) {
            const photoDay = exif.taken_at.slice(0, 10);
            if (photoDay < claim.loss_date) {
              anyBeforeLossDate = true;
            }
          }

          // Duplicate check: cross-claim first, then within-claim (prior photos only)
          let duplicateOf: string | null = null;
          let dupScope: PhotoCheckItem["dup_scope"] = "none";

          for (const other of allExistingPhotos) {
            if (other.id === row.id) continue;
            const exactDup = other.sha256 === row.sha256;
            const nearDup =
              phash !== null &&
              other.phash !== null &&
              hammingDistanceHex64(phash, other.phash) <=
                THRESHOLDS.photo_check.phash_hamming_max;

            if (exactDup || nearDup) {
              if (other.claim_id !== row.claim_id) {
                duplicateOf = other.id;
                dupScope = "cross_claim";
                break;
              } else {
                // Only flag later upload within the same claim
                const otherIdx = targetPhotos.findIndex((p) => p.id === other.id);
                if (otherIdx !== -1 && otherIdx < idx && dupScope === "none") {
                  duplicateOf = other.id;
                  dupScope = "within_claim";
                }
              }
            }
          }

          const vlm = meta.simulated_vlm
            ? { ...meta.simulated_vlm, model_generated: true as const }
            : bytes.length > 0
              ? await geminiAnalyzePhotoVision(db, input.claim_id, bytes, row.mime_type)
              : null;

          await db.run(
            `UPDATE evidence
             SET phash = ?, exif_gps_json = ?, exif_time = ?, distance_m = ?, duplicate_of = ?
             WHERE id = ?`,
            [
              phash,
              gps ? JSON.stringify(gps) : null,
              exif.taken_at,
              distanceM,
              duplicateOf,
              row.id,
            ]
          );

          results.push({
            evidence_id: row.id,
            gps,
            taken_at: exif.taken_at,
            distance_m: distanceM,
            distance_band: distanceBand,
            duplicate_of: duplicateOf,
            dup_scope: dupScope,
            sha256: row.sha256,
            phash,
            has_exif_metadata: hasExifMetadata,
            vlm,
          });
        }

        const out: PhotoCheckOutput = {
          photos: results,
          any_missing_metadata: targetPhotos.length === 0 ? false : allMissingMetadata,
          any_before_loss_date: anyBeforeLossDate,
        };

        return {
          data: out,
          confidence:
            targetPhotos.length === 0
              ? "low"
              : allMissingMetadata
                ? "medium"
                : "high",
        };
      },
    }
  );
}
