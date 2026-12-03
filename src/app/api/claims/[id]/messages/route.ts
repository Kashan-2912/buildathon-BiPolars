import { NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { requireClaimScope } from "@/lib/auth/session";
import { apiError, bytesToBase64 } from "@/lib/api/http";
import { toolIntakeParse } from "@/lib/tools/intake_parse";
import { toolRequestMore } from "@/lib/tools/request_more";
import { runClaimOrchestrator } from "@/lib/agent/orchestrator";
import { renderTemplate } from "@/lib/schemas/templates";
import { assertAgentEnabled, ToolGuardError } from "@/lib/tools/base";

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

  let text = "";
  let confirm = false;
  let audioBase64: string | undefined;
  let audioMimeType: string | undefined;

  const contentType = req.headers.get("content-type") || "";
  if (contentType.includes("multipart/form-data")) {
    const form = await req.formData();
    text = String(form.get("text") || "");
    confirm = String(form.get("confirm") || "") === "true";
    const audioFile = form.get("audio");
    if (audioFile instanceof File && audioFile.size > 0) {
      audioBase64 = bytesToBase64(new Uint8Array(await audioFile.arrayBuffer()));
      audioMimeType = audioFile.type || "audio/webm";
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
    audioBase64 = typeof json.audio_base64 === "string" ? json.audio_base64 : undefined;
    audioMimeType =
      typeof json.audio_mime_type === "string" ? json.audio_mime_type : undefined;
  }

  const now = new Date().toISOString();

  if (confirm && !text && !audioBase64) {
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

  if (!text.trim() && !audioBase64) {
    return apiError(422, "EMPTY_MESSAGE", "Message text or audio is required.");
  }

  await db.run(
    `INSERT INTO messages (id, claim_id, direction, channel, template_id, content, content_en, audio_ref, created_at)
     VALUES (?, ?, 'inbound', 'chat', NULL, ?, ?, NULL, ?)`,
    [
      crypto.randomUUID(),
      id,
      text.trim() || "Voice reply",
      text.trim() || "Voice reply",
      now,
    ]
  );

  const intakeEnv = await toolIntakeParse(db, {
    session_claim_id: id,
    text,
    audio_base64: audioBase64,
    audio_mime_type: audioMimeType,
  });

  const intake = intakeEnv.data!;
  if (intake.missing.length > 0) {
    const reqRes = await toolRequestMore(db, {
      claim_id: id,
      missing: intake.missing,
      attempt: claim.requests_count + 1,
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
