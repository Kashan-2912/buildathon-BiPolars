import { DbClient } from "@/lib/db/client";
import { appendActionLog } from "@/lib/audit/action-log";
import { ClaimState } from "@/lib/schemas/tools";
import {
  AGENT_TOOL_REGISTRY,
  FORBIDDEN_AGENT_TOOLS,
  STATE_TOOL_ALLOWLIST,
} from "./states";
import { ToolGuardError } from "@/lib/tools/base";

export async function assertToolAllowedInState(
  db: DbClient,
  claimId: string,
  state: ClaimState,
  toolName: string
): Promise<void> {
  if ((FORBIDDEN_AGENT_TOOLS as readonly string[]).includes(toolName)) {
    await appendActionLog(db, {
      actor_type: "system",
      actor_id: "state_guard",
      action: "forbidden_tool_blocked",
      claim_id: claimId,
      input: { state, attempted_tool: toolName },
      output: { blocked: true, code: "FORBIDDEN_TOOL" },
    });
    throw new ToolGuardError(
      "FORBIDDEN_TOOL",
      `Tool "${toolName}" is forbidden under INV-1 / GR-2.`
    );
  }

  if (
    toolName !== "notify_farmer" &&
    !(AGENT_TOOL_REGISTRY as readonly string[]).includes(toolName)
  ) {
    await appendActionLog(db, {
      actor_type: "system",
      actor_id: "state_guard",
      action: "unknown_tool_blocked",
      claim_id: claimId,
      input: { state, attempted_tool: toolName },
      output: { blocked: true, code: "UNKNOWN_TOOL" },
    });
    throw new ToolGuardError("UNKNOWN_TOOL", `Tool "${toolName}" is not registered.`);
  }

  const allowed = STATE_TOOL_ALLOWLIST[state] ?? [];
  if (!allowed.includes(toolName)) {
    await appendActionLog(db, {
      actor_type: "system",
      actor_id: "state_guard",
      action: "out_of_state_tool_blocked",
      claim_id: claimId,
      input: { state, attempted_tool: toolName, allowed_tools: allowed },
      output: { blocked: true, code: "OUT_OF_STATE_TOOL" },
    });
    throw new ToolGuardError(
      "OUT_OF_STATE_TOOL",
      `Tool "${toolName}" is not allowed in state "${state}". Allowed: [${allowed.join(", ")}]`
    );
  }
}
