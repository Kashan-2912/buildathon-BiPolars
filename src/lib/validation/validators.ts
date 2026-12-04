export const MAX_TEXT_LENGTH = 4000;
export const MAX_AUDIO_BYTES = 15 * 1024 * 1024;

export const ALLOWED_PHOTO_MIMES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);

export const ALLOWED_TENANCY_MIMES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "application/pdf",
  "text/plain",
]);

export const ALLOWED_AUDIO_MIMES = new Set([
  "audio/webm",
  "audio/ogg",
  "audio/mp4",
  "audio/mpeg",
  "audio/mp3",
  "audio/wav",
  "audio/x-wav",
  "audio/x-m4a",
  "audio/aac",
]);

export const CANONICAL_CROPS = new Set([
  "rice",
  "cotton",
  "sugarcane",
  "maize",
  "wheat",
]);

/**
 * Verifies an ISO YYYY-MM-DD string represents an actual calendar date
 * (e.g. rejects 2023-33-01, 2025-02-29, 2025-02-30, 2025-04-31).
 */
export function isValidCalendarDate(iso: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return false;
  const y = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const dt = new Date(Date.UTC(y, month - 1, day));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

/**
 * Validates a flood loss date: must be a real calendar date, within supported years,
 * and not in the future (1-day buffer for UTC+5 timezone).
 */
export function validateLossDate(
  iso: string | null | undefined,
  opts?: { allowFuture?: boolean; minYear?: number }
): { ok: true; value: string } | { ok: false; reason: string } {
  const s = (iso ?? "").trim();
  if (!s) {
    return { ok: false, reason: "Loss date is missing." };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    return {
      ok: false,
      reason: `Date "${s}" must be in YYYY-MM-DD format.`,
    };
  }
  if (!isValidCalendarDate(s)) {
    return {
      ok: false,
      reason: `Date "${s}" is not a valid calendar date (check day and month 01-12).`,
    };
  }
  const year = Number(s.slice(0, 4));
  const minYear = opts?.minYear ?? 2000;
  if (year < minYear) {
    return {
      ok: false,
      reason: `Loss date year ${year} must be ${minYear} or later.`,
    };
  }
  if (!opts?.allowFuture) {
    const maxAllowed = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    if (s > maxAllowed) {
      return {
        ok: false,
        reason: `Future date ${s} is not valid for a flood claim — please enter the actual past flood date.`,
      };
    }
  }
  return { ok: true, value: s };
}

/**
 * Validates optional WGS84 latitude & longitude pair.
 */
export function parseValidCoordinates(
  latRaw: unknown,
  lngRaw: unknown
): { ok: true; value: { lat: number; lng: number } | null } | { ok: false; reason: string } {
  const isEmpty = (v: unknown) =>
    v === null || v === undefined || (typeof v === "string" && v.trim() === "");

  if (isEmpty(latRaw) && isEmpty(lngRaw)) {
    return { ok: true, value: null };
  }
  if (isEmpty(latRaw) || isEmpty(lngRaw)) {
    return {
      ok: false,
      reason: "Both latitude and longitude must be provided together.",
    };
  }

  const lat = Number(latRaw);
  const lng = Number(lngRaw);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return { ok: false, reason: "GPS coordinates must be valid numbers." };
  }
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    return {
      ok: false,
      reason: `Coordinates (${lat}, ${lng}) are outside valid WGS84 bounds.`,
    };
  }

  return {
    ok: true,
    value: { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) },
  };
}

/**
 * Validates normalized plot code format (2-24 chars, alphanumeric/hyphen, has letter+digit, not a date).
 */
export function validatePlotCodeFormat(code: string | null | undefined): string | null {
  if (!code) return null;
  const s = code.trim().toUpperCase();
  if (s.length < 2 || s.length > 24) return null;
  if (!/^[A-Z0-9]+(?:-[A-Z0-9]+)*$/.test(s)) return null;
  if (!/[A-Z]/.test(s) || !/\d/.test(s)) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  return s;
}

export function isValidCrop(crop: string | null | undefined): boolean {
  if (!crop) return false;
  return CANONICAL_CROPS.has(crop.trim().toLowerCase());
}
