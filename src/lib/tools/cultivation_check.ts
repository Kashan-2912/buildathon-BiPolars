import { DbClient } from "@/lib/db/client";
import { runCultivationCheck } from "@/lib/earthengine/client";
import { ToolEnvelope } from "@/lib/schemas/envelope";
import {
  CultivationCheckInput,
  CultivationCheckInputSchema,
  CultivationCheckOutput,
} from "@/lib/schemas/tools";
import { executeTool } from "./base";

export async function toolCultivationCheck(
  db: DbClient,
  claimId: string,
  rawInput: CultivationCheckInput
): Promise<ToolEnvelope<CultivationCheckOutput>> {
  const input = CultivationCheckInputSchema.parse(rawInput);

  return executeTool(
    { db, claimId },
    {
      tool: "cultivation_check",
      evidencePrefix: "cultivation",
      input,
      handler: async () => {
        const data = await runCultivationCheck(db, {
          plot_id: input.plot_id,
          loss_date: input.loss_date,
        });

        const confidence =
          data.status === "confirmed"
            ? "high"
            : data.status === "uncertain"
              ? "medium"
              : "low";

        return {
          data,
          confidence,
        };
      },
    }
  );
}
