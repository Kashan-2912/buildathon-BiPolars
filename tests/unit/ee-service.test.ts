import { afterEach, describe, expect, it, vi } from "vitest";
import { createTestDb } from "@/lib/db/client";
import { seedDatabase } from "@/lib/seed/seed";
import { runCultivationCheck, runFloodMaskAnalysis } from "@/lib/earthengine/client";

const LIVE = {
  flood: {
    flooded_pct: 71.3,
    flooded_ha: 2.9,
    valid_pixel_share: 0.96,
    plot_area_ha: 4.1,
    pre: { dates: ["2025-08-12"], orbit: 107, pass: "DESCENDING" },
    post: { dates: ["2025-08-24"], orbit: 107, pass: "DESCENDING" },
    same_orbit: true,
    gap_days: 12,
    thumbs: { pre: "data:image/png;base64,AA", post: "data:image/png;base64,BB", mask: "data:image/png;base64,CC" },
    thresholds: { diff_db: -3 },
  },
  cultivation: {
    vh_series: [
      { date: "2025-06-01", db: -19.0 },
      { date: "2025-06-13", db: -18.0 },
      { date: "2025-07-07", db: -16.2 },
      { date: "2025-07-31", db: -14.9 },
      { date: "2025-08-12", db: -14.1 },
    ],
    orbit: 107,
    acquisitions: 5,
  },
  computed_at: "2025-08-25T00:00:00+00:00",
  source: "live",
  datasets: ["COPERNICUS/S1_GRD"],
};

async function firstPlot(db: Awaited<ReturnType<typeof createTestDb>>) {
  const p = await db.get<{ id: string; geom_geojson: string; area_ha: number }>(
    "SELECT id, geom_geojson, area_ha FROM plots ORDER BY id LIMIT 1"
  );
  return { ...p!, geom: JSON.parse(p!.geom_geojson) };
}

describe("ee-service integration (mocked HTTP)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("live mode uses ee-service, sends only polygon + loss_date, caches result for cultivation", async () => {
    vi.stubEnv("EE_SERVICE_URL", "https://ee.example.run.app/");
    vi.stubEnv("EE_SERVICE_KEY", "secret");
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(LIVE), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const db = await createTestDb();
    await seedDatabase(db);
    const plot = await firstPlot(db);

    const out = await runFloodMaskAnalysis(db, {
      plot_id: plot.id,
      geom_geojson: plot.geom,
      area_ha: plot.area_ha,
      loss_date: "2025-08-18",
      mode: "live",
    });

    expect(out.source).toBe("live");
    expect(out.flooded_pct).toBe(71.3);
    expect(out.thumbs.mask).toContain("image/png");

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://ee.example.run.app/v1/analyze");
    expect((init.headers as Record<string, string>)["x-service-key"]).toBe("secret");
    expect(Object.keys(JSON.parse(init.body as string)).sort()).toEqual(["loss_date", "polygon_coordinates"]);

    const cult = await runCultivationCheck(db, { plot_id: plot.id, loss_date: "2025-08-18" });
    expect(cult.vh_series).toEqual(LIVE.cultivation.vh_series);
    expect(cult.status).toBe("confirmed");
    db.close();
  });

  it("falls back to cache/precomputed when the service errors", async () => {
    vi.stubEnv("EE_SERVICE_URL", "https://ee.example.run.app");
    vi.stubGlobal("fetch", vi.fn(async () => new Response("boom", { status: 502 })));

    const db = await createTestDb();
    await seedDatabase(db);
    const plot = await firstPlot(db);
    const out = await runFloodMaskAnalysis(db, {
      plot_id: plot.id,
      geom_geojson: plot.geom,
      area_ha: plot.area_ha,
      loss_date: "2025-08-18",
      mode: "live",
    });
    expect(out.source).toBe("precomputed");
    db.close();
  });

  it("returns explicit low-confidence no-imagery result on 422 NO_IMAGERY without faking cache data", async () => {
    vi.stubEnv("EE_SERVICE_URL", "https://ee.example.run.app");
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({ detail: { code: "NO_IMAGERY", message: "no post scene" } }),
            { status: 422, headers: { "Content-Type": "application/json" } }
          )
      )
    );

    const db = await createTestDb();
    await seedDatabase(db);
    const plot = await firstPlot(db);

    const out = await runFloodMaskAnalysis(db, {
      plot_id: plot.id,
      geom_geojson: plot.geom,
      area_ha: plot.area_ha,
      loss_date: "2016-05-22",
      mode: "live",
    });

    expect(out.source).toBe("live");
    expect(out.confidence).toBe("low");
    expect(out.valid_pixel_share).toBe(0);
    expect(out.pre.dates).toEqual([]);
    expect(out.post.dates).toEqual([]);
    expect(out.limitations[0]).toContain("No Sentinel-1 satellite pass was available");

    const cult = await runCultivationCheck(db, {
      plot_id: plot.id,
      loss_date: "2016-05-22",
    });
    expect(cult.status).toBe("not_assessed");
    expect(cult.vh_series).toEqual([]);

    db.close();
  });
});
