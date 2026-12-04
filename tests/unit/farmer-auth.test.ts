import { afterEach, describe, it, expect, vi } from "vitest";
import { NextRequest } from "next/server";
import {
  ensureFarmerAccountTables,
  maskFarmerName,
  maskPhoneNumber,
  normalizePhoneDigits,
  validateFarmerPin,
} from "@/lib/db/farmer-accounts";
import {
  createClaimToken,
  createFarmerSessionToken,
  createSessionToken,
  FARMER_COOKIE_NAME,
  requireClaimScope,
  SESSION_COOKIE_NAME,
  verifyFarmerSessionToken,
  verifySessionToken,
} from "@/lib/auth/session";
import { createTestDb, type DbClient } from "@/lib/db/client";
import { seedDatabase } from "@/lib/seed/seed";

let activeTestDb: (DbClient & { close: () => void }) | null = null;

vi.mock("@/lib/db/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/db/client")>();
  return {
    ...actual,
    getDb: async () => activeTestDb ?? actual.getDb(),
  };
});

import { POST as messagesPost } from "@/app/api/claims/[id]/messages/route";
import { POST as dispatchPost } from "@/app/api/claims/[id]/dispatch/route";
import { POST as overridePost } from "@/app/api/claims/[id]/override/route";
import { GET as farmerClaimsGet } from "@/app/api/farmer/claims/route";
import { GET as claimStatusGet } from "@/app/api/claims/[id]/status/route";

afterEach(() => {
  if (activeTestDb) {
    activeTestDb.close();
    activeTestDb = null;
  }
});

