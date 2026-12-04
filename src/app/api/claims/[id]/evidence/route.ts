import { NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { requireClaimScope } from "@/lib/auth/session";
import { saveEvidenceBlob } from "@/lib/storage/blobs";
import { sha256Hex, appendActionLog } from "@/lib/audit/action-log";
import { apiError, sanitizeFilename } from "@/lib/api/http";
import { THRESHOLDS } from "@/config/thresholds";
import {
  ALLOWED_PHOTO_MIMES,
  ALLOWED_TENANCY_MIMES,
  parseValidCoordinates,
} from "@/lib/validation/validators";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const db = await getDb();

  const scope = await requireClaimScope(req, db, id);
  if ("response" in scope) return scope.response;

  const claim = await db.get<{ id: string }>(
    "SELECT id FROM claims WHERE id = ?",
    [id]
  );
  if (!claim) {
    return apiError(404, "CLAIM_NOT_FOUND", `Claim ${id} not found.`);
  }

  const form = await req.formData();
  const evidenceTypeRaw = String(form.get("type") || "photo");
  const evidenceType: "photo" | "tenancy_doc" =
    evidenceTypeRaw === "tenancy_doc" ? "tenancy_doc" : "photo";

  const coordCheck = parseValidCoordinates(form.get("lat"), form.get("lng"));
  if (!coordCheck.ok) {
    return apiError(422, "INVALID_COORDINATES", coordCheck.reason);
  }
  const browserGps = coordCheck.value;

  const files = form.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
  const altFiles = form.getAll("photos").filter((f): f is File => f instanceof File && f.size > 0);
  const allFiles = [...files, ...altFiles];

  if (allFiles.length === 0) {
    return apiError(422, "NO_FILES", "Upload at least one JPEG or PNG file.");
  }

  const existingCountRow = await db.get<{ count: number }>(
    "SELECT COUNT(*) as count FROM evidence WHERE claim_id = ? AND type = 'photo'",
    [id]
  );
  const existingCount = existingCountRow?.count ?? 0;

  if (
    evidenceType === "photo" &&
    existingCount + allFiles.length > THRESHOLDS.photo_check.max_photos
  ) {
    return apiError(
      422,
      "TOO_MANY_PHOTOS",
      `Maximum ${THRESHOLDS.photo_check.max_photos} photos allowed per claim.`
    );
  }

  const savedIds: string[] = [];
  const now = new Date().toISOString();

  for (const f of allFiles) {
    if (f.size > THRESHOLDS.photo_check.max_file_size_bytes) {
      return apiError(422, "FILE_TOO_LARGE", `File ${f.name} exceeds 10 MB.`);
    }
    const mime = (f.type || "image/jpeg").toLowerCase();
    const allowedSet =
      evidenceType === "tenancy_doc" ? ALLOWED_TENANCY_MIMES : ALLOWED_PHOTO_MIMES;
    if (!allowedSet.has(mime)) {
      return apiError(
        422,
        "UNSUPPORTED_FILE_TYPE",
        `File type "${mime}" is not allowed for ${evidenceType}.`
      );
    }

    const bytes = new Uint8Array(await f.arrayBuffer());
    const evId = `ev-${crypto.randomUUID().slice(0, 10)}`;
    const safeName = sanitizeFilename(f.name);
    const fileRef = `evidence/${id}/${evId}-${safeName}`;
    const sha = await sha256Hex(bytes);

    await saveEvidenceBlob(db, fileRef, mime, bytes);
    await db.run(
      `INSERT INTO evidence (id, claim_id, type, file_ref, mime_type, sha256, meta_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        evId,
        id,
        evidenceType,
        fileRef,
        mime,
        sha,
        JSON.stringify(browserGps ? { browser_gps: browserGps } : {}),
        now,
      ]
    );
    savedIds.push(evId);
  }

  await appendActionLog(db, {
    actor_type: "system",
    actor_id: "evidence_upload",
    action: "evidence_uploaded",
    claim_id: id,
    input: { count: savedIds.length, type: evidenceType, has_browser_gps: Boolean(browserGps) },
    output: { evidence_ids: savedIds },
  });

  return Response.json({ ok: true, evidence_ids: savedIds }, { status: 201 });
}
