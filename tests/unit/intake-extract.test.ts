import { describe, it, expect } from "vitest";
import {
  deterministicExtractIntake,
  normalizeAudioMimeType,
  normalizeCrop,
  normalizePlotCode,
  parseNamedMonthDate,
  toAsciiDigits,
} from "@/lib/ai/gemini";
import { resolveLocationFromText } from "@/lib/geo/pakistan-districts";
import { createTestDb } from "@/lib/db/client";
import { seedDatabase } from "@/lib/seed/seed";
import { toolGetPlot } from "@/lib/tools/get_plot";

describe("intake extraction & voice normalization helpers", () => {
  it("strips codec parameters from browser audio MIME types", () => {
    expect(normalizeAudioMimeType("audio/webm;codecs=opus")).toBe("audio/webm");
    expect(normalizeAudioMimeType("AUDIO/OGG; codecs=opus")).toBe("audio/ogg");
    expect(normalizeAudioMimeType(undefined)).toBe("audio/webm");
  });

  it("converts Urdu and Arabic-Indic digits to ASCII", () => {
    expect(toAsciiDigits("پلاٹ ایم زیڈ ۱۰۱، ۲۸ اگست ۲۰۲۵")).toBe(
      "پلاٹ ایم زیڈ 101، 28 اگست 2025"
    );
  });

  it("normalizes plot code variants across English, Roman Urdu, Urdu script, and custom codes", () => {
    expect(normalizePlotCode("Mera plot MUZ-01 hai")).toBe("MZ-101");
    expect(normalizePlotCode("plot 107")).toBe("MZ-107");
    expect(normalizePlotCode("پلاٹ نمبر 12")).toBe("MZ-112");
    expect(normalizePlotCode("M Z 104")).toBe("MZ-104");
    expect(normalizePlotCode("101", { allowBarePlotNum: true })).toBe("MZ-101");
    expect(normalizePlotCode("101")).toBeNull();
    expect(normalizePlotCode("Plot DADU-12 in Dadu")).toBe("DADU-12");
    expect(normalizePlotCode("Flood in Aug-2025")).toBeNull();
  });

  it("normalizes crop synonyms in Urdu, Roman Urdu, and English", () => {
    expect(normalizeCrop("kapaas ki fasal")).toBe("cotton");
    expect(normalizeCrop("چاول")).toBe("rice");
    expect(normalizeCrop("ganna")).toBe("sugarcane");
    expect(normalizeCrop("makai")).toBe("maize");
  });

  it("parses Urdu digits in named-month dates while still requiring year", () => {
    expect(parseNamedMonthDate("۲۸ اگست ۲۰۲۵")).toBe("2025-08-28");
    expect(parseNamedMonthDate("۲۸ اگست")).toBeNull();
  });

  it("extracts plot, crop, and loss date from Roman Urdu and custom 2022/2026 inputs", () => {
    const res = deterministicExtractIntake(
      "Mera plot MUZ-01 hai, 28 August 2025 ko sailaab aaya, kapaas ki fasal tabah ho gayi"
    );
    expect(res.plot_code).toBe("MZ-101");
    expect(res.crop).toBe("cotton");
    expect(res.loss_date).toBe("2025-08-28");
    expect(res.missing).toEqual([]);

    const custom = deterministicExtractIntake(
      "Plot DADU-12 in Dadu, cotton, 26 August 2022"
    );
    expect(custom.plot_code).toBe("DADU-12");
    expect(custom.crop).toBe("cotton");
    expect(custom.loss_date).toBe("2022-08-26");
    expect(custom.missing).toEqual([]);
  });

  it("resolves Pakistani districts and GPS coordinates from claim text", () => {
    expect(resolveLocationFromText("My land in Dadu district flooded")).toMatchObject({
      district: "Dadu",
    });
    expect(resolveLocationFromText("سوات میں سیلاب آیا")).toMatchObject({
      district: "Swat",
    });
    expect(resolveLocationFromText("Field [GPS: 29.104, 70.329]")).toEqual({
      district: "Field GPS Pin",
      lat: 29.104,
      lng: 70.329,
    });
    expect(
      resolveLocationFromText("Plot RJ-99 at 29.22, 70.42 in Rajanpur")
    ).toEqual({
      district: "Rajanpur",
      lat: 29.22,
      lng: 70.42,
    });
  });

  it("dynamically registers unseeded custom plot codes with an active 2022-2026 policy", async () => {
    const db = await createTestDb();
    await seedDatabase(db);
    const now = new Date().toISOString();
    const claimId = "claim-dyn-test";
    await db.run(
      `INSERT INTO claims (id, claim_code, plot_code_raw, crop_declared, loss_date, description_raw, status, requests_count, tool_calls_count, missing_slots_json, created_at, updated_at)
       VALUES (?, 'CLM-DYN', 'DADU-12', 'cotton', '2022-08-26', 'Plot DADU-12 in Dadu, cotton, 26 August 2022', 'EVIDENCE', 0, 0, '[]', ?, ?)`,
      [claimId, now, now]
    );

    const plotEnv = await toolGetPlot(db, claimId, { plot_code: "DADU-12" });
    expect(plotEnv.ok).toBe(true);
    expect(plotEnv.data?.plot_code).toBe("DADU-12");
    expect(plotEnv.data?.district).toBe("Dadu");
    expect(plotEnv.data?.policy?.status).toBe("active");
    expect(plotEnv.data?.policy?.start_date).toBe("2022-01-01");
    expect(plotEnv.data?.policy?.end_date).toBe("2026-12-31");

    db.close();
  });
});
