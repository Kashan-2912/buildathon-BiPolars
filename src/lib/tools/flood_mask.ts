import { DbClient } from "@/lib/db/client";
import { runFloodMaskAnalysis } from "@/lib/earthengine/client";
import { ToolEnvelope } from "@/lib/schemas/envelope";
import {
  FloodMaskInput,
  FloodMaskInputSchema,
  FloodMaskOutput,
} from "@/lib/schemas/tools";
import { executeTool, ToolGuardError } from "./base";

export async function toolFloodMask(
  db: DbClient,
  claimId: string,
  rawInput: FloodMaskInput
): Promise<ToolEnvelope<FloodMaskOutput>> {
  const input = FloodMaskInputSchema.parse(rawInput);

  return executeTool(
    { db, claimId },
    {
      tool: "flood_mask",
      evidencePrefix: "flood",
      input,
      handler: async () => {
        const plot = await db.get<{
          id: string;
          geom_geojson: string;
          area_ha: number;
        }>("SELECT id, geom_geojson, area_ha FROM plots WHERE id = ?", [
          input.plot_id,
        ]);

        if (!plot) {
          throw new ToolGuardError(
            "PLOT_NOT_FOUND",
            `Plot ${input.plot_id} not found for flood_mask.`
          );
        }

        const data = await runFloodMaskAnalysis(db, {
          plot_id: plot.id,
          geom_geojson: JSON.parse(plot.geom_geojson),
          area_ha: plot.area_ha,
          loss_date: input.loss_date,
          mode: input.mode,
        });

        return {
          data,
          confidence: data.confidence,
        };
      },
    }
  );
}
