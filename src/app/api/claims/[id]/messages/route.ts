import { NextRequest } from "next/server";
import { getDb, type DbClient } from "@/lib/db/client";
import { requireClaimScope } from "@/lib/auth/session";
import { normalizeAudioMimeType } from "@/lib/ai/gemini";
import { apiError, bytesToBase64 } from "@/lib/api/http";
import {
  ALLOWED_AUDIO_MIMES,
  MAX_AUDIO_BYTES,
  MAX_TEXT_LENGTH,
  parseValidCoordinates,
} from "@/lib/validation/validators";
import { toolIntakeParse } from "@/lib/tools/intake_parse";
import { toolRequestMore } from "@/lib/tools/request_more";
import { runClaimOrchestrator } from "@/lib/agent/orchestrator";
import { renderTemplate } from "@/lib/schemas/templates";
import { assertAgentEnabled, ToolGuardError } from "@/lib/tools/base";

interface LockedReplyParams {
  db: DbClient;
  claimId: string;
  responseStatus: string;
  templateId: "T-STATUS-CLOSED" | "T-STATUS-REVIEW";
  ur: string;
  en: string;
  text: string;
  audioBase64?: string;
  browserLat: number | null;
  browserLng: number | null;
  isConfirmOnly: boolean;
  now: string;
}

