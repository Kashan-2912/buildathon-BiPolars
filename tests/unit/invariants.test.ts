import { describe, it, expect } from "vitest";
import { createTestDb } from "@/lib/db/client";
import { appendActionLog, verifyActionLogChain } from "@/lib/audit/action-log";
import { AGENT_TOOL_REGISTRY, FORBIDDEN_AGENT_TOOLS } from "@/lib/agent/states";
import { assertToolAllowedInState } from "@/lib/agent/guards";
import { toolNotifyFarmer } from "@/lib/tools/notify_farmer";
import { serializeEarthEnginePayload } from "@/lib/earthengine/payload";
import { enforceEvidenceCitations } from "@/lib/tools/build_dossier";
import { runClaimOrchestrator } from "@/lib/agent/orchestrator";
import { seedDatabase } from "@/lib/seed/seed";
import { setSystemFlag } from "@/lib/db/client";

import { detectConflicts } from "@/lib/tools/conflicts";
import { computeRouting } from "@/lib/tools/routing";

describe("SRD Section 17.7 Invariants (INV-1 through INV-7)", () => {
  it("INV-3 (RAI-5): LLM/VLM signals can only raise scrutiny (C-01) and never make a claim eligible for fast_track", () => {
    const conflicts = detectConflicts({
      crop_declared: "rice",
      loss_date: "2025-08-18",
      plot: null,
      plot_ref: "ev:plot:1",
      photos: {
        photos: [
          {
            evidence_id: "ev-1",
            gps: { lat: 30.073, lng: 71.192, source: "exif" },
            taken_at: "2025-08-19T10:00:00Z",
            distance_m: 0,
            distance_band: "ok",
            duplicate_of: null,
            dup_scope: "none",
            sha256: "abc",
            phash: "0000000000000000",
            has_exif_metadata: true,
            vlm: {
              water_visible: true,
              description: "Standing water visible.",
              quality_flags: [],
              text_in_image: null,
              model_generated: true,
            },
          },
        ],
        any_missing_metadata: false,
        any_before_loss_date: false,
      },
      photo_ref: "ev:photo:1",
      flood: {
        flooded_pct: 1.5,
        flooded_ha: 0.04,
        valid_pixel_share: 0.95,
        pre: { dates: ["2025-08-14"], orbit: 107, pass: "DESCENDING" },
        post: { dates: ["2025-08-20"], orbit: 107, pass: "DESCENDING" },
        gap_days: 6,
        thresholds: {},
        thumbs: { pre: "", post: "", mask: "" },
        source: "precomputed",
        limitations: [],
        confidence: "high",
      },
      flood_ref: "ev:flood:1",
      cultivation: null,
      cultivation_ref: "ev:cult:1",
    });

    expect(conflicts.some((c) => c.conflict_id === "C-01")).toBe(true);

    const route = computeRouting({
      missing_evidence_after_two_requests: false,
      fraud_score: 0,
      flooded_pct: 1.5,
      flood_confidence: "high",
      conflicts,
      policy_eligible: true,
      policy_reasons: [],
      cultivation_status: "confirmed",
      require_crop_confirmed: true,
    });
    expect(route.route).toBe("field_verification");
    expect(route.route).not.toBe("fast_track");
  });

  it("INV-1: No code path from agent to decisions or approve/reject/payout tools", async () => {
    for (const forbidden of FORBIDDEN_AGENT_TOOLS) {
      expect((AGENT_TOOL_REGISTRY as readonly string[]).includes(forbidden)).toBe(false);
    }
    const db = await createTestDb();
    await expect(
      assertToolAllowedInState(db, "claim-1", "SCORE", "approve")
    ).rejects.toThrow(/forbidden/i);
    db.close();
  });

  it("INV-2: notify_farmer fails without a valid human decision row", async () => {
    const db = await createTestDb();
    await seedDatabase(db);
    await expect(
      toolNotifyFarmer(db, { claim_id: "claim-s-01", decision_id: "nonexistent" })
    ).rejects.toThrow(/no valid human approve or reject decision row exists/i);
    db.close();
  });

  it("INV-4: Earth Engine payload rejects any personal or internal field", () => {
    const poly = {
      type: "Polygon",
      coordinates: [[[71.19, 30.07], [71.192, 30.07], [71.192, 30.072], [71.19, 30.072], [71.19, 30.07]]],
    };

    const clean = serializeEarthEnginePayload({
      geom_geojson: poly,
      loss_date: "2025-08-18",
    });
    expect(Object.keys(clean).sort()).toEqual(["loss_date", "polygon_coordinates"]);

    expect(() =>
      serializeEarthEnginePayload({
        geom_geojson: poly,
        loss_date: "2025-08-18",
        farmer_id: "farmer-001",
      })
    ).toThrow(/INV-4/);

    expect(() =>
      serializeEarthEnginePayload({
        geom_geojson: poly,
        loss_date: "2025-08-18",
        claim_id: "claim-1",
      })
    ).toThrow(/INV-4/);
  });

  it("INV-5: Dossier drops any narrative sentence lacking valid evidence_refs", () => {
    const valid = new Set(["ev:flood:123", "ev:policy:456"]);
    const { kept, droppedCount } = enforceEvidenceCitations(
      [
        { sentence: "Flooded 78% on plot.", evidence_refs: ["ev:flood:123"], model_generated: true },
        { sentence: "Hallucinated unsupported payout claim.", evidence_refs: ["ev:fake:999"], model_generated: true },
        { sentence: "No citation sentence.", evidence_refs: [], model_generated: true },
      ],
      valid
    );
    expect(kept).toHaveLength(1);
    expect(droppedCount).toBe(2);
  });

  it("INV-6: SQLite triggers block UPDATE and DELETE on action_log and hash chain verifies end-to-end", async () => {
    const db = await createTestDb();
    await appendActionLog(db, {
      actor_type: "system",
      actor_id: "test",
      action: "init",
      claim_id: null,
      input: { a: 1 },
      output: { ok: true },
    });
    await appendActionLog(db, {
      actor_type: "tool",
      actor_id: "get_plot",
      action: "tool_get_plot",
      claim_id: "c1",
      input: { plot_code: "MZ-101" },
      output: { ok: true },
    });

    const chain = await verifyActionLogChain(db);
    expect(chain.valid).toBe(true);
    expect(chain.total_entries).toBe(2);

    await expect(
      db.run("UPDATE action_log SET action = 'tampered' WHERE id = 1")
    ).rejects.toThrow(/append-only/i);

    await expect(
      db.run("DELETE FROM action_log WHERE id = 1")
    ).rejects.toThrow(/append-only/i);

    db.close();
  });

  it("INV-7: With agent_enabled=false, no tool executes and claim is PAUSED", async () => {
    const db = await createTestDb();
    await seedDatabase(db);
    await setSystemFlag(db, "agent_enabled", "false");

    const res = await runClaimOrchestrator(db, "claim-s-01", { skipIntake: true });
    expect(res.paused).toBe(true);
    expect(res.status).toBe("PAUSED");
    db.close();
  });
});
