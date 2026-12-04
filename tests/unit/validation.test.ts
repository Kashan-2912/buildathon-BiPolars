import { describe, it, expect } from "vitest";
import {
  isValidCalendarDate,
  parseValidCoordinates,
  validateLossDate,
  validatePlotCodeFormat,
} from "@/lib/validation/validators";
import { deterministicExtractIntake, parseNamedMonthDate } from "@/lib/ai/gemini";
import { serializeEarthEnginePayload } from "@/lib/earthengine/payload";
import { FloodMaskInputSchema } from "@/lib/schemas/tools";

describe("end-to-end data validation", () => {
  it("rejects impossible calendar dates and future dates", () => {
    expect(isValidCalendarDate("2023-33-01")).toBe(false);
    expect(isValidCalendarDate("2025-02-29")).toBe(false); // 2025 is not a leap year
    expect(isValidCalendarDate("2025-02-30")).toBe(false);
    expect(isValidCalendarDate("2025-04-31")).toBe(false);
    expect(isValidCalendarDate("2025-00-10")).toBe(false);
    expect(isValidCalendarDate("2024-02-29")).toBe(true); // leap year valid

    expect(validateLossDate("2023-33-01").ok).toBe(false);
    expect(validateLossDate("2029-05-01").ok).toBe(false);
    expect(validateLossDate("1998-08-10").ok).toBe(false);
    expect(validateLossDate("2022-08-26")).toEqual({ ok: true, value: "2022-08-26" });
  });

  it("rejects invalid dates in text intake and records an ambiguity reason", () => {
    expect(parseNamedMonthDate("33 January 2023")).toBeNull();
    expect(parseNamedMonthDate("30 February 2025")).toBeNull();

    const isoInvalid = deterministicExtractIntake("Plot DADU-24, maize, 2023-33-01");
    expect(isoInvalid.plot_code).toBe("DADU-24");
    expect(isoInvalid.crop).toBe("maize");
    expect(isoInvalid.loss_date).toBeNull();
    expect(isoInvalid.missing).toContain("loss_date");
    expect(isoInvalid.ambiguities.length).toBeGreaterThan(0);

    const dmyInvalid = deterministicExtractIntake("Plot DADU-24, maize, 01/33/2023");
    expect(dmyInvalid.loss_date).toBeNull();
    expect(dmyInvalid.ambiguities.length).toBeGreaterThan(0);

    const namedInvalid = deterministicExtractIntake("Plot DADU-24, maize, 33rd Jan 2023");
    expect(namedInvalid.loss_date).toBeNull();
    expect(namedInvalid.ambiguities.length).toBeGreaterThan(0);
  });

  it("validates WGS84 GPS coordinates strictly", () => {
    expect(parseValidCoordinates(null, null)).toEqual({ ok: true, value: null });
    expect(parseValidCoordinates("29.22", "70.42")).toEqual({
      ok: true,
      value: { lat: 29.22, lng: 70.42 },
    });
    expect(parseValidCoordinates("29.22", null).ok).toBe(false);
    expect(parseValidCoordinates("999", "70.42").ok).toBe(false);
    expect(parseValidCoordinates("29.22", "-200").ok).toBe(false);
    expect(parseValidCoordinates("abc", "70.42").ok).toBe(false);
  });

  it("validates plot code formats and prevents date strings masquerading as plots", () => {
    expect(validatePlotCodeFormat("dadu-24")).toBe("DADU-24");
    expect(validatePlotCodeFormat("2025-08-28")).toBeNull();
    expect(validatePlotCodeFormat("1234")).toBeNull();
    expect(validatePlotCodeFormat("AB")).toBeNull();
    expect(validatePlotCodeFormat("BAD CODE!")).toBeNull();
  });

  it("blocks invalid calendar dates in Zod schemas and Earth Engine serializer", () => {
    expect(() =>
      FloodMaskInputSchema.parse({
        plot_id: "plot-001",
        loss_date: "2023-33-01",
        mode: "live",
      })
    ).toThrow();

    expect(() =>
      serializeEarthEnginePayload({
        geom_geojson: {
          type: "Polygon",
          coordinates: [
            [
              [71.19, 30.07],
              [71.2, 30.07],
              [71.2, 30.08],
              [71.19, 30.08],
              [71.19, 30.07],
            ],
          ],
        },
        loss_date: "2025-02-30",
      })
    ).toThrow();
  });
});