/** Persist optional inbound message + deterministic bilingual lock reply without running intake/orchestrator. */
async function respondLockedClaim(p: LockedReplyParams): Promise<Response> {
  const hasInbound = Boolean(
    p.text.trim() || p.audioBase64 || (p.browserLat !== null && p.browserLng !== null)
  );
  if (!p.isConfirmOnly && hasInbound) {
    const inboundDisplay =
      p.text.trim() ||
      (p.audioBase64
        ? "Voice reply"
        : `Location shared: ${p.browserLat}, ${p.browserLng}`);
    await p.db.run(
      `INSERT INTO messages (id, claim_id, direction, channel, template_id, content, content_en, audio_ref, created_at)
       VALUES (?, ?, 'inbound', 'chat', NULL, ?, ?, ?, ?)`,
      [
        crypto.randomUUID(),
        p.claimId,
        inboundDisplay,
        inboundDisplay,
        p.audioBase64 ? `voice/${p.claimId}` : null,
        p.now,
      ]
    );
  }

  const replyId = crypto.randomUUID();
  const replyAt = new Date(Date.now() + 1).toISOString();
  await p.db.run(
    `INSERT INTO messages (id, claim_id, direction, channel, template_id, content, content_en, audio_ref, created_at)
     VALUES (?, ?, 'outbound', 'chat', ?, ?, ?, NULL, ?)`,
    [replyId, p.claimId, p.templateId, p.ur, p.en, replyAt]
  );

  return Response.json({
    ok: true,
    status: p.responseStatus,
    locked: true,
    reply: {
      id: replyId,
      content: p.ur,
      content_en: p.en,
      template_id: p.templateId,
    },
  });
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const db = await getDb();

  const scope = await requireClaimScope(req, db, id);
  if ("response" in scope) return scope.response;

  const claim = await db.get<{
    id: string;
    claim_code: string;
    status: string;
    requests_count: number;
    plot_code_raw: string | null;
    crop_declared: string | null;
    loss_date: string | null;
  }>(
    "SELECT id, claim_code, status, requests_count, plot_code_raw, crop_declared, loss_date FROM claims WHERE id = ?",
    [id]
  );

  if (!claim) {
    return apiError(404, "CLAIM_NOT_FOUND", `Claim ${id} not found.`);
  }

  try {
    await assertAgentEnabled(db);
  } catch (err) {
    if (err instanceof ToolGuardError && err.code === "AGENT_PAUSED") {
      return apiError(409, "AGENT_PAUSED", err.message);
    }
    throw err;
  }

  const finalDecisionRow = await db.get<{ decision: string }>(
    "SELECT decision FROM decisions WHERE claim_id = ? AND decision IN ('approve', 'reject') ORDER BY created_at DESC LIMIT 1",
    [id]
  );

  let text = "";
  let confirm = false;
  let audioBase64: string | undefined;
  let audioMimeType: string | undefined;
  let browserLat: number | null = null;
  let browserLng: number | null = null;

  const contentType = req.headers.get("content-type") || "";
  if (contentType.includes("multipart/form-data")) {
    const form = await req.formData();
    text = String(form.get("text") || "");
    confirm = String(form.get("confirm") || "") === "true";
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
      audioBase64 = bytesToBase64(new Uint8Array(await audioFile.arrayBuffer()));
      audioMimeType = normAudioMime;
    }
  } else {
    let json: Record<string, unknown>;
    try {
      json = (await req.json()) as Record<string, unknown>;
    } catch {
      return apiError(422, "INVALID_JSON", "Invalid JSON payload.");
    }
    text = typeof json.text === "string" ? json.text : "";
    confirm = json.confirm === true;
    const coordCheck = parseValidCoordinates(json.lat, json.lng);
    if (!coordCheck.ok) {
      return apiError(422, "INVALID_COORDINATES", coordCheck.reason);
    }
    if (coordCheck.value) {
      browserLat = coordCheck.value.lat;
      browserLng = coordCheck.value.lng;
    }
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
  }

  if (text.length > MAX_TEXT_LENGTH) {
    return apiError(
      422,
      "TEXT_TOO_LONG",
      `Message must be <= ${MAX_TEXT_LENGTH} characters.`
    );
  }

  const now = new Date().toISOString();
  const isConfirmOnly = confirm && !text && !audioBase64;

  if (
    !isConfirmOnly &&
    !text.trim() &&
    !audioBase64 &&
    (browserLat === null || browserLng === null)
  ) {
    return apiError(422, "EMPTY_MESSAGE", "Message text, location, or audio is required.");
  }

  if (claim.status === "CLOSED" || claim.status === "DECIDED" || finalDecisionRow) {
    if (claim.status !== "CLOSED" && finalDecisionRow) {
      await db.run("UPDATE claims SET status = 'CLOSED', updated_at = ? WHERE id = ?", [
        now,
        id,
      ]);
    }

    let ur: string;
    let en: string;
    if (finalDecisionRow?.decision === "approve") {
      ur = `آپ کا کلیم ${claim.claim_code} مکمل اور منظور ہو چکا ہے۔ نیا کلیم درج کرنے کے لیے "+ نیا کلیم" پر کلک کریں۔`;
      en = `Your claim ${claim.claim_code} is completed and approved. Click "+ New claim" to submit a new claim.`;
    } else if (finalDecisionRow?.decision === "reject") {
      ur = `آپ کا کلیم ${claim.claim_code} مکمل ہو چکا ہے (فیصلہ: مسترد)۔ نیا کلیم درج کرنے کے لیے "+ نیا کلیم" پر کلک کریں۔`;
      en = `Your claim ${claim.claim_code} is completed (decision: rejected). Click "+ New claim" to submit a new claim.`;
    } else {
      ur = `آپ کا کلیم ${claim.claim_code} مکمل ہو چکا ہے۔ نیا کلیم درج کرنے کے لیے "+ نیا کلیم" پر کلک کریں۔`;
      en = `Your claim ${claim.claim_code} is completed. Click "+ New claim" to submit a new claim.`;
    }

    return respondLockedClaim({
      db,
      claimId: id,
      responseStatus: "CLOSED",
      templateId: "T-STATUS-CLOSED",
      ur,
      en,
      text,
      audioBase64,
      browserLat,
      browserLng,
      isConfirmOnly,
      now,
    });
  }

  if (["AWAITING_HUMAN", "EVIDENCE", "ANALYSIS", "ROUTED"].includes(claim.status)) {
    const ur = `آپ کا کلیم ${claim.claim_code} اس وقت افسر کے زیرِ غور ہے۔ فیصلہ ہوتے ہی آپ کو یہاں اطلاع مل جائے گی۔`;
    const en = `Your claim ${claim.claim_code} is currently under review by an adjuster. You will be notified here as soon as a decision is made.`;

    return respondLockedClaim({
      db,
      claimId: id,
      responseStatus: claim.status,
      templateId: "T-STATUS-REVIEW",
      ur,
      en,
      text,
      audioBase64,
      browserLat,
      browserLng,
      isConfirmOnly,
      now,
    });
  }

  if (isConfirmOnly) {
    // Farmer confirmed echo bubble ("جی ہاں / Yes") -> run full evidence & analysis pipeline
    await db.run(
      `INSERT INTO messages (id, claim_id, direction, channel, template_id, content, content_en, audio_ref, created_at)
       VALUES (?, ?, 'inbound', 'chat', NULL, ?, ?, NULL, ?)`,
      [crypto.randomUUID(), id, "جی ہاں، درست ہے", "Yes, details confirmed", now]
    );

    const missingNow: Array<"plot_code" | "loss_date" | "crop"> = [];
    if (!claim.plot_code_raw) missingNow.push("plot_code");
    if (!claim.loss_date) missingNow.push("loss_date");
    if (!claim.crop_declared) missingNow.push("crop");

    if (missingNow.length > 0) {
      const reqRes = await toolRequestMore(db, {
        claim_id: id,
        missing: missingNow,
        attempt: claim.requests_count + 1,
      });
      return Response.json({
        ok: true,
        status: reqRes.data?.parked ? "PARKED" : "NEEDS_INFO",
        request_more: reqRes.data,
      });
    }

    const result = await runClaimOrchestrator(db, id, { skipIntake: true });
    return Response.json({ ok: true, orchestrator: result });
  }

  if (!text.trim() && !audioBase64 && (browserLat === null || browserLng === null)) {
    return apiError(422, "EMPTY_MESSAGE", "Message text, location, or audio is required.");
  }

  const naturalConfirmRx =
    /^(?:\s)*(?:جی\s*ہاں|ہاں|ٹھیک\s*ہے|درست\s*ہے|yes|yeah|yep|ok|okay|confirm|haan|han|theek\s*hai|sahih|sahi)(?:\s|[.!,۔])*$/i;
  if (
    !audioBase64 &&
    text.trim() &&
    naturalConfirmRx.test(text) &&
    claim.plot_code_raw &&
    claim.crop_declared &&
    claim.loss_date
  ) {
    const lastOutbound = await db.get<{ template_id: string | null }>(
      "SELECT template_id FROM messages WHERE claim_id = ? AND direction = 'outbound' ORDER BY created_at DESC LIMIT 1",
      [id]
    );
    if (lastOutbound?.template_id === "T-ECHO") {
      await db.run(
        `INSERT INTO messages (id, claim_id, direction, channel, template_id, content, content_en, audio_ref, created_at)
         VALUES (?, ?, 'inbound', 'chat', NULL, ?, ?, NULL, ?)`,
        [crypto.randomUUID(), id, text.trim(), "Yes, details confirmed", now]
      );
      const result = await runClaimOrchestrator(db, id, { skipIntake: true });
      return Response.json({ ok: true, orchestrator: result });
    }
  }

  const prevMissingCount =
    (claim.plot_code_raw ? 0 : 1) +
    (claim.crop_declared ? 0 : 1) +
    (claim.loss_date ? 0 : 1);

  const inboundDisplay =
    text.trim() ||
    (audioBase64
      ? "Voice reply"
      : `Location shared: ${browserLat}, ${browserLng}`);

  const inboundMsgId = crypto.randomUUID();
  await db.run(
    `INSERT INTO messages (id, claim_id, direction, channel, template_id, content, content_en, audio_ref, created_at)
     VALUES (?, ?, 'inbound', 'chat', NULL, ?, ?, ?, ?)`,
    [
      inboundMsgId,
      id,
      inboundDisplay,
      inboundDisplay,
      audioBase64 ? `voice/${id}` : null,
      now,
    ]
  );

  const intakeText =
    browserLat !== null && browserLng !== null
      ? `${text} [GPS: ${browserLat}, ${browserLng}]`.trim()
      : text;

  const intakeEnv = await toolIntakeParse(db, {
    session_claim_id: id,
    text: intakeText,
    audio_base64: audioBase64,
    audio_mime_type: audioMimeType,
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

  if (intake.missing.length > 0) {
    const reqRes = await toolRequestMore(db, {
      claim_id: id,
      missing: intake.missing,
      attempt: claim.requests_count + 1,
      latest_user_message: intake.transcript || text.trim() || "",
      injection_detected: Boolean(intake.injection_detected),
      had_audio: Boolean(audioBase64),
      audio_transcript_failed: Boolean(audioBase64 && !intake.transcript && !text.trim()),
      made_progress: intake.missing.length < prevMissingCount,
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
    return Response.json({
      ok: true,
      intake,
      status: reqRes.data?.parked ? "PARKED" : "NEEDS_INFO",
      reply: lastMsg
        ? {
            template_id: lastMsg.template_id,
            ur: lastMsg.content,
            en: lastMsg.content_en,
          }
        : null,
    });
  }

  const rendered = renderTemplate("T-ECHO", {
    plot: intake.plot_code || "—",
    crop: intake.crop || "—",
    date: intake.loss_date || "—",
  });
  await db.run(
    `INSERT INTO messages (id, claim_id, direction, channel, template_id, content, content_en, audio_ref, created_at)
     VALUES (?, ?, 'outbound', 'chat', ?, ?, ?, NULL, ?)`,
    [crypto.randomUUID(), id, rendered.template_id, rendered.ur, rendered.en, new Date().toISOString()]
  );

  if (confirm) {
    const result = await runClaimOrchestrator(db, id, { skipIntake: true });
    return Response.json({ ok: true, intake, echo: rendered, orchestrator: result });
  }

  return Response.json({ ok: true, intake, echo: rendered });
}
