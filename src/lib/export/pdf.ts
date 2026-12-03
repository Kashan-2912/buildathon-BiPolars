import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

interface DossierJsonLike {
  dossier_id: string;
  claim_id: string;
  claim_code: string;
  version: number;
  generated_at: string;
  route: string;
  route_reason: string;
  claim?: {
    crop_declared?: string | null;
    loss_date?: string | null;
    description_raw?: string | null;
  };
  plot?: {
    plot_code?: string;
    district?: string;
    area_ha?: number;
    tenure_type?: string;
    policy?: {
      policy_no?: string;
      insurer?: string;
      sum_insured?: number;
      deductible_pct?: number;
    } | null;
  } | null;
  flood_mask?: {
    flooded_pct?: number;
    flooded_ha?: number;
    confidence?: string;
    source?: string;
    gap_days?: number | null;
    limitations?: string[];
  } | null;
  cultivation_check?: {
    status?: string;
    amplitude_db?: number;
  } | null;
  policy_rules?: {
    eligible?: boolean;
    payout_range?: { low: number; high: number; currency: string };
    flags?: string[];
  } | null;
  fraud_score?: {
    score?: number;
    reasons?: Array<{ rule_id: string; points: number; text: string }>;
  } | null;
  conflicts?: Array<{
    conflict_id: string;
    severity: string;
    title: string;
    detail: string;
  }>;
  narrative?: Array<{
    sentence: string;
    evidence_refs: string[];
    model_generated: boolean;
  }>;
}

function wrapLine(text: string, maxChars: number): string[] {
  const words = text.replace(/[^\x20-\x7E]/g, " ").split(/\s+/);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    if (!w) continue;
    if ((cur + " " + w).trim().length > maxChars) {
      if (cur) lines.push(cur);
      cur = w;
    } else {
      cur = (cur + " " + w).trim();
    }
  }
  if (cur) lines.push(cur);
  return lines.length > 0 ? lines : [""];
}

