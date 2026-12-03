"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AppNav } from "@/components/AppNav";
import {
  Satellite,
  MessageSquare,
  ClipboardCheck,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Cpu,
  Lock,
  ArrowRight,
  Database,
} from "lucide-react";

interface HealthResponse {
  ok: boolean;
  database: string;
  gemini: { configured: boolean; model: string; effective_mode: string };
  earth_engine: { configured: boolean; cached_plots: number; demo_mode: string };
  flags: {
    agent_enabled: boolean;
    demo_mode: string;
    agent_mode: string;
    require_crop_confirmed: boolean;
  };
  claims_count: number;
  audit_chain: { valid: boolean; total_entries: number };
}

export default function HomePage() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/health")
      .then((r) => r.json())
      .then((d) => setHealth(d))
      .catch((e) => setError(String(e)))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="min-h-screen bg-slate-50">
      <AppNav />

      <main className="mx-auto max-w-7xl px-4 py-8 space-y-8">
        {/* Hero */}
        <section className="rounded-2xl border border-slate-200 bg-gradient-to-br from-slate-900 via-[#0b2742] to-[#004f7c] p-8 text-white shadow-lg">
          <div className="max-w-3xl space-y-4">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-sky-200">
              <Satellite className="h-3.5 w-3.5" />
              AgriTech &amp; Climate · Human-in-the-Loop Claim Assessment
            </div>
            <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
              &ldquo;Farmers wait months because nobody can see their field. We can, from orbit, in minutes.&rdquo;
            </h1>
            <p className="text-sm leading-relaxed text-slate-200 sm:text-base">
              Flood Claim Agent fuses Urdu/Punjabi farmer voice notes, field photo EXIF &amp; perceptual hashes,
              Sentinel-1 SAR radar flood masks, and policy rules into an auditable adjuster-ready dossier.
              <strong> Every number comes from deterministic code. A named human approves every payout.</strong>
            </p>

            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                href="/farmer"
                className="inline-flex items-center gap-2 rounded-xl bg-[#009E73] px-5 py-3 text-sm font-bold text-white shadow hover:bg-[#008561] transition"
              >
                <MessageSquare className="h-4 w-4" />
                Open Farmer Chat (Urdu RTL)
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/adjuster"
                className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-slate-900 shadow hover:bg-slate-100 transition"
              >
                <ClipboardCheck className="h-4 w-4" />
                Open Adjuster Workbench (11 Seeded Scenarios)
              </Link>
              <Link
                href="/governance"
                className="inline-flex items-center gap-2 rounded-xl border border-white/30 bg-white/10 px-4 py-3 text-sm font-semibold text-white hover:bg-white/20 transition"
              >
                <ShieldCheck className="h-4 w-4" />
                Governance &amp; Live Red Team
              </Link>
            </div>
          </div>
        </section>

        {/* Live System Telemetry */}
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {loading ? (
            <div className="col-span-full rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
              Loading live system health &amp; seeding 50 Punjab flood plots...
            </div>
          ) : error ? (
            <div className="col-span-full rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">
              Health check failed: {error}
            </div>
          ) : health ? (
            <>
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                  <span>GEMINI AI ENGINE</span>
                  <Cpu className="h-4 w-4 text-[#0072B2]" />
                </div>
                <div className="mt-2 text-lg font-bold text-slate-900">
                  {health.gemini.effective_mode === "llm"
                    ? health.gemini.model
                    : "Deterministic Fallback"}
                </div>
                <div className="mt-1 text-xs text-slate-500">
                  {health.gemini.configured
                    ? "Live API key configured (L1-L6 multimodal)"
                    : "Offline deterministic mode active (zero-key ready)"}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                  <span>SENTINEL-1 SAR RADAR</span>
                  <Satellite className="h-4 w-4 text-[#009E73]" />
                </div>
                <div className="mt-2 text-lg font-bold text-slate-900">
                  {health.earth_engine.cached_plots} Punjab Plots
                </div>
                <div className="mt-1 text-xs text-slate-500">
                  Mode: <span className="font-semibold">{health.flags.demo_mode}</span> · GEE API{" "}
                  {health.earth_engine.configured ? "Live Auth" : "Allow-listed + Cache"}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                  <span>AUDIT HASH CHAIN (INV-6)</span>
                  <Lock className="h-4 w-4 text-[#009E73]" />
                </div>
                <div className="mt-2 flex items-center gap-1.5 text-lg font-bold text-slate-900">
                  {health.audit_chain.valid ? (
                    <>
                      <CheckCircle2 className="h-5 w-5 text-[#009E73]" />
                      <span>Verified</span>
                    </>
                  ) : (
                    <>
                      <AlertTriangle className="h-5 w-5 text-[#D55E00]" />
                      <span>Broken</span>
                    </>
                  )}
                </div>
                <div className="mt-1 text-xs text-slate-500">
                  {health.audit_chain.total_entries} append-only SHA-256 entries
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                  <span>SEEDED SCENARIOS &amp; SWITCH</span>
                  <Database className="h-4 w-4 text-[#E69F00]" />
                </div>
                <div className="mt-2 text-lg font-bold text-slate-900">
                  {health.claims_count} Active Claims
                </div>
                <div className="mt-1 text-xs text-slate-500">
                  Stop switch:{" "}
                  <span
                    className={`font-bold ${
                      health.flags.agent_enabled ? "text-[#009E73]" : "text-[#D55E00]"
                    }`}
                  >
                    {health.flags.agent_enabled ? "AGENT ARMED" : "PAUSED"}
                  </span>
                </div>
              </div>
            </>
          ) : null}
        </section>

        {/* 4 Evidence Fusion Pillars */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-bold text-slate-900">
            Core Architecture: 4 Evidence Types + Deterministic Guardrails
          </h2>
          <div className="mt-4 grid gap-4 md:grid-cols-4">
            <div className="rounded-xl border border-slate-100 bg-slate-50 p-4">
              <div className="text-xs font-bold text-[#0072B2]">1. FARMER ACCOUNT</div>
              <p className="mt-1 text-xs text-slate-600">
                Urdu RTL WhatsApp-style voice &amp; chat intake. Quoted inside{" "}
                <code>&lt;UNTRUSTED_FARMER_DATA&gt;</code>; missing fields trigger{" "}
                <code>request_more</code> (max 2 attempts).
              </p>
            </div>
            <div className="rounded-xl border border-slate-100 bg-slate-50 p-4">
              <div className="text-xs font-bold text-[#009E73]">2. FIELD PHOTOS</div>
              <p className="mt-1 text-xs text-slate-600">
                EXIF GPS &amp; timestamp distance to plot polygon, SHA-256 + 64-bit dHash
                cross-claim duplicate check, plus Gemini Vision under escalate-only RAI-5.
              </p>
            </div>
            <div className="rounded-xl border border-slate-100 bg-slate-50 p-4">
              <div className="text-xs font-bold text-[#E69F00]">3. SENTINEL-1 RADAR</div>
              <p className="mt-1 text-xs text-slate-600">
                Allow-listed GEE payload (INV-4: polygon + dates only). Computes VV flood %
                with JRC exclusion, 90-day VH cultivation check, and confidence band.
              </p>
            </div>
            <div className="rounded-xl border border-slate-100 bg-slate-50 p-4">
              <div className="text-xs font-bold text-[#D55E00]">4. POLICY &amp; AUDIT</div>
              <p className="mt-1 text-xs text-slate-600">
                Plain-code fraud rules (R1–R7), 7 conflict detectors (C-01–C-07), 100% cited
                narrative (INV-5), and human-only payouts (INV-1 / INV-2).
              </p>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
