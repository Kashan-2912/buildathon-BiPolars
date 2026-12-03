import { DbClient } from "@/lib/db/client";
import { ToolEnvelope } from "@/lib/schemas/envelope";
import {
  GetPlotInput,
  GetPlotInputSchema,
  GetPlotOutput,
} from "@/lib/schemas/tools";
import { executeTool, ToolGuardError } from "./base";

export async function toolGetPlot(
  db: DbClient,
  claimId: string,
  rawInput: GetPlotInput
): Promise<ToolEnvelope<GetPlotOutput>> {
  const input = GetPlotInputSchema.parse(rawInput);

  return executeTool(
    { db, claimId },
    {
      tool: "get_plot",
      evidencePrefix: "plot",
      input,
      handler: async () => {
        const plot = await db.get<{
          id: string;
          plot_code: string;
          farmer_id: string;
          geom_geojson: string;
          area_ha: number;
          district: string;
          declared_crop: string;
          tenure_evidence_ref: string | null;
        }>("SELECT * FROM plots WHERE UPPER(plot_code) = UPPER(?)", [
          input.plot_code,
        ]);

        if (!plot) {
          throw new ToolGuardError(
            "PLOT_NOT_FOUND",
            `Plot code ${input.plot_code} does not exist in the registry.`
          );
        }

        const farmer = await db.get<{
          tenure_type: "owner" | "tenant" | "sharecropper";
        }>("SELECT tenure_type FROM farmers WHERE id = ?", [plot.farmer_id]);

        const policy = await db.get<{
          policy_no: string;
          crop: string;
          sum_insured: number;
          deductible_pct: number;
          perils_json: string;
          start_date: string;
          end_date: string;
          status: string;
        }>("SELECT * FROM policies WHERE plot_id = ? LIMIT 1", [plot.id]);

        const data: GetPlotOutput = {
          plot_id: plot.id,
          plot_code: plot.plot_code,
          farmer_id: plot.farmer_id,
          geom_geojson: JSON.parse(plot.geom_geojson),
          area_ha: plot.area_ha,
          district: plot.district,
          declared_crop: plot.declared_crop,
          tenure_type: farmer?.tenure_type ?? "owner",
          tenure_evidence_ref: plot.tenure_evidence_ref,
          policy: policy
            ? {
                policy_no: policy.policy_no,
                crop: policy.crop,
                sum_insured: policy.sum_insured,
                deductible_pct: policy.deductible_pct,
                perils: JSON.parse(policy.perils_json) as string[],
                start_date: policy.start_date,
                end_date: policy.end_date,
                status: policy.status,
              }
            : null,
        };

        return {
          data,
          confidence: "high",
        };
      },
    }
  );
}
