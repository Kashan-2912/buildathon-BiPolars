import { NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import {
  extractClaimTokenFromRequest,
  getSessionUserFromRequest,
  verifyClaimToken,
} from "@/lib/auth/session";
import { subscribeClaimEvents } from "@/lib/agent/events";
import { apiError } from "@/lib/api/http";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const db = await getDb();

  const adjuster = await getSessionUserFromRequest(req);
  if (!adjuster) {
    const token = extractClaimTokenFromRequest(req);
    const check = await verifyClaimToken(token, id);
    if (!check.valid) {
      return apiError(403, "FORBIDDEN", "Adjuster session or valid claim token required.");
    }
  }

  const claim = await db.get<{ status: string; route: string | null }>(
    "SELECT status, route FROM claims WHERE id = ?",
    [id]
  );
  if (!claim) {
    return apiError(404, "CLAIM_NOT_FOUND", `Claim ${id} not found.`);
  }

  const encoder = new TextEncoder();
  let unsubscribe = () => {};

  const stream = new ReadableStream({
    start(controller) {
      const send = (data: unknown) => {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
      };

      send({
        type: "state_change",
        claim_id: id,
        state: claim.status,
        route: claim.route,
        ts: new Date().toISOString(),
      });

      unsubscribe = subscribeClaimEvents(id, (evt) => {
        send(evt);
      });
    },
    cancel() {
      unsubscribe();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
