import { DbClient } from "./client";

/**
 * Ensures farmer account tables exist (idempotent migration for existing SQLite/Postgres/D1 DBs).
 */
export async function ensureFarmerAccountTables(db: DbClient): Promise<void> {
  await db.run(
    `CREATE TABLE IF NOT EXISTS farmer_accounts (
      id TEXT PRIMARY KEY,
      farmer_id TEXT NOT NULL REFERENCES farmers(id),
      display_name TEXT NOT NULL,
      phone_masked TEXT NOT NULL,
      phone_hash TEXT NOT NULL UNIQUE,
      pin_hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    )`
  );
  await db.run(
    `CREATE TABLE IF NOT EXISTS farmer_account_claims (
      account_id TEXT NOT NULL,
      claim_id TEXT NOT NULL,
      claim_token TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (account_id, claim_id)
    )`
  );
}

/**
 * Normalizes a Pakistani mobile number into canonical 11 digits (`03XXXXXXXXX`).
 * Accepts `03001234567`, `0300-1234567`, `+92 300 1234567`, `00923001234567`, or `923001234567`.
 * Returns null if not an exact 11-digit Pakistani mobile number starting with `03`.
 */
export function normalizePhoneDigits(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let digits = raw.replace(/[^\d+]/g, "");
  if (digits.startsWith("+")) digits = digits.slice(1);
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.startsWith("923") && digits.length === 12) {
    digits = `0${digits.slice(2)}`;
  }
  if (!/^03\d{9}$/.test(digits)) return null;
  return digits;
}

export function maskPhoneNumber(digits: string): string {
  if (digits.length <= 6) return "***";
  return `${digits.slice(0, 4)}-***-${digits.slice(-4)}`;
}

export function maskFarmerName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "Farmer";
  if (parts.length === 1) {
    const p = parts[0];
    return p.length <= 2 ? `${p[0]}*` : `${p[0]}***${p[p.length - 1]}`;
  }
  const firstInitial = parts[0][0].toUpperCase();
  const last = parts[parts.length - 1];
  const maskedLast =
    last.length <= 2 ? `${last[0]}*` : `${last[0].toUpperCase()}***${last[last.length - 1]}`;
  return `${firstInitial}. ${maskedLast}`;
}

export function validateFarmerPin(pin: string | null | undefined): boolean {
  if (!pin) return false;
  return /^\d{4}$/.test(pin.trim());
}
