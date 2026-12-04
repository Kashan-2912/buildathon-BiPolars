import { NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { ensureSeeded } from "@/lib/seed/seed";
import {
  ensureFarmerAccountTables,
  maskFarmerName,
  maskPhoneNumber,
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

  const name = typeof body.name === "string" ? body.name.trim() : "";
  const phoneRaw = typeof body.phone === "string" ? body.phone.trim() : "";
  const pin = typeof body.pin === "string" ? body.pin.trim() : "";

  if (name.length < 2 || name.length > 60 || !/[A-Za-z\u0600-\u06FF]/.test(name)) {
    return apiError(
      422,
      "INVALID_NAME",
      "Please enter your full name (2 to 60 letters)."
    );
  }

  const phoneDigits = normalizePhoneDigits(phoneRaw);
  if (!phoneDigits) {
    return apiError(
      422,
      "INVALID_PHONE",
      "Enter a valid 11-digit Pakistani mobile number starting with 03 (e.g. 03001234567)."
    );
  }

  if (!validateFarmerPin(pin)) {
    return apiError(
      422,
      "INVALID_PIN",
      "PIN must be exactly 4 digits (e.g. 1234)."
    );
  }

  const phoneHash = await hashIdentifier(`phone:${phoneDigits}`);
  const existing = await db.get<{ id: string }>(
    "SELECT id FROM farmer_accounts WHERE phone_hash = ?",
    [phoneHash]
  );
  if (existing) {
    return apiError(
      409,
      "ACCOUNT_EXISTS",
      "This mobile number is already registered. Please sign in with your PIN."
    );
  }

  const accountId = `acct-${crypto.randomUUID().slice(0, 12)}`;
  const farmerId = `farmer-acct-${crypto.randomUUID().slice(0, 10)}`;
  const farmerHash = await hashIdentifier(`farmer-acct:${phoneDigits}`);
  const pinHash = await hashPassword(pin);
  const phoneMasked = maskPhoneNumber(phoneDigits);
  const nameMasked = maskFarmerName(name);
  const now = new Date().toISOString();

  await db.run(
    "INSERT INTO farmers (id, farmer_hash, name_masked, phone_hash, language, tenure_type, created_at) VALUES (?, ?, ?, ?, 'ur', 'owner', ?)",
    [farmerId, farmerHash, nameMasked, phoneHash, now]
  );

  await db.run(
    "INSERT INTO farmer_accounts (id, farmer_id, display_name, phone_masked, phone_hash, pin_hash, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    [accountId, farmerId, name, phoneMasked, phoneHash, pinHash, now]
  );

  const farmerUser = {
    account_id: accountId,
    farmer_id: farmerId,
    display_name: name,
    phone_masked: phoneMasked,
  };
  const token = await createFarmerSessionToken(farmerUser);

  await appendActionLog(db, {
    actor_type: "system",
    actor_id: "farmer_auth",
    action: "farmer_signup",
    claim_id: null,
    input: { phone_masked: phoneMasked },
    output: { account_id: accountId },
  });

  return Response.json(
    { ok: true, farmer: farmerUser },
    {
      status: 201,
      headers: {
        "Set-Cookie": `${FARMER_COOKIE_NAME}=${encodeURIComponent(
          token
        )}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800`,
      },
    }
  );
}
