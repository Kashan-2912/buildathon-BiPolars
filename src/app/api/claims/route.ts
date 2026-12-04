import { NextRequest } from "next/server";
import { getDb, getSystemFlag } from "@/lib/db/client";
import { ensureSeeded } from "@/lib/seed/seed";
import { createClaimToken, getFarmerSessionFromRequest } from "@/lib/auth/session";
import { ensureFarmerAccountTables } from "@/lib/db/farmer-accounts";
import { saveEvidenceBlob } from "@/lib/storage/blobs";
import { sha256Hex } from "@/lib/audit/action-log";
import { normalizeAudioMimeType } from "@/lib/ai/gemini";
import { apiError, bytesToBase64, sanitizeFilename } from "@/lib/api/http";
import {
  ALLOWED_AUDIO_MIMES,
  ALLOWED_PHOTO_MIMES,
  MAX_AUDIO_BYTES,
  MAX_TEXT_LENGTH,
  parseValidCoordinates,
} from "@/lib/validation/validators";
import { toolIntakeParse } from "@/lib/tools/intake_parse";
import { toolRequestMore } from "@/lib/tools/request_more";
import { runClaimOrchestrator } from "@/lib/agent/orchestrator";
import { renderTemplate } from "@/lib/schemas/templates";
import { assertAgentEnabled, ToolGuardError } from "@/lib/tools/base";
import { THRESHOLDS } from "@/config/thresholds";

