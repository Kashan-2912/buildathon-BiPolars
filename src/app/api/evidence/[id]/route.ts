import { NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { loadEvidenceBlob } from "@/lib/storage/blobs";
import { apiError } from "@/lib/api/http";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const db = await getDb();

  const ev = await db.get<{ file_ref: string; mime_type: string }>(
    "SELECT file_ref, mime_type FROM evidence WHERE id = ?",
    [id]
  );

  if (!ev) {
    return apiError(404, "EVIDENCE_NOT_FOUND", "Evidence record not found.");
  }

  const blob = await loadEvidenceBlob(db, ev.file_ref);
  if (!blob) {
    return apiError(404, "BLOB_NOT_FOUND", "Evidence file binary not found.");
  }

  const body = new Uint8Array(blob.bytes.byteLength);
  body.set(blob.bytes);

  return new Response(body.buffer, {
    status: 200,
    headers: {
      "Content-Type": blob.mimeType,
      "Cache-Control": "public, max-age=3600",
    },
  });
}