describe("Farmer portal accounts, phone/PIN helpers, and portal isolation", () => {
  it("normalizes Pakistani 11-digit mobile numbers and enforces exact 4-digit PIN", () => {
    expect(normalizePhoneDigits("0300-1234567")).toBe("03001234567");
    expect(normalizePhoneDigits("+92 300 1234567")).toBe("03001234567");
    expect(normalizePhoneDigits("923001234567")).toBe("03001234567");
    expect(normalizePhoneDigits("0300123456")).toBeNull();
    expect(normalizePhoneDigits("030012345678")).toBeNull();
    expect(normalizePhoneDigits("04212345678")).toBeNull();
    expect(normalizePhoneDigits("12345")).toBeNull();

    expect(maskPhoneNumber("03001234567")).toBe("0300-***-4567");
    expect(maskFarmerName("Muhammad Bilal")).toBe("M. B***l");
    expect(validateFarmerPin("1234")).toBe(true);
    expect(validateFarmerPin("123")).toBe(false);
    expect(validateFarmerPin("12345")).toBe(false);
    expect(validateFarmerPin("123456")).toBe(false);
    expect(validateFarmerPin("12")).toBe(false);
    expect(validateFarmerPin("abcd")).toBe(false);
  });

  it("issues valid farmer tokens that can NEVER authenticate as staff/adjuster", async () => {
    const token = await createFarmerSessionToken({
      account_id: "acct-test-1",
      farmer_id: "farmer-acct-1",
      display_name: "Muhammad Bilal",
      phone_masked: "0300-***-4567",
    });

    const farmerDecoded = await verifyFarmerSessionToken(token);
    expect(farmerDecoded?.account_id).toBe("acct-test-1");
    expect(farmerDecoded?.display_name).toBe("Muhammad Bilal");

    // Cross-portal isolation: farmer session token must be rejected by staff session verifier
    const staffAttempt = await verifySessionToken(token);
    expect(staffAttempt).toBeNull();
  });

  it("allows signed-in farmers to access their own linked claim and blocks others", async () => {
    const db = await createTestDb();
    await seedDatabase(db);
    await ensureFarmerAccountTables(db);

    const token = await createFarmerSessionToken({
      account_id: "acct-owner-1",
      farmer_id: "farmer-001",
      display_name: "Bilal",
      phone_masked: "0300-***-4567",
    });

    await db.run(
      "INSERT INTO farmer_account_claims (account_id, claim_id, claim_token, created_at) VALUES (?, 'claim-s-01', 'ct_dummy', ?)",
      ["acct-owner-1", new Date().toISOString()]
    );

    const ownReq = new Request("http://localhost/api/claims/claim-s-01/status", {
      headers: { cookie: `${FARMER_COOKIE_NAME}=${encodeURIComponent(token)}` },
    });
    const ownScope = await requireClaimScope(ownReq, db, "claim-s-01");
    expect("ok" in ownScope && ownScope.ok).toBe(true);

    const otherReq = new Request("http://localhost/api/claims/claim-s-02/status", {
      headers: { cookie: `${FARMER_COOKIE_NAME}=${encodeURIComponent(token)}` },
    });
    const otherScope = await requireClaimScope(otherReq, db, "claim-s-02");
    expect("response" in otherScope && otherScope.response.status).toBe(403);

    db.close();
  });

  it("seeds all 3 ready-made staff portal accounts cleanly", async () => {
    const db = await createTestDb();
    await seedDatabase(db);
    const staff = await db.all<{ email: string; role: string }>(
      "SELECT email, role FROM adjusters ORDER BY id ASC"
    );
    expect(staff).toEqual([
      { email: "adjuster@floodclaim.pk", role: "adjuster" },
      { email: "senior.adjuster@floodclaim.pk", role: "adjuster" },
      { email: "admin@floodclaim.pk", role: "admin" },
    ]);
    db.close();
  });

  it("prefers signed-up farmer display_name in adjuster queue queries with seeded fallback", async () => {
    const db = await createTestDb();
    await seedDatabase(db);
    await ensureFarmerAccountTables(db);

    const now = new Date().toISOString();
    await db.run(
      `INSERT INTO farmer_accounts (id, farmer_id, display_name, phone_masked, phone_hash, pin_hash, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      ["acct-queue-1", "farmer-001", "Muhammad Bilal", "0300-***-4567", "ph_q1", "pin_q1", now]
    );
    await db.run(
      "INSERT INTO farmer_account_claims (account_id, claim_id, claim_token, created_at) VALUES (?, 'claim-s-01', 'ct_q1', ?)",
      ["acct-queue-1", now]
    );

    const rows = await db.all<{
      id: string;
      name_masked: string | null;
      account_name: string | null;
    }>(
      `SELECT c.id, f.name_masked,
              (SELECT fa.display_name FROM farmer_account_claims fac JOIN farmer_accounts fa ON fa.id = fac.account_id WHERE fac.claim_id = c.id LIMIT 1) as account_name
       FROM claims c
       LEFT JOIN farmers f ON f.id = c.farmer_id
       WHERE c.id IN ('claim-s-01', 'claim-s-02')
       ORDER BY c.id ASC`
    );

    expect(rows[0]?.account_name ?? rows[0]?.name_masked).toBe("Muhammad Bilal");
    expect(rows[1]?.account_name).toBeNull();
    expect(rows[1]?.name_masked).toBeTruthy();

    db.close();
  });
});

describe("Claim lifecycle safeguards (completed & under-review locks)", () => {
  it("normalizes claims with approve/reject decisions to CLOSED in farmer claims & status routes", async () => {
    const db = await createTestDb();
    await seedDatabase(db);
    await ensureFarmerAccountTables(db);
    activeTestDb = db;

    const now = new Date().toISOString();
    const adjuster = await db.get<{ id: string }>(
      "SELECT id FROM adjusters ORDER BY id ASC LIMIT 1"
    );
    const claimToken = await createClaimToken("claim-s-01");
    const farmerToken = await createFarmerSessionToken({
      account_id: "acct-norm-1",
      farmer_id: "farmer-001",
      display_name: "Bilal",
      phone_masked: "0300-***-4567",
    });

    await db.run(
      "INSERT INTO farmer_account_claims (account_id, claim_id, claim_token, created_at) VALUES (?, 'claim-s-01', ?, ?)",
      ["acct-norm-1", claimToken, now]
    );
    // Simulate a claim whose status was left at AWAITING_HUMAN even after an approve decision
    await db.run(
      "UPDATE claims SET status = 'AWAITING_HUMAN', updated_at = ? WHERE id = 'claim-s-01'",
      [now]
    );
    await db.run(
      `INSERT INTO decisions (id, claim_id, adjuster_id, decision, reason, previous_route, new_route, idempotency_key, created_at)
       VALUES (?, 'claim-s-01', ?, 'approve', 'Verified satellite flood loss.', 'fast_track', 'fast_track', NULL, ?)`,
      ["dec-norm-1", adjuster!.id, now]
    );

    const listReq = new NextRequest("http://localhost/api/farmer/claims", {
      headers: { cookie: `${FARMER_COOKIE_NAME}=${encodeURIComponent(farmerToken)}` },
    });
    const listRes = await farmerClaimsGet(listReq);
    expect(listRes.status).toBe(200);
    const listJson = (await listRes.json()) as {
      claims: Array<{ claim_id: string; status: string; final_decision: string | null }>;
    };
    const item = listJson.claims.find((c) => c.claim_id === "claim-s-01");
    expect(item?.status).toBe("CLOSED");
    expect(item?.final_decision).toBe("approve");

    const statusReq = new NextRequest("http://localhost/api/claims/claim-s-01/status", {
      headers: { "x-claim-token": claimToken },
    });
    const statusRes = await claimStatusGet(statusReq, {
      params: Promise.resolve({ id: "claim-s-01" }),
    });
    expect(statusRes.status).toBe(200);
    const statusJson = (await statusRes.json()) as {
      status: string;
      final_decision: string | null;
      status_banner: { template_id: string };
    };
    expect(statusJson.status).toBe("CLOSED");
    expect(statusJson.final_decision).toBe("approve");
    expect(statusJson.status_banner.template_id).toBe("T-OUT-APPROVED");
  });

  it("replies with T-STATUS-CLOSED and repairs status on completed claims without running intake/T-ECHO", async () => {
    const db = await createTestDb();
    await seedDatabase(db);
    await ensureFarmerAccountTables(db);
    activeTestDb = db;

    const now = new Date().toISOString();
    const adjuster = await db.get<{ id: string }>(
      "SELECT id FROM adjusters ORDER BY id ASC LIMIT 1"
    );
    const claimToken = await createClaimToken("claim-s-01");

    await db.run(
      "UPDATE claims SET status = 'DECIDED', updated_at = ? WHERE id = 'claim-s-01'",
      [now]
    );
    await db.run(
      `INSERT INTO decisions (id, claim_id, adjuster_id, decision, reason, previous_route, new_route, idempotency_key, created_at)
       VALUES (?, 'claim-s-01', ?, 'reject', 'No flood signature on plot.', 'standard', 'standard', NULL, ?)`,
      ["dec-closed-1", adjuster!.id, now]
    );

    const textReq = new NextRequest("http://localhost/api/claims/claim-s-01/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-claim-token": claimToken,
      },
      body: JSON.stringify({ text: "Can you re-check my plot?" }),
    });
    const textRes = await messagesPost(textReq, {
      params: Promise.resolve({ id: "claim-s-01" }),
    });
    expect(textRes.status).toBe(200);
    const textJson = (await textRes.json()) as {
      ok: boolean;
      status: string;
      locked: boolean;
      reply: { template_id: string; content_en: string };
    };
    expect(textJson.ok).toBe(true);
    expect(textJson.status).toBe("CLOSED");
    expect(textJson.locked).toBe(true);
    expect(textJson.reply.template_id).toBe("T-STATUS-CLOSED");
    expect(textJson.reply.content_en).toContain("decision: rejected");

    const repairedClaim = await db.get<{ status: string }>(
      "SELECT status FROM claims WHERE id = 'claim-s-01'"
    );
    expect(repairedClaim?.status).toBe("CLOSED");

    const confirmReq = new NextRequest("http://localhost/api/claims/claim-s-01/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-claim-token": claimToken,
      },
      body: JSON.stringify({ confirm: true }),
    });
    const confirmRes = await messagesPost(confirmReq, {
      params: Promise.resolve({ id: "claim-s-01" }),
    });
    expect(confirmRes.status).toBe(200);
    const confirmJson = (await confirmRes.json()) as {
      status: string;
      locked: boolean;
      reply: { template_id: string };
    };
    expect(confirmJson.status).toBe("CLOSED");
    expect(confirmJson.locked).toBe(true);
    expect(confirmJson.reply.template_id).toBe("T-STATUS-CLOSED");
  });

  it("replies with T-STATUS-REVIEW on under-review claims without triggering T-ECHO or changing status", async () => {
    const db = await createTestDb();
    await seedDatabase(db);
    await ensureFarmerAccountTables(db);
    activeTestDb = db;

    const now = new Date().toISOString();
    const claimToken = await createClaimToken("claim-s-02");
    await db.run(
      "UPDATE claims SET status = 'AWAITING_HUMAN', updated_at = ? WHERE id = 'claim-s-02'",
      [now]
    );
    await db.run("DELETE FROM decisions WHERE claim_id = 'claim-s-02'");

    const msgReq = new NextRequest("http://localhost/api/claims/claim-s-02/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-claim-token": claimToken,
      },
      body: JSON.stringify({ text: "Any update on my claim?" }),
    });
    const msgRes = await messagesPost(msgReq, {
      params: Promise.resolve({ id: "claim-s-02" }),
    });
    expect(msgRes.status).toBe(200);
    const msgJson = (await msgRes.json()) as {
      ok: boolean;
      status: string;
      locked: boolean;
      reply: { template_id: string; content_en: string };
    };
    expect(msgJson.ok).toBe(true);
    expect(msgJson.status).toBe("AWAITING_HUMAN");
    expect(msgJson.locked).toBe(true);
    expect(msgJson.reply.template_id).toBe("T-STATUS-REVIEW");
    expect(msgJson.reply.content_en).toContain("under review by an adjuster");

    const updatedClaim = await db.get<{ status: string }>(
      "SELECT status FROM claims WHERE id = 'claim-s-02'"
    );
    expect(updatedClaim?.status).toBe("AWAITING_HUMAN");
  });

  it("blocks dispatch and override with 409 CLAIM_ALREADY_CLOSED on finalized claims", async () => {
    const db = await createTestDb();
    await seedDatabase(db);
    activeTestDb = db;

    const now = new Date().toISOString();
    const adjuster = await db.get<{ id: string; name: string; email: string }>(
      "SELECT id, name, email FROM adjusters WHERE role = 'adjuster' ORDER BY id ASC LIMIT 1"
    );
    const staffToken = await createSessionToken({
      id: adjuster!.id,
      name: adjuster!.name,
      role: "adjuster",
      email: adjuster!.email,
    });

    await db.run(
      "UPDATE claims SET status = 'CLOSED', updated_at = ? WHERE id = 'claim-s-01'",
      [now]
    );
    await db.run(
      `INSERT INTO decisions (id, claim_id, adjuster_id, decision, reason, previous_route, new_route, idempotency_key, created_at)
       VALUES (?, 'claim-s-01', ?, 'approve', 'Approved for payout.', 'fast_track', 'fast_track', NULL, ?)`,
      ["dec-lock-1", adjuster!.id, now]
    );

    const dispatchReq = new NextRequest("http://localhost/api/claims/claim-s-01/dispatch", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: `${SESSION_COOKIE_NAME}=${encodeURIComponent(staffToken)}`,
      },
      body: JSON.stringify({ reason: "Send surveyor to re-verify completed claim." }),
    });
    const dispatchRes = await dispatchPost(dispatchReq, {
      params: Promise.resolve({ id: "claim-s-01" }),
    });
    expect(dispatchRes.status).toBe(409);
    const dispatchJson = (await dispatchRes.json()) as {
      error: { code: string };
    };
    expect(dispatchJson.error.code).toBe("CLAIM_ALREADY_CLOSED");

    const overrideReq = new NextRequest("http://localhost/api/claims/claim-s-01/override", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: `${SESSION_COOKIE_NAME}=${encodeURIComponent(staffToken)}`,
      },
      body: JSON.stringify({
        new_route: "field_verification",
        reason: "Override route on already completed claim.",
      }),
    });
    const overrideRes = await overridePost(overrideReq, {
      params: Promise.resolve({ id: "claim-s-01" }),
    });
    expect(overrideRes.status).toBe(409);
    const overrideJson = (await overrideRes.json()) as {
      error: { code: string };
    };
    expect(overrideJson.error.code).toBe("CLAIM_ALREADY_CLOSED");
  });
});
