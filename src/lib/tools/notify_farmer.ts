import { DbClient } from "@/lib/db/client";
import { ToolEnvelope } from "@/lib/schemas/envelope";
import { renderTemplate } from "@/lib/schemas/templates";
import {
  NotifyFarmerInput,
  NotifyFarmerInputSchema,
  NotifyFarmerOutput,
} from "@/lib/schemas/tools";
import { executeTool, ToolGuardError } from "./base";

/**
 * INV-2 / FR-27: Human-triggered ONLY.
 * Fails hard if no `approve` or `reject` decision row exists in `decisions`.
 * Always sends fixed templated Urdu (never LLM-generated text).
 */
export async function toolNotifyFarmer(
  db: DbClient,
  rawInput: NotifyFarmerInput
): Promise<ToolEnvelope<NotifyFarmerOutput>> {
  const input = NotifyFarmerInputSchema.parse(rawInput);

  return executeTool(
    { db, claimId: input.claim_id, bypassCache: true },
    {
      tool: "notify_farmer",
      evidencePrefix: "notify",
      input,
      // Human-triggered notifications still record in action_log even if agent paused
      skipStopSwitch: true,
      handler: async () => {
        const decision = await db.get<{
          id: string;
          claim_id: string;
          adjuster_id: string;
          decision: string;
          reason: string;
        }>(
          "SELECT id, claim_id, adjuster_id, decision, reason FROM decisions WHERE id = ? AND claim_id = ? AND decision IN ('approve', 'reject')",
          [input.decision_id, input.claim_id]
        );

        if (!decision) {
          throw new ToolGuardError(
            "INV2_NO_HUMAN_DECISION",
            "notify_farmer rejected: no valid human approve or reject decision row exists."
          );
        }

        const claim = await db.get<{ claim_code: string }>(
          "SELECT claim_code FROM claims WHERE id = ?",
          [input.claim_id]
        );
        const adjuster = await db.get<{ name: string }>(
          "SELECT name FROM adjusters WHERE id = ?",
          [decision.adjuster_id]
        );

        const templateId =
          decision.decision === "approve" ? "T-OUT-APPROVED" : "T-OUT-REJECTED";
        const rendered = renderTemplate(templateId, {
          code: claim?.claim_code ?? input.claim_id,
          adjuster: adjuster?.name ?? "Adjuster",
          reason: decision.reason,
        });

        const msgId = crypto.randomUUID();
        const now = new Date().toISOString();

        await db.run(
          `INSERT INTO messages (id, claim_id, direction, channel, template_id, content, content_en, audio_ref, created_at)
           VALUES (?, ?, 'outbound', 'chat', ?, ?, ?, NULL, ?)`,
          [msgId, input.claim_id, rendered.template_id, rendered.ur, rendered.en, now]
        );

        await db.run(
          "UPDATE claims SET status = 'CLOSED', updated_at = ? WHERE id = ?",
          [now, input.claim_id]
        );

        return {
          data: {
            message_id: msgId,
            template_id: rendered.template_id,
            text_ur: rendered.ur,
            text_en: rendered.en,
          },
          confidence: "high",
        };
      },
    }
  );
}
