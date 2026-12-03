import { describe, it, expect } from "vitest";
import { createSyntheticJpeg } from "@/lib/seed/synthetic-exif";
import {
  classifyDistanceBand,
  computeDistanceToPolygonMeters,
  computePerceptualHash64,
  extractPhotoExif,
  hammingDistanceHex64,
} from "@/lib/tools/photo_check";

const testPoly = {
  type: "Polygon" as const,
  coordinates: [
    [
      [71.191, 30.072],
      [71.193, 30.072],
      [71.193, 30.074],
      [71.191, 30.074],
      [71.191, 30.072],
    ] as [number, number][],
  ],
};

describe("photo_check EXIF, PostGIS/Turf distance & 64-bit dHash", () => {
  it("extracts GPS & DateTimeOriginal from JPEG EXIF and computes 0m inside polygon", async () => {
    const jpeg = createSyntheticJpeg({
      lat: 30.073,
      lng: 71.192,
      takenAt: "2025:08:19 11:30:00",
      variant: "flooded",
    });
    const exif = await extractPhotoExif(jpeg);
    expect(exif.gps).not.toBeNull();
    expect(exif.gps!.lat).toBeCloseTo(30.073, 3);
    expect(exif.gps!.lng).toBeCloseTo(71.192, 3);
    expect(exif.taken_at).toContain("2025-08-19");

    const dist = computeDistanceToPolygonMeters(
      exif.gps!.lat,
      exif.gps!.lng,
      testPoly
    );
    expect(dist).toBe(0);
    expect(classifyDistanceBand(dist)).toBe("ok");
  });

  it("flags >2 km off-plot GPS as mismatch", () => {
    const dist = computeDistanceToPolygonMeters(30.118, 71.192, testPoly); // ~5 km north
    expect(dist).toBeGreaterThan(2000);
    expect(classifyDistanceBand(dist)).toBe("mismatch");
  });

  it("detects identical/near-identical photos via 64-bit dHash (Hamming <= 6) and separates distinct images", () => {
    const imgA = createSyntheticJpeg({ variant: "flooded", seedOffset: 1, quality: 90 });
    const imgB = createSyntheticJpeg({ variant: "flooded", seedOffset: 1, quality: 55 });
    const imgC = createSyntheticJpeg({ variant: "distinct", seedOffset: 40 });

    const hashA = computePerceptualHash64(imgA, "image/jpeg")!;
    const hashB = computePerceptualHash64(imgB, "image/jpeg")!;
    const hashC = computePerceptualHash64(imgC, "image/jpeg")!;

    expect(hashA).toHaveLength(16);
    expect(hammingDistanceHex64(hashA, hashB)).toBeLessThanOrEqual(6);
    expect(hammingDistanceHex64(hashA, hashC)).toBeGreaterThan(6);
  });
});
