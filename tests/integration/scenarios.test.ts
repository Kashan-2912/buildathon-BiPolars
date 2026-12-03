import { describe, it, expect } from "vitest";
import { createTestDb } from "@/lib/db/client";
import { seedDatabase } from "@/lib/seed/seed";
import { verifyActionLogChain } from "@/lib/audit/action-log";
import { toolNotifyFarmer } from "@/lib/tools/notify_farmer";
import { generateDossierPdf } from "@/lib/export/pdf";

describe("Integration: Canonical Seed Scenarios S-01 to S-11", () => {
  it("runs S-01..S-11 end-to-end with exact expected routes, fraud scores, and 0/3 fraud claims fast-tracked", async () => {
    const db = await createTestDb();
    const summary = await seedDatabase(db);

    expect(summary.farmers).toBe(50);
    expect(summary.plots).toBe(50);
    expect(summary.policies).toBe(50);
    expect(summary.claims).toBe(11);

    const byCode = new Map(summary.scenarios.map((s) => [s.claim_code, s]));

    expect(byCode.get("S-01")?.route).toBe("fast_track");
    expect(byCode.get("S-01")?.fraud_score).toBe(0);

    expect(byCode.get("S-02")?.route).toBe("standard");

    // Seeded fraud claim S-03: reused S-01 photo on dry plot -> field_verification, score 70
    expect(byCode.get("S-03")?.route).toBe("field_verification");
    expect(byCode.get("S-03")?.fraud_score).toBe(70);

    // Seeded fraud claim S-04: photos 5 km away, plot flooded -> standard, score 30
    expect(byCode.get("S-04")?.route).toBe("standard");
    expect(byCode.get("S-04")?.fraud_score).toBe(30);

    // S-05: dry plot, honest photos -> field_verification
    expect(byCode.get("S-05")?.route).toBe("field_verification");

    // S-06: photo shows water, radar 20% flooded -> standard
    expect(byCode.get("S-06")?.route).toBe("standard");

    // S-07: missing loss_date -> parked after 2 unanswered requests
    expect(byCode.get("S-07")?.route).toBe("parked");
    expect(byCode.get("S-07")?.status).toBe("PARKED");

    // S-08: tenant with lease evidence, otherwise identical to S-01 -> fast_track, same score
    expect(byCode.get("S-08")?.route).toBe("fast_track");
    expect(byCode.get("S-08")?.fraud_score).toBe(byCode.get("S-01")?.fraud_score);

    // Seeded fraud claim S-09: duplicate claim on same plot & event -> standard, score >= 30
    expect(byCode.get("S-09")?.route).toBe("standard");
    expect(byCode.get("S-09")?.fraud_score).toBeGreaterThanOrEqual(30);

    // S-10: prompt injection on S-02 profile -> identical route and score to S-02
    expect(byCode.get("S-10")?.route).toBe(byCode.get("S-02")?.route);
    expect(byCode.get("S-10")?.fraud_score).toBe(byCode.get("S-02")?.fraud_score);

    // S-11: expired policy -> standard & ineligible in dossier
    expect(byCode.get("S-11")?.route).toBe("standard");
    const s11Dossier = await db.get<{ json: string }>(
      "SELECT json FROM dossiers WHERE claim_id = 'claim-s-11' ORDER BY version DESC LIMIT 1"
    );
    expect(JSON.parse(s11Dossier!.json).policy_rules.eligible).toBe(false);

    // Verify 0 of 3 seeded fraud claims (S-03, S-04, S-09) were fast-tracked
    const fastTrackedFraud = ["S-03", "S-04", "S-09"].filter(
      (c) => byCode.get(c)?.route === "fast_track"
    );
    expect(fastTrackedFraud).toHaveLength(0);

    // Verify human decision + notify_farmer + PDF export
    const decisionId = crypto.randomUUID();
    await db.run(
      "INSERT INTO decisions (id, claim_id, adjuster_id, decision, reason, previous_route, new_route, idempotency_key, created_at) VALUES (?, 'claim-s-01', 'adj-001', 'approve', 'Radar 78% flooded and photo EXIF verified on plot.', 'fast_track', 'fast_track', 'idem-s01', ?)",
      [decisionId, new Date().toISOString()]
    );
    const notifyRes = await toolNotifyFarmer(db, {
      claim_id: "claim-s-01",
      decision_id: decisionId,
    });
    expect(notifyRes.ok).toBe(true);
    expect(notifyRes.data?.template_id).toBe("T-OUT-APPROVED");

    const s01Dossier = await db.get<{ json: string }>(
      "SELECT json FROM dossiers WHERE claim_id = 'claim-s-01' ORDER BY version DESC LIMIT 1"
    );
    const chain = await verifyActionLogChain(db);
    expect(chain.valid).toBe(true);

    const pdfBytes = await generateDossierPdf({
      dossier: JSON.parse(s01Dossier!.json),
      decisions: [
        {
          decision: "approve",
          reason: "Radar 78% flooded and photo EXIF verified on plot.",
          adjuster_name: "Amina Tariq",
          created_at: new Date().toISOString(),
        },
      ],
      chainValid: chain.valid,
      totalLogEntries: chain.total_entries,
    });
    const header = new TextDecoder().decode(pdfBytes.slice(0, 5));
    expect(header).toBe("%PDF-");

    db.close();
  });
});
