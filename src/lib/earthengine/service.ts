import { z } from "zod";
import { THRESHOLDS } from "@/config/thresholds";
import { EarthEngineAllowListedPayload } from "@/lib/earthengine/payload";

/**
 * HTTP client for the Python Earth Engine service (ee-service/, Cloud Run).
 * Only the INV-4 allow-listed payload (polygon + loss_date) is sent.
 */

const PassSchema = z.object({
  dates: z.array(z.string()),
  orbit: z.number().nullable(),
  pass: z.enum(["ASCENDING", "DESCENDING"]).nullable(),
});

export const EeAnalyzeResponseSchema = z.object({
  flood: z.object({
    flooded_pct: z.number(),
    flooded_ha: z.number(),
    valid_pixel_share: z.number(),
    plot_area_ha: z.number(),
    pre: PassSchema,
    post: PassSchema,
    same_orbit: z.boolean(),
    gap_days: z.number().nullable(),
    thumbs: z
      .object({ pre: z.string(), post: z.string(), mask: z.string() })
      .nullable(),
    thresholds: z.record(z.string(), z.union([z.number(), z.string()])),
  }),
  cultivation: z.object({
    vh_series: z.array(z.object({ date: z.string(), db: z.number() })),
    orbit: z.number().nullable(),
    acquisitions: z.number(),
  }),
  computed_at: z.string(),
  source: z.literal("live"),
  datasets: z.array(z.string()),
});
export type EeAnalyzeResponse = z.infer<typeof EeAnalyzeResponseSchema>;

export type EeServiceResult =
  | { ok: true; data: EeAnalyzeResponse }
  | { ok: false; reason: "not_configured" | "no_imagery" | "error"; detail?: string };

export function isEeServiceConfigured(): boolean {
  return Boolean(process.env.EE_SERVICE_URL && process.env.EE_SERVICE_URL.trim());
}

export async function callEeService(
  payload: EarthEngineAllowListedPayload,
  fetchImpl: typeof fetch = fetch
): Promise<EeServiceResult> {
  if (!isEeServiceConfigured()) return { ok: false, reason: "not_configured" };

  const base = process.env.EE_SERVICE_URL!.replace(/\/+$/, "");
  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    THRESHOLDS.orchestrator.ee_timeout_ms
  );

  try {
    const res = await fetchImpl(`${base}/v1/analyze`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(process.env.EE_SERVICE_KEY
          ? { "x-service-key": process.env.EE_SERVICE_KEY }
          : {}),
      },
      // Explicit allow-list: never spread arbitrary objects into this body (INV-4).
      body: JSON.stringify({
        polygon_coordinates: payload.polygon_coordinates,
        loss_date: payload.loss_date,
      }),
      signal: controller.signal,
    });

    if (res.status === 422) {
      const body = (await res.json().catch(() => null)) as {
        detail?: { code?: string; message?: string };
      } | null;
      if (body?.detail?.code === "NO_IMAGERY") {
        return { ok: false, reason: "no_imagery", detail: body.detail.message };
      }
      return { ok: false, reason: "error", detail: "422 from EE service" };
    }
    if (!res.ok) {
      return { ok: false, reason: "error", detail: `HTTP ${res.status}` };
    }
    const parsed = EeAnalyzeResponseSchema.safeParse(await res.json());
    if (!parsed.success) {
      return { ok: false, reason: "error", detail: "invalid EE service response" };
    }
    return { ok: true, data: parsed.data };
  } catch (e) {
    return { ok: false, reason: "error", detail: (e as Error).message };
  } finally {
    clearTimeout(timeout);
  }
}