export async function POST(req: NextRequest) {
  const db = await getDb();
  await ensureSeeded(db);

  // Check global stop switch
  try {
    await assertAgentEnabled(db);
  } catch (err) {
    if (err instanceof ToolGuardError && err.code === "AGENT_PAUSED") {
      return apiError(409, "AGENT_PAUSED", err.message);
    }
    throw err;
  }

  let text = "";
  let audioBase64: string | undefined;
  let audioMimeType: string | undefined;
  let farmerIdentifier: string | undefined;
  let autoRun = false;
  let browserLat: number | null = null;
  let browserLng: number | null = null;
  const uploadedPhotos: Array<{ bytes: Uint8Array; mimeType: string; name: string }> = [];

  const contentType = req.headers.get("content-type") || "";
  if (contentType.includes("multipart/form-data")) {
    const form = await req.formData();
    text = String(form.get("text") || "");
    farmerIdentifier = form.get("farmer_identifier")
      ? String(form.get("farmer_identifier"))
      : undefined;
    autoRun = String(form.get("auto_run") || "") === "true";

    const coordCheck = parseValidCoordinates(form.get("lat"), form.get("lng"));
    if (!coordCheck.ok) {
      return apiError(422, "INVALID_COORDINATES", coordCheck.reason);
    }
    if (coordCheck.value) {
      browserLat = coordCheck.value.lat;
      browserLng = coordCheck.value.lng;
    }

    const audioFile = form.get("audio");
    if (audioFile instanceof File && audioFile.size > 0) {
      if (audioFile.size > MAX_AUDIO_BYTES) {
        return apiError(422, "AUDIO_TOO_LARGE", "Voice note must be <= 15 MB.");
      }
      const normAudioMime = normalizeAudioMimeType(audioFile.type || "audio/webm");
      if (!ALLOWED_AUDIO_MIMES.has(normAudioMime)) {
        return apiError(
          422,
          "UNSUPPORTED_AUDIO_TYPE",
          `Audio format "${normAudioMime}" is not supported.`
        );
      }
      const buf = new Uint8Array(await audioFile.arrayBuffer());
      audioBase64 = bytesToBase64(buf);
      audioMimeType = normAudioMime;
    }

    const files = form.getAll("photos");
    if (files.length > THRESHOLDS.photo_check.max_photos) {
      return apiError(
        422,
        "TOO_MANY_PHOTOS",
        `Maximum ${THRESHOLDS.photo_check.max_photos} photos allowed per claim.`
      );
    }
    for (const f of files) {
      if (f instanceof File && f.size > 0) {
        if (f.size > THRESHOLDS.photo_check.max_file_size_bytes) {
          return apiError(422, "FILE_TOO_LARGE", "Each photo must be <= 10 MB.");
        }
        const photoMime = (f.type || "image/jpeg").toLowerCase();
        if (!ALLOWED_PHOTO_MIMES.has(photoMime)) {
          return apiError(
            422,
            "UNSUPPORTED_FILE_TYPE",
            `File type "${photoMime}" is not allowed. Use JPEG, PNG, or WebP.`
          );
        }
        uploadedPhotos.push({
          bytes: new Uint8Array(await f.arrayBuffer()),
          mimeType: photoMime,
          name: sanitizeFilename(f.name),
        });
      }
    }
  } else {
    let json: Record<string, unknown>;
    try {
      json = (await req.json()) as Record<string, unknown>;
    } catch {
      return apiError(422, "INVALID_JSON", "Request body must be JSON or multipart/form-data.");
    }
    text = typeof json.text === "string" ? json.text : "";
    audioBase64 = typeof json.audio_base64 === "string" ? json.audio_base64 : undefined;
    audioMimeType =
      typeof json.audio_mime_type === "string"
        ? normalizeAudioMimeType(json.audio_mime_type)
        : undefined;
    if (audioBase64 && audioMimeType && !ALLOWED_AUDIO_MIMES.has(audioMimeType)) {
      return apiError(
        422,
        "UNSUPPORTED_AUDIO_TYPE",
        `Audio format "${audioMimeType}" is not supported.`
      );
    }
    const coordCheck = parseValidCoordinates(json.lat, json.lng);
    if (!coordCheck.ok) {
      return apiError(422, "INVALID_COORDINATES", coordCheck.reason);
    }
    if (coordCheck.value) {
      browserLat = coordCheck.value.lat;
      browserLng = coordCheck.value.lng;
    }
    farmerIdentifier =
      typeof json.farmer_identifier === "string" ? json.farmer_identifier : undefined;
    autoRun = json.auto_run === true;
  }

  if (text.length > MAX_TEXT_LENGTH) {
    return apiError(
      422,
      "TEXT_TOO_LONG",
      `Claim message must be <= ${MAX_TEXT_LENGTH} characters.`
    );
  }

  if (!text.trim() && !audioBase64 && (browserLat === null || browserLng === null)) {
    return apiError(
      422,
      "EMPTY_CLAIM_INPUT",
      "Provide Urdu/English claim text, location coordinates, or an audio voice note."
    );
  }

  const claimId = `claim-${crypto.randomUUID().slice(0, 12)}`;
  const claimCode = `CLM-${Math.floor(1000 + Math.random() * 9000)}`;
  const now = new Date().toISOString();

  await db.run(
    `INSERT INTO claims (
      id, claim_code, status, requests_count, tool_calls_count,
      missing_slots_json, created_at, updated_at
    ) VALUES (?, ?, 'RECEIVED', 0, 0, '[]', ?, ?)`,
    [claimId, claimCode, now, now]
  );

  const inboundContent =
    text.trim() ||
    (audioBase64
      ? "Voice note submitted"
      : `Location shared: ${browserLat}, ${browserLng}`);

  const inboundMsgId = crypto.randomUUID();
  // Store inbound farmer message
  await db.run(
    `INSERT INTO messages (id, claim_id, direction, channel, template_id, content, content_en, audio_ref, created_at)
     VALUES (?, ?, 'inbound', 'chat', NULL, ?, ?, ?, ?)`,
    [
      inboundMsgId,
      claimId,
      inboundContent,
      inboundContent,
      audioBase64 ? `voice/${claimId}` : null,
      now,
    ]
  );

  // Store any uploaded photos unmodified
  for (const photo of uploadedPhotos) {
    const evId = `ev-${crypto.randomUUID().slice(0, 10)}`;
    const fileRef = `evidence/${claimId}/${evId}-${photo.name}`;
    const sha = await sha256Hex(photo.bytes);
    await saveEvidenceBlob(db, fileRef, photo.mimeType, photo.bytes);
    await db.run(
      `INSERT INTO evidence (id, claim_id, type, file_ref, mime_type, sha256, meta_json, created_at)
       VALUES (?, ?, 'photo', ?, ?, ?, ?, ?)`,
      [
        evId,
        claimId,
        fileRef,
        photo.mimeType,
        sha,
        JSON.stringify(
          browserLat !== null && browserLng !== null
            ? { browser_gps: { lat: browserLat, lng: browserLng } }
            : {}
        ),
        now,
      ]
    );
  }

  const claimToken = await createClaimToken(claimId);

  const farmerSession = await getFarmerSessionFromRequest(req);
  if (farmerSession) {
    await ensureFarmerAccountTables(db);
    await db.run(
      "INSERT OR IGNORE INTO farmer_account_claims (account_id, claim_id, claim_token, created_at) VALUES (?, ?, ?, ?)",
      [farmerSession.account_id, claimId, claimToken, now]
    );
  }

  const intakeText =
    browserLat !== null && browserLng !== null && uploadedPhotos.length === 0
      ? `${text} [GPS: ${browserLat}, ${browserLng}]`.trim()
      : text;

  const intakeEnv = await toolIntakeParse(db, {
    session_claim_id: claimId,
    text: intakeText,
    audio_base64: audioBase64,
    audio_mime_type: audioMimeType,
    farmer_identifier: farmerIdentifier,
  });

  const intake = intakeEnv.data!;
  if (audioBase64 && intake.transcript && intake.transcript.trim()) {
    const displayed = text.trim()
      ? `${text.trim()}\n[Voice] ${intake.transcript.trim()}`
      : intake.transcript.trim();
    await db.run(
      "UPDATE messages SET content = ?, content_en = ? WHERE id = ?",
      [displayed, displayed, inboundMsgId]
    );
  }

  let echoMessage: { ur: string; en: string; template_id: string } | null = null;
  let orchestratorResult = null;

  if (intake.missing.length > 0) {
    const reqRes = await toolRequestMore(db, {
      claim_id: claimId,
      missing: intake.missing,
      attempt: 1,
      latest_user_message: intake.transcript || text.trim() || "",
      injection_detected: Boolean(intake.injection_detected),
      had_audio: Boolean(audioBase64),
      audio_transcript_failed: Boolean(audioBase64 && !intake.transcript && !text.trim()),
      validation_notes: (intake.ambiguities ?? []).map((a) => a.note),
    });
    const lastMsg = await db.get<{
      template_id: string;
      content: string;
      content_en: string;
    }>(
      "SELECT template_id, content, content_en FROM messages WHERE id = ?",
      [reqRes.data!.message_id]
    );
    if (lastMsg) {
      echoMessage = {
        template_id: lastMsg.template_id,
        ur: lastMsg.content,
        en: lastMsg.content_en,
      };
    }
  } else {
    const rendered = renderTemplate("T-ECHO", {
      plot: intake.plot_code || "—",
      crop: intake.crop || "—",
      date: intake.loss_date || "—",
    });
    echoMessage = rendered;
    await db.run(
      `INSERT INTO messages (id, claim_id, direction, channel, template_id, content, content_en, audio_ref, created_at)
       VALUES (?, ?, 'outbound', 'chat', ?, ?, ?, NULL, ?)`,
      [
        crypto.randomUUID(),
        claimId,
        rendered.template_id,
        rendered.ur,
        rendered.en,
        new Date().toISOString(),
      ]
    );

    if (autoRun) {
      orchestratorResult = await runClaimOrchestrator(db, claimId, {
        skipIntake: true,
      });
    }
  }

  const agentMode = await getSystemFlag(db, "agent_mode", "llm");

  return Response.json(
    {
      ok: true,
      claim_id: claimId,
      claim_code: claimCode,
      claim_token: claimToken,
      intake,
      echo: echoMessage,
      orchestrator: orchestratorResult,
      agent_mode: agentMode,
    },
    { status: 201 }
  );
}
