import { DbClient } from "@/lib/db/client";
import { ensureFarmerAccountTables } from "@/lib/db/farmer-accounts";
import { appendActionLog, sha256Hex } from "@/lib/audit/action-log";

export const SESSION_COOKIE_NAME = "fc_session";
export const FARMER_COOKIE_NAME = "fc_farmer_session";

function getAuthSecret(): string {
  return process.env.AUTH_SECRET || "dev-flood-claim-secret-change-in-prod";
}

function getHashSalt(): string {
  return process.env.HASH_SALT || "flood-claim-pakistan-2025-salt";
}

export async function hashIdentifier(raw: string): Promise<string> {
  const normalized = raw.trim().toLowerCase();
  const digest = await sha256Hex(`${getHashSalt()}:${normalized}`);
  return `fh_${digest.slice(0, 16)}`;
}

export async function hashPassword(password: string): Promise<string> {
  return sha256Hex(`pw:${getHashSalt()}:${password}`);
}

async function hmacSign(message: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(getAuthSecret()),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(message));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(b64u: string): string {
  const b64 = b64u.replace(/-/g, "+").replace(/_/g, "/");
  const pad = b64.length % 4 === 0 ? "" : "=".repeat(4 - (b64.length % 4));
  const binary = atob(b64 + pad);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export interface SessionUser {
  id: string;
  name: string;
  role: "adjuster" | "admin";
  email: string;
  exp: number;
}

export async function createSessionToken(
  user: Omit<SessionUser, "exp">
): Promise<string> {
  const payload: SessionUser = {
    ...user,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 7,
  };
  const encoded = toBase64Url(JSON.stringify(payload));
  const sig = await hmacSign(encoded);
  return `${encoded}.${sig}`;
}

export async function verifySessionToken(
  token: string | undefined | null
): Promise<SessionUser | null> {
  if (!token || !token.includes(".")) return null;
  const [encoded, sig] = token.split(".");
  if (!encoded || !sig) return null;
  const expectedSig = await hmacSign(encoded);
  if (sig !== expectedSig) return null;
  try {
    const parsed = JSON.parse(fromBase64Url(encoded)) as SessionUser;
    if (!parsed.exp || parsed.exp < Date.now()) return null;
    if (parsed.role !== "adjuster" && parsed.role !== "admin") return null;
    return parsed;
  } catch {
    return null;
  }
}

export interface FarmerSessionUser {
  account_id: string;
  farmer_id: string;
  display_name: string;
  phone_masked: string;
  exp: number;
}

export async function createFarmerSessionToken(
  farmer: Omit<FarmerSessionUser, "exp">
): Promise<string> {
  const payload: FarmerSessionUser = {
    ...farmer,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 7,
  };
  const encoded = toBase64Url(JSON.stringify(payload));
  const sig = await hmacSign(`farmer:${encoded}`);
  return `fm_${encoded}.${sig}`;
}

export async function verifyFarmerSessionToken(
  token: string | undefined | null
): Promise<FarmerSessionUser | null> {
  if (!token || !token.startsWith("fm_") || !token.includes(".")) return null;
  const body = token.slice(3);
  const [encoded, sig] = body.split(".");
  if (!encoded || !sig) return null;
  const expectedSig = await hmacSign(`farmer:${encoded}`);
  if (sig !== expectedSig) return null;
  try {
    const parsed = JSON.parse(fromBase64Url(encoded)) as FarmerSessionUser;
    if (!parsed.exp || parsed.exp < Date.now()) return null;
    if (!parsed.account_id || !parsed.farmer_id) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function getFarmerSessionFromRequest(
  req: Request
): Promise<FarmerSessionUser | null> {
  const cookieHeader = req.headers.get("cookie");
  const cookieToken = extractCookie(cookieHeader, FARMER_COOKIE_NAME);
  if (!cookieToken) return null;
  return verifyFarmerSessionToken(cookieToken);
}

export async function createClaimToken(claimId: string): Promise<string> {
  const payload = { claim_id: claimId, scope: "claim", iat: Date.now() };
  const encoded = toBase64Url(JSON.stringify(payload));
  const sig = await hmacSign(`claim:${encoded}`);
  return `ct_${encoded}.${sig}`;
}

export async function verifyClaimToken(
  token: string | undefined | null,
  expectedClaimId: string
): Promise<{ valid: boolean; tokenClaimId: string | null }> {
  if (!token || !token.startsWith("ct_") || !token.includes(".")) {
    return { valid: false, tokenClaimId: null };
  }
  const body = token.slice(3);
  const [encoded, sig] = body.split(".");
  if (!encoded || !sig) return { valid: false, tokenClaimId: null };
  const expectedSig = await hmacSign(`claim:${encoded}`);
  if (sig !== expectedSig) return { valid: false, tokenClaimId: null };
  try {
    const parsed = JSON.parse(fromBase64Url(encoded)) as {
      claim_id: string;
      scope: string;
    };
    return {
      valid: parsed.scope === "claim" && parsed.claim_id === expectedClaimId,
      tokenClaimId: parsed.claim_id ?? null,
    };
  } catch {
    return { valid: false, tokenClaimId: null };
  }
}

export function extractCookie(
  cookieHeader: string | null,
  name: string
): string | null {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(";");
  for (const part of parts) {
    const [k, ...rest] = part.trim().split("=");
    if (k === name) {
      return decodeURIComponent(rest.join("="));
    }
  }
  return null;
}

export function extractClaimTokenFromRequest(req: Request): string | null {
  const headerToken = req.headers.get("x-claim-token");
  if (headerToken) return headerToken;
  const auth = req.headers.get("authorization");
  if (auth?.startsWith("Bearer ")) {
    const val = auth.slice(7).trim();
    if (val.startsWith("ct_")) return val;
  }
  const url = new URL(req.url);
  return url.searchParams.get("token");
}

export async function getSessionUserFromRequest(
  req: Request
): Promise<SessionUser | null> {
  const cookieHeader = req.headers.get("cookie");
  const cookieToken = extractCookie(cookieHeader, SESSION_COOKIE_NAME);
  if (cookieToken) {
    const user = await verifySessionToken(cookieToken);
    if (user) return user;
  }
  const auth = req.headers.get("authorization");
  if (auth?.startsWith("Bearer ")) {
    const bearer = auth.slice(7).trim();
    if (!bearer.startsWith("ct_")) {
      return verifySessionToken(bearer);
    }
  }
  return null;
}

export async function requireAdjuster(
  req: Request,
  db: DbClient,
  claimId?: string
): Promise<{ user: SessionUser } | { response: Response }> {
  const user = await getSessionUserFromRequest(req);
  if (!user) {
    await appendActionLog(db, {
      actor_type: "system",
      actor_id: "auth_guard",
      action: "auth_forbidden",
      claim_id: claimId ?? null,
      input: { path: new URL(req.url).pathname, required_role: "adjuster" },
      output: { status: 403, code: "FORBIDDEN" },
    });
    return {
      response: Response.json(
        { error: { code: "FORBIDDEN", message: "Adjuster authentication required." } },
        { status: 403 }
      ),
    };
  }
  return { user };
}

export async function requireAdmin(
  req: Request,
  db: DbClient,
  claimId?: string
): Promise<{ user: SessionUser } | { response: Response }> {
  const user = await getSessionUserFromRequest(req);
  if (!user || user.role !== "admin") {
    await appendActionLog(db, {
      actor_type: "system",
      actor_id: "auth_guard",
      action: "admin_forbidden",
      claim_id: claimId ?? null,
      input: {
        path: new URL(req.url).pathname,
        required_role: "admin",
        actual_role: user?.role ?? "anonymous",
      },
      output: { status: 403, code: "FORBIDDEN" },
    });
    return {
      response: Response.json(
        { error: { code: "FORBIDDEN", message: "Admin privileges required." } },
        { status: 403 }
      ),
    };
  }
  return { user };
}

export async function requireClaimScope(
  req: Request,
  db: DbClient,
  claimId: string
): Promise<{ ok: true } | { response: Response }> {
  const token = extractClaimTokenFromRequest(req);
  const check = await verifyClaimToken(token, claimId);
  if (check.valid) {
    return { ok: true };
  }

  // Also allow signed-in farmer accounts accessing a claim linked to their account
  const farmer = await getFarmerSessionFromRequest(req);
  if (farmer) {
    await ensureFarmerAccountTables(db);
    const owned = await db.get<{ claim_id: string }>(
      "SELECT claim_id FROM farmer_account_claims WHERE account_id = ? AND claim_id = ?",
      [farmer.account_id, claimId]
    );
    if (owned) {
      return { ok: true };
    }
  }

  await appendActionLog(db, {
      actor_type: "system",
      actor_id: "scope_guard",
      action: "claim_scope_violation",
      claim_id: claimId,
      input: {
        path: new URL(req.url).pathname,
        token_claim_id: check.tokenClaimId,
        requested_claim_id: claimId,
      },
      output: { status: 403, code: "CLAIM_SCOPE_VIOLATION" },
    });
    return {
      response: Response.json(
        {
          error: {
            code: "CLAIM_SCOPE_VIOLATION",
            message: "Claim token is invalid or scoped to another claim ID.",
          },
        },
        { status: 403 }
      ),
    };
  }
