import { NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { ensureSeeded } from "@/lib/seed/seed";
import {
  ensureFarmerAccountTables,
  normalizePhoneDigits,
  validateFarmerPin,
} from "@/lib/db/farmer-accounts";
import {
  createFarmerSessionToken,
  FARMER_COOKIE_NAME,
  hashIdentifier,
  hashPassword,
} from "@/lib/auth/session";
import { apiError } from "@/lib/api/http";
import { appendActionLog } from "@/lib/audit/action-log";

export async function POST(req: NextRequest) {
  const db = await getDb();
  await ensureSeeded(db);
  await ensureFarmerAccountTables(db);

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return apiError(422, "INVALID_JSON", "Invalid JSON payload.");
  }

  const phoneRaw = typeof body.phone === "string" ? body.phone.trim() : "";
  const pin = typeof body.pin === "string" ? body.pin.trim() : "";

  const phoneDigits = normalizePhoneDigits(phoneRaw);
  if (!phoneDigits || !validateFarmerPin(pin)) {
    return apiError(
      422,
      "VALIDATION_ERROR",
      "Enter your 11-digit Pakistani mobile number (03XXXXXXXXX) and 4-digit PIN."
    );
  }

  const phoneHash = await hashIdentifier(`phone:${phoneDigits}`);
  const acct = await db.get<{
    id: string;
    farmer_id: string;
    display_name: string;
    phone_masked: string;
    pin_hash: string;
  }>(
    "SELECT id, farmer_id, display_name, phone_masked, pin_hash FROM farmer_accounts WHERE phone_hash = ?",
    [phoneHash]
  );

  const candidatePinHash = await hashPassword(pin);
  if (!acct || acct.pin_hash !== candidatePinHash) {
    return apiError(
      401,
      "INVALID_CREDENTIALS",
      "Invalid mobile number or PIN."
    );
  }

  const farmerUser = {
    account_id: acct.id,
    farmer_id: acct.farmer_id,
    display_name: acct.display_name,
    phone_masked: acct.phone_masked,
  };
  const token = await createFarmerSessionToken(farmerUser);

  await appendActionLog(db, {
    actor_type: "system",
    actor_id: "farmer_auth",
    action: "farmer_login",
    claim_id: null,
    input: { phone_masked: acct.phone_masked },
    output: { account_id: acct.id },
  });

  return Response.json(
    { ok: true, farmer: farmerUser },
    {
      headers: {
        "Set-Cookie": `${FARMER_COOKIE_NAME}=${encodeURIComponent(
          token
        )}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800`,
      },
    }
  );
}
