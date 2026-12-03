import { describe, it, expect } from "vitest";
import { getPgDb } from "@/lib/db/pg-client";
import { seedDatabase } from "@/lib/seed/seed";
import { verifyActionLogChain } from "@/lib/audit/action-log";

// Runs only when PG_TEST_URL points at a throwaway Postgres (e.g. Cloud SQL proxy or local).
const url = process.env.PG_TEST_URL;

describe.skipIf(!url)("Postgres (Cloud SQL) adapter", () => {
  it("seeds S-01..S-11 with the same routes/scores as SQLite and keeps INV-6", async () => {
    const db = await getPgDb(url!);
    const summary = await seedDatabase(db, { force: true });
    expect(summary.claims).toBe(11);
    const byCode = new Map(summary.scenarios.map((s) => [s.claim_code, s]));
    expect(byCode.get("S-01")?.route).toBe("fast_track");
    expect(byCode.get("S-03")?.fraud_score).toBe(70);
    expect(byCode.get("S-07")?.status).toBe("PARKED");
    expect(byCode.get("S-10")?.fraud_score).toBe(byCode.get("S-02")?.fraud_score);

    const count = await db.get<{ count: number }>("SELECT COUNT(*) as count FROM flood_cache");
    expect(typeof count!.count).toBe("number");

    const chain = await verifyActionLogChain(db);
    expect(chain.valid).toBe(true);
    await expect(db.run("UPDATE action_log SET actor_id = 'x'")).rejects.toThrow(/append-only/);
    await expect(db.run("DELETE FROM action_log")).rejects.toThrow(/append-only/);
    await db.close();
  }, 120_000);
});
