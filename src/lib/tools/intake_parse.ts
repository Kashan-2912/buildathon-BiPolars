import { DbClient } from "@/lib/db/client";
import { hashIdentifier } from "@/lib/auth/session";
import { geminiExtractIntake } from "@/lib/ai/gemini";
import { ToolEnvelope } from "@/lib/schemas/envelope";
import {
  IntakeParseInput,
  IntakeParseInputSchema,
  IntakeParseOutput,
  MissingSlot,
} from "@/lib/schemas/tools";
import { executeTool, ToolGuardError } from "./base";

export async function toolIntakeParse(
  db: DbClient,
  rawInput: IntakeParseInput
): Promise<ToolEnvelope<IntakeParseOutput>> {
  const input = IntakeParseInputSchema.parse(rawInput);

  return executeTool(
    { db, claimId: input.session_claim_id, bypassCache: true },
    {
      tool: "intake_parse",
      evidencePrefix: "intake",
      input: {
        session_claim_id: input.session_claim_id,
        has_text: Boolean(input.text),
        has_audio: Boolean(input.audio_base64 || input.audio_ref),
      },
      handler: async () => {
        const claim = await db.get<{
          id: string;
          farmer_id: string | null;
          plot_code_raw: string | null;
          crop_declared: string | null;
          loss_date: string | null;
          description_raw: string | null;
        }>(
          "SELECT id, farmer_id, plot_code_raw, crop_declared, loss_date, description_raw FROM claims WHERE id = ?",
          [input.session_claim_id]
        );
        if (!claim) {
          throw new ToolGuardError(
            "CLAIM_NOT_FOUND",
            `Claim ${input.session_claim_id} not found for session.`
          );
        }

        const recentRows = await db.all<{ direction: string; content: string }>(
          "SELECT direction, content FROM messages WHERE claim_id = ? ORDER BY created_at DESC LIMIT 6",
          [input.session_claim_id]
        );
        const recentMessages = [...recentRows].reverse();

        const extracted = await geminiExtractIntake(db, input.session_claim_id, {
          text: input.text,
          audioBase64: input.audio_base64,
          audioMimeType: input.audio_mime_type,
          existing: {
            plot_code: claim.plot_code_raw,
            crop: claim.crop_declared,
            loss_date: claim.loss_date,
          },
          recentMessages,
        });

        // Merge newly extracted fields with any already stored on the claim (from earlier replies)
        const plotCode = extracted.plot_code ?? claim.plot_code_raw ?? null;
        const crop = extracted.crop ?? claim.crop_declared ?? null;
        const lossDate = extracted.loss_date ?? claim.loss_date ?? null;
        const combinedDesc = [claim.description_raw, extracted.description]
          .filter(Boolean)
          .join(" | ")
          .slice(0, 1000);

        const missing: MissingSlot[] = [];
        if (!plotCode) missing.push("plot_code");
        if (!lossDate) missing.push("loss_date");
        if (!crop) missing.push("crop");

        // Resolve farmer_hash (either from input identifier or linked plot's farmer)
        let farmerHash = await hashIdentifier(
          input.farmer_identifier || input.session_claim_id
        );
        let farmerId = claim.farmer_id;
        let plotId: string | null = null;
        let policyId: string | null = null;

        if (plotCode) {
          const plotRow = await db.get<{
            id: string;
            farmer_id: string;
          }>("SELECT id, farmer_id FROM plots WHERE UPPER(plot_code) = UPPER(?)", [
            plotCode,
          ]);
          if (plotRow) {
            plotId = plotRow.id;
            farmerId = plotRow.farmer_id;
            const fRow = await db.get<{ farmer_hash: string }>(
              "SELECT farmer_hash FROM farmers WHERE id = ?",
              [farmerId]
            );
            if (fRow) farmerHash = fRow.farmer_hash;

            const pRow = await db.get<{ id: string }>(
              "SELECT id FROM policies WHERE plot_id = ? LIMIT 1",
              [plotId]
            );
            if (pRow) policyId = pRow.id;
          }
        }

        await db.run(
          `UPDATE claims
           SET farmer_id = COALESCE(?, farmer_id),
               plot_id = COALESCE(?, plot_id),
               policy_id = COALESCE(?, policy_id),
               plot_code_raw = ?,
               crop_declared = ?,
               loss_date = ?,
               description_raw = ?,
               missing_slots_json = ?,
               status = 'INTAKE_PARSED',
               updated_at = ?
           WHERE id = ?`,
          [
            farmerId,
            plotId,
            policyId,
            plotCode,
            crop,
            lossDate,
            combinedDesc,
            JSON.stringify(missing),
            new Date().toISOString(),
            input.session_claim_id,
          ]
        );

        const out: IntakeParseOutput = {
          farmer_hash: farmerHash,
          plot_code: plotCode,
          crop,
          loss_date: lossDate,
          description: extracted.description,
          missing,
          ambiguities: extracted.ambiguities,
          transcript: extracted.transcript,
          language: extracted.language,
          injection_detected: extracted.injection_detected,
        };

        return {
          data: out,
          confidence: missing.length === 0 ? "high" : "medium",
        };
      },
    }
  );
}
