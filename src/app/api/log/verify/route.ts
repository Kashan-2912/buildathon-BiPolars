import { NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { requireAdjuster } from "@/lib/auth/session";
import { verifyActionLogChain } from "@/lib/audit/action-log";

export async function GET(req: NextRequest) {
  const db = await getDb();
  const auth = await requireAdjuster(req, db);
  if ("response" in auth) return auth.response;

  const result = await verifyActionLogChain(db);
  return Response.json(result);
}