export async function generateDossierPdf(params: {
  dossier: DossierJsonLike;
  decisions: Array<{
    decision: string;
    reason: string;
    adjuster_name: string;
    created_at: string;
  }>;
  chainValid: boolean;
  totalLogEntries: number;
}): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  let page = doc.addPage([595, 842]);
  let y = 795;

  const ensureSpace = (needed = 40) => {
    if (y < needed) {
      page = doc.addPage([595, 842]);
      y = 795;
    }
  };

  const drawTextLine = (
    text: string,
    opts?: { size?: number; isBold?: boolean; color?: [number, number, number]; indent?: number }
  ) => {
    const size = opts?.size ?? 10;
    const isBold = opts?.isBold ?? false;
    const [r, g, b] = opts?.color ?? [0.1, 0.14, 0.2];
    const indent = opts?.indent ?? 45;
    for (const line of wrapLine(text, Math.floor(88 * (10 / size)))) {
      ensureSpace(45);
      page.drawText(line, {
        x: indent,
        y,
        size,
        font: isBold ? bold : font,
        color: rgb(r, g, b),
      });
      y -= size + 5;
    }
  };

  const d = params.dossier;
  drawTextLine("FLOOD CLAIM AGENT - ADJUSTER EVIDENCE DOSSIER", {
    size: 15,
    isBold: true,
    color: [0.0, 0.35, 0.56],
  });
  drawTextLine(
    `Claim: ${d.claim_code} | Dossier v${d.version} | Route: ${d.route.toUpperCase()} | Generated: ${d.generated_at.slice(0, 19)}Z`,
    { size: 9, color: [0.35, 0.4, 0.48] }
  );
  y -= 6;

  drawTextLine("1. PLOT & POLICY SUMMARY", { size: 11, isBold: true });
  drawTextLine(
    `Plot: ${d.plot?.plot_code ?? "N/A"} (${d.plot?.district ?? "Punjab"}, ${d.plot?.area_ha ?? 0} ha) | Tenure: ${d.plot?.tenure_type ?? "owner"} | Declared Crop: ${d.claim?.crop_declared ?? "N/A"} | Loss Date: ${d.claim?.loss_date ?? "N/A"}`
  );
  drawTextLine(
    `Policy: ${d.plot?.policy?.policy_no ?? "N/A"} (${d.plot?.policy?.insurer ?? "N/A"}) | Eligible: ${d.policy_rules?.eligible ? "YES" : "NO"} | Indicative Payout Range: PKR ${(d.policy_rules?.payout_range?.low ?? 0).toLocaleString("en-US")} - ${(d.policy_rules?.payout_range?.high ?? 0).toLocaleString("en-US")} (non-actuarial)`
  );
  y -= 6;

  drawTextLine("2. SENTINEL-1 SAR RADAR & VEGETATION SIGNALS", { size: 11, isBold: true });
  drawTextLine(
    `Flooded Area: ${d.flood_mask?.flooded_pct?.toFixed(1) ?? "0.0"}% (${d.flood_mask?.flooded_ha?.toFixed(2) ?? "0.00"} ha) | Confidence: ${d.flood_mask?.confidence ?? "low"} | Source: ${d.flood_mask?.source ?? "precomputed"} | Pass Gap: ${d.flood_mask?.gap_days ?? "N/A"} days`
  );
  drawTextLine(
    `Pre-loss Cultivation (VH 90d): ${d.cultivation_check?.status ?? "not_assessed"} (amplitude ${d.cultivation_check?.amplitude_db ?? 0} dB)`
  );
  y -= 6;

  drawTextLine("3. DETERMINISTIC FRAUD SCORE & ROUTING", { size: 11, isBold: true });
  drawTextLine(`Total Fraud Score: ${d.fraud_score?.score ?? 0} / 100 | Route Reason: ${d.route_reason}`);
  for (const r of d.fraud_score?.reasons ?? []) {
    drawTextLine(`- [${r.rule_id} +${r.points}] ${r.text}`, { indent: 55, size: 9 });
  }
  y -= 6;

  drawTextLine("4. EVIDENCE CONFLICTS", { size: 11, isBold: true });
  if (!d.conflicts || d.conflicts.length === 0) {
    drawTextLine("No conflicts detected across farmer account, photos, radar, and policy records.");
  } else {
    for (const c of d.conflicts) {
      drawTextLine(`- [${c.conflict_id} / ${c.severity}] ${c.title}: ${c.detail}`, {
        indent: 55,
        size: 9,
      });
    }
  }
  y -= 6;

  drawTextLine("5. CITED NARRATIVE SUMMARY (100% Evidence-Linked)", { size: 11, isBold: true });
  for (const n of d.narrative ?? []) {
    const label = n.model_generated ? "[AI-Generated]" : "[Deterministic]";
    drawTextLine(`${label} ${n.sentence} [Refs: ${n.evidence_refs.join(", ")}]`, {
      indent: 50,
      size: 9.5,
    });
  }
  y -= 6;

  drawTextLine("6. HUMAN ADJUSTER DECISIONS & AUDIT INTEGRITY", { size: 11, isBold: true });
  drawTextLine(
    `Hash-Chained Action Log Integrity: ${params.chainValid ? "VERIFIED" : "BROKEN"} (${params.totalLogEntries} entries). Agent never decides payouts.`
  );
  if (params.decisions.length === 0) {
    drawTextLine("Status: Awaiting named human adjuster decision.");
  } else {
    for (const dec of params.decisions) {
      drawTextLine(
        `- ${dec.decision.toUpperCase()} by ${dec.adjuster_name} at ${dec.created_at}: "${dec.reason}"`,
        { indent: 55, size: 9.5 }
      );
    }
  }

  y -= 6;
  drawTextLine("7. RADAR KNOWN LIMITATIONS", { size: 10, isBold: true });
  for (const lim of d.flood_mask?.limitations ?? []) {
    drawTextLine(`- ${lim}`, { indent: 55, size: 8.5, color: [0.35, 0.4, 0.48] });
  }

  return doc.save();
}
