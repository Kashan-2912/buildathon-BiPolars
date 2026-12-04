import { z } from "zod";
import { isValidCalendarDate } from "@/lib/validation/validators";

const RingSchema = z.array(z.tuple([z.number(), z.number()])).min(4);
const PolygonCoordsSchema = z.array(RingSchema).min(1);

export const EarthEngineAllowListedPayloadSchema = z
  .object({
    polygon_coordinates: PolygonCoordsSchema,
    loss_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "ISO date YYYY-MM-DD required")
      .refine(isValidCalendarDate, "Valid ISO calendar date YYYY-MM-DD required"),
  })
  .strict();

export type EarthEngineAllowListedPayload = z.infer<
  typeof EarthEngineAllowListedPayloadSchema
>;

/**
 * INV-4 & TB3: Allow-listed serializer for Google Earth Engine.
 * Only WGS84 polygon coordinates and ISO loss_date may leave the local zone.
 * Any personal field, farmer ID, claim ID, plot code, or photo metadata is rejected or stripped.
 */
export function serializeEarthEnginePayload(input: {
  geom_geojson: unknown;
  loss_date: string;
  [extra: string]: unknown;
}): EarthEngineAllowListedPayload {
  // Explicitly reject if caller attempted to pass forbidden personal fields
  const forbiddenKeys = [
    "farmer_id",
    "farmer_hash",
    "name",
    "name_masked",
    "phone",
    "phone_hash",
    "claim_id",
    "plot_code",
    "photo",
    "exif",
    "policy_no",
  ];
  for (const key of Object.keys(input)) {
    if (forbiddenKeys.includes(key) && input[key] !== undefined) {
      throw new Error(
        `INV-4 violation: forbidden personal/internal field "${key}" cannot be serialized to Earth Engine`
      );
    }
  }

  const geom = input.geom_geojson as {
    type?: string;
    coordinates?: unknown;
  } | null;

  if (!geom || geom.type !== "Polygon" || !Array.isArray(geom.coordinates)) {
    throw new Error("Invalid WGS84 Polygon GeoJSON for Earth Engine payload");
  }

  const sanitizedRings: [number, number][][] = geom.coordinates.map((ring) => {
    if (!Array.isArray(ring)) {
      throw new Error("Invalid polygon ring");
    }
    return ring.map((pt) => {
      if (!Array.isArray(pt) || pt.length < 2) {
        throw new Error("Invalid coordinate tuple");
      }
      const lng = Number(pt[0]);
      const lat = Number(pt[1]);
      if (!Number.isFinite(lng) || !Number.isFinite(lat)) {
        throw new Error("Non-finite coordinate");
      }
      if (lng < -180 || lng > 180 || lat < -90 || lat > 90) {
        throw new Error("Coordinate out of WGS84 bounds");
      }
      return [Number(lng.toFixed(6)), Number(lat.toFixed(6))];
    });
  });

  return EarthEngineAllowListedPayloadSchema.parse({
    polygon_coordinates: sanitizedRings,
    loss_date: input.loss_date,
  });
}
