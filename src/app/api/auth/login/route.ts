import { NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { ensureSeeded } from "@/lib/seed/seed";
import {
  createSessionToken,
  hashPassword,
  SESSION_COOKIE_NAME,
} from "@/lib/auth/session";
import { LoginBodySchema } from "@/lib/schemas/api";
import { apiError } from "@/lib/api/http";
import { appendActionLog } from "@/lib/audit/action-log";

export async function POST(req: NextRequest) {
  const db = await getDb();
  await ensureSeeded(db);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return apiError(422, "INVALID_JSON", "Request body must be valid JSON.");
  }

  const parsed = LoginBodySchema.safeParse(body);
  if (!parsed.success) {
    return apiError(422, "VALIDATION_ERROR", parsed.error.issues[0]?.message || "Invalid credentials payload.");
  }

  const adjuster = await db.get<{
    id: string;
    name: string;
    role: "adjuster" | "admin";
    email: string;
    password_hash: string;
  }>("SELECT * FROM adjusters WHERE LOWER(email) = LOWER(?)", [
    parsed.data.email,
  ]);

  const inputHash = await hashPassword(parsed.data.password);
  if (!adjuster || adjuster.password_hash !== inputHash) {
    return apiError(401, "INVALID_CREDENTIALS", "Invalid email or password.");
  }

  const token = await createSessionToken({
    id: adjuster.id,
    name: adjuster.name,
    role: adjuster.role,
    email: adjuster.email,
  });

  await appendActionLog(db, {
    actor_type: "human",
    actor_id: adjuster.id,
    action: "adjuster_login",
    claim_id: null,
    input: { email: adjuster.email, role: adjuster.role },
    output: { ok: true },
  });

  const res = Response.json({
    ok: true,
    user: {
      id: adjuster.id,
      name: adjuster.name,
      role: adjuster.role,
      email: adjuster.email,
    },
  });
  res.headers.set(
    "Set-Cookie",
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800`
  );
  return res;
}
