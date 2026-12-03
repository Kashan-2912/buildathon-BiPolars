import { NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { seedDatabase } from "@/lib/seed/seed";
import { requireAdmin } from "@/lib/auth/session";
import { apiError } from "@/lib/api/http";

export async function POST(req: NextRequest) {
  const allowDevSeed = (process.env.ALLOW_DEV_SEED ?? "true") === "true";
  if (!allowDevSeed) {
    return apiError(403, "DEV_SEED_DISABLED", "Seed endpoint is disabled outside dev.");
  }

  const db = await getDb();
  // Allow either admin session or dev mode bootstrap when ALLOW_DEV_SEED=true
  const url = new URL(req.url);
  const force = url.searchParams.get("force") === "true";
  const hasAdjusters = await db.get<{ count: number }>(
    "SELECT COUNT(*) as count FROM adjusters"
  );
  if ((hasAdjusters?.count ?? 0) > 0 && force) {
    const auth = await requireAdmin(req, db);
    if ("response" in auth) return auth.response;
  }

  const summary = await seedDatabase(db, { force });
  return Response.json({ ok: true, ...summary });
}
