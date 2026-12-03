import { DbClient, getCloudflareEnv } from "@/lib/db/client";

interface R2BucketLike {
  put(key: string, value: ArrayBuffer | Uint8Array | string, options?: { httpMetadata?: { contentType?: string } }): Promise<unknown>;
  get(key: string): Promise<{ arrayBuffer(): Promise<ArrayBuffer>; httpMetadata?: { contentType?: string } } | null>;
}

export function uint8ToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(bytes).toString("base64");
  }
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function base64ToUint8(b64: string): Uint8Array {
  if (typeof Buffer !== "undefined") {
    return new Uint8Array(Buffer.from(b64, "base64"));
  }
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function saveEvidenceBlob(
  db: DbClient,
  fileRef: string,
  mimeType: string,
  bytes: Uint8Array
): Promise<void> {
  const cfEnv = await getCloudflareEnv();
  const bucket = cfEnv?.EVIDENCE_BUCKET as R2BucketLike | undefined;

  if (bucket) {
    await bucket.put(fileRef, bytes, { httpMetadata: { contentType: mimeType } });
  }

  await db.run(
    "INSERT INTO evidence_blobs (file_ref, mime_type, data_base64, created_at) VALUES (?, ?, ?, ?) ON CONFLICT(file_ref) DO UPDATE SET mime_type = excluded.mime_type, data_base64 = excluded.data_base64",
    [fileRef, mimeType, uint8ToBase64(bytes), new Date().toISOString()]
  );
}

export async function loadEvidenceBlob(
  db: DbClient,
  fileRef: string
): Promise<{ mimeType: string; bytes: Uint8Array } | null> {
  const row = await db.get<{ mime_type: string; data_base64: string }>(
    "SELECT mime_type, data_base64 FROM evidence_blobs WHERE file_ref = ?",
    [fileRef]
  );
  if (row) {
    return {
      mimeType: row.mime_type,
      bytes: base64ToUint8(row.data_base64),
    };
  }

  const cfEnv = await getCloudflareEnv();
  const bucket = cfEnv?.EVIDENCE_BUCKET as R2BucketLike | undefined;
  if (bucket) {
    const obj = await bucket.get(fileRef);
    if (obj) {
      const buf = await obj.arrayBuffer();
      return {
        mimeType: obj.httpMetadata?.contentType ?? "application/octet-stream",
        bytes: new Uint8Array(buf),
      };
    }
  }

  return null;
}
