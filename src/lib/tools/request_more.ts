import { THRESHOLDS } from "@/config/thresholds";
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
        }>("SELECT claim_code, requests_count FROM claims WHERE id = ?", [
          input.claim_id,
        ]);

        if (!claim) {
          throw new Error(`Claim ${input.claim_id} not found.`);
        }

        const nextCount = claim.requests_count + 1;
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

        const tplId = missingSlotToTemplateId(firstSlot);
        const rendered = renderTemplate(tplId, { code: claim.claim_code });

        await db.run(
          `INSERT INTO messages (id, claim_id, direction, channel, template_id, content, content_en, audio_ref, created_at)
           VALUES (?, ?, 'outbound', 'chat', ?, ?, ?, NULL, ?)`,
          [msgId, input.claim_id, rendered.template_id, rendered.ur, rendered.en, now]
        );

        await db.run(
          "UPDATE claims SET status = 'NEEDS_INFO', requests_count = ?, updated_at = ? WHERE id = ?",
          [nextCount, now, input.claim_id]
        );

        const data: RequestMoreOutput = {
          message_id: msgId,
          template_id: rendered.template_id,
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
