import { NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { ensureSeeded } from "@/lib/seed/seed";
import { requireAdjuster } from "@/lib/auth/session";
import { verifyActionLogChain } from "@/lib/audit/action-log";
import { generateDossierPdf } from "@/lib/export/pdf";
import { apiError } from "@/lib/api/http";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const db = await getDb();
  await ensureSeeded(db);

  const auth = await requireAdjuster(req, db, id);
  if ("response" in auth) return auth.response;

  const claim = await db.get<{ id: string; claim_code: string }>(
    "SELECT id, claim_code FROM claims WHERE id = ? OR claim_code = ?",
    [id, id]
  );
  if (!claim) {
    return apiError(404, "CLAIM_NOT_FOUND", `Claim ${id} not found.`);
  }

  const dossierRow = await db.get<{ json: string }>(
    "SELECT json FROM dossiers WHERE claim_id = ? ORDER BY version DESC LIMIT 1",
    [claim.id]
  );
  if (!dossierRow) {
    return apiError(404, "DOSSIER_NOT_FOUND", "Dossier has not been generated for this claim yet.");
  }

  const decisions = await db.all<{
    decision: string;
    reason: string;
    adjuster_name: string;
    created_at: string;
  }>(
    `SELECT d.decision, d.reason, a.name as adjuster_name, d.created_at
     FROM decisions d
     JOIN adjusters a ON a.id = d.adjuster_id
     WHERE d.claim_id = ?
     ORDER BY d.created_at DESC`,
    [claim.id]
  );

  const chain = await verifyActionLogChain(db);
  const pdfBytes = await generateDossierPdf({
    dossier: JSON.parse(dossierRow.json),
    decisions,
    chainValid: chain.valid,
    totalLogEntries: chain.total_entries,
  });

  const body = new Uint8Array(pdfBytes.byteLength);
  body.set(pdfBytes);

  return new Response(body.buffer, {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="dossier-${claim.claim_code}.pdf"`,
    },
  });
}
