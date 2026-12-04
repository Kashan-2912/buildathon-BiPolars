import { THRESHOLDS } from "@/config/thresholds";
import { geminiGenerateIntakeReply } from "@/lib/ai/gemini";
import { DbClient } from "@/lib/db/client";
import { ToolEnvelope } from "@/lib/schemas/envelope";
import {
  missingSlotToTemplateId,
  missingSlotToUrduLabel,
  renderTemplate,
} from "@/lib/schemas/templates";
import {
  RequestMoreInput,
  RequestMoreInputSchema,
  RequestMoreOutput,
} from "@/lib/schemas/tools";
import { executeTool } from "./base";

export async function toolRequestMore(
  db: DbClient,
  rawInput: RequestMoreInput
): Promise<ToolEnvelope<RequestMoreOutput>> {
  const input = RequestMoreInputSchema.parse(rawInput);

  return executeTool<RequestMoreInput, RequestMoreOutput>(
    { db, claimId: input.claim_id, bypassCache: true },
    {
      tool: "request_more",
      evidencePrefix: "request",
      input,
      handler: async () => {
        const claim = await db.get<{
          claim_code: string;
          requests_count: number;
          plot_code_raw: string | null;
          crop_declared: string | null;
          loss_date: string | null;
        }>(
          "SELECT claim_code, requests_count, plot_code_raw, crop_declared, loss_date FROM claims WHERE id = ?",
          [input.claim_id]
        );

        if (!claim) {
          throw new Error(`Claim ${input.claim_id} not found.`);
        }

        const nextCount = input.made_progress
          ? claim.requests_count
          : claim.requests_count + 1;
        const shouldPark =
          nextCount > THRESHOLDS.orchestrator.max_request_more_attempts;

        const firstSlot = input.missing[0];
        const msgId = crypto.randomUUID();
        const now = new Date().toISOString();

        if (shouldPark) {
          const missingUrdu = input.missing
            .map((m) => missingSlotToUrduLabel(m))
            .join("، ");
          const rendered = renderTemplate("T-OUT-PARKED", {
            code: claim.claim_code,
            missing: missingUrdu,
          });
          const renderedEn = renderTemplate("T-OUT-PARKED", {
            code: claim.claim_code,
            missing: input.missing.join(", "),
          });

          await db.run(
            `INSERT INTO messages (id, claim_id, direction, channel, template_id, content, content_en, audio_ref, created_at)
             VALUES (?, ?, 'outbound', 'chat', ?, ?, ?, NULL, ?)`,
            [msgId, input.claim_id, rendered.template_id, rendered.ur, renderedEn.en, now]
          );

          await db.run(
            "UPDATE claims SET status = 'PARKED', route = 'parked', updated_at = ? WHERE id = ?",
            [now, input.claim_id]
          );

          const data: RequestMoreOutput = {
            message_id: msgId,
            template_id: rendered.template_id,
            slot_values: { code: claim.claim_code, missing: input.missing.join(", ") },
            parked: true,
          };
          return {
            data,
            confidence: "high",
          };
        }

        const recentRows = await db.all<{ direction: string; content: string }>(
          "SELECT direction, content FROM messages WHERE claim_id = ? ORDER BY created_at DESC LIMIT 6",
          [input.claim_id]
        );
        const recentMessages = [...recentRows].reverse();

        const generated = await geminiGenerateIntakeReply(db, input.claim_id, {
          claimCode: claim.claim_code,
          latestUserMessage: input.latest_user_message || "",
          extracted: {
            plot_code: claim.plot_code_raw,
            crop: claim.crop_declared,
            loss_date: claim.loss_date,
          },
          missing: input.missing,
          recentMessages,
          injectionDetected: input.injection_detected,
          hadAudio: input.had_audio,
          audioTranscriptFailed: input.audio_transcript_failed,
          validationNotes: input.validation_notes,
        });

        const templateId = generated.model_generated
          ? "AI-INTAKE"
          : missingSlotToTemplateId(firstSlot);

        await db.run(
          `INSERT INTO messages (id, claim_id, direction, channel, template_id, content, content_en, audio_ref, created_at)
           VALUES (?, ?, 'outbound', 'chat', ?, ?, ?, NULL, ?)`,
          [msgId, input.claim_id, templateId, generated.ur, generated.en, now]
        );

        await db.run(
          "UPDATE claims SET status = 'NEEDS_INFO', requests_count = ?, updated_at = ? WHERE id = ?",
          [nextCount, now, input.claim_id]
        );

        const data: RequestMoreOutput = {
          message_id: msgId,
          template_id: templateId,
          slot_values: { slot: firstSlot, attempt: String(nextCount) },
          parked: false,
        };
        return {
          data,
          confidence: "high",
        };
      },
    }
  );
}
