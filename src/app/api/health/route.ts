import { NextRequest } from "next/server";
import { getDb, getSystemFlag } from "@/lib/db/client";
import { ensureSeeded } from "@/lib/seed/seed";
import { verifyActionLogChain } from "@/lib/audit/action-log";

export async function GET(_req: NextRequest) {
  const db = await getDb();
  await ensureSeeded(db);

  const agentEnabled = (await getSystemFlag(db, "agent_enabled", "true")) === "true";
  const demoMode = await getSystemFlag(db, "demo_mode", process.env.DEMO_MODE || "cached");
  const agentMode = await getSystemFlag(db, "agent_mode", process.env.AGENT_MODE || "llm");
  const requireCrop = (await getSystemFlag(db, "require_crop_confirmed", "true")) === "true";

  const cacheCount = await db.get<{ count: number }>(
    "SELECT COUNT(*) as count FROM flood_cache"
  );
  const claimsCount = await db.get<{ count: number }>(
    "SELECT COUNT(*) as count FROM claims"
  );
  const chain = await verifyActionLogChain(db);

  return Response.json({
    ok: true,
    database: "connected",
    gemini: {
      configured: Boolean(process.env.GEMINI_API_KEY),
      model: process.env.GEMINI_MODEL || "gemini-2.5-flash",
      effective_mode: process.env.GEMINI_API_KEY && agentMode === "llm" ? "llm" : "deterministic",
    },
    earth_engine: {
      configured: Boolean(
        process.env.EE_PROJECT &&
          (process.env.GEE_ACCESS_TOKEN || process.env.GEE_SERVICE_ACCOUNT_JSON)
      ),
      cached_plots: cacheCount?.count ?? 0,
      demo_mode: demoMode,
    },
    flags: {
      agent_enabled: agentEnabled,
      demo_mode: demoMode,
      agent_mode: agentMode,
      require_crop_confirmed: requireCrop,
    },
    claims_count: claimsCount?.count ?? 0,
    audit_chain: chain,
  });
}
