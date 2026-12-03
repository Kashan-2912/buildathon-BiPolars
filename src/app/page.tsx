"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AppNav } from "@/components/AppNav";
import { RadarSlider } from "@/components/RadarSlider";
import { generateRadarThumbs } from "@/lib/earthengine/radar-visuals";
import { ArrowRight } from "lucide-react";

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

const MZ101_RING: [number, number][] = [
  [71.1911, 30.07225],
  [71.1929, 30.07225],
  [71.1929, 30.07375],
  [71.1911, 30.07375],
  [71.1911, 30.07225],
];

const PIPELINE_STEPS = [
  {
    num: "01",
    title: "Farmer account in Urdu",
    detail:
      "Voice notes and text arrive in a right-to-left chat. Claimant text stays wrapped as untrusted data; missing plot or date fields trigger a targeted request instead of a guess.",
  },
  {
    num: "02",
    title: "Field photo forensics",
    detail:
      "EXIF coordinates and timestamps are measured against the insured polygon. Exact SHA-256 and 64-bit perceptual hashes catch reused photos within and across claims.",
  },
  {
    num: "03",
    title: "Sentinel-1 SAR hydrology",
    detail:
      "Only polygon coordinates and dates leave for Google Earth Engine. Pre/post VV passes measure flood share while a 90-day VH series verifies pre-loss crop growth.",
  },
  {
    num: "04",
    title: "Deterministic rules and human approval",
    detail:
      "Plain code computes policy eligibility, fraud points, conflicts, and routing. Every dossier sentence cites stored tool evidence, and a named adjuster makes every payout decision.",
  },
];

export default function HomePage() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const previewThumbs = useMemo(
    () =>
      generateRadarThumbs({
        plotId: "plot-001",
        ring: MZ101_RING,
        floodedPct: 78.0,
        preDate: "2025-08-14",
        postDate: "2025-08-20",
      }),
    []
  );

  useEffect(() => {
    fetch("/api/health")
      .then((r) => r.json())
      .then((d) => setHealth(d))
      .catch((e) => setError(String(e)))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="min-h-screen bg-[#F7F5F0] text-[#1A1D1F]">
      <AppNav />

      <main className="mx-auto max-w-[1360px] px-6 py-12 lg:py-16 space-y-16 enter-fade">
        {/* Asymmetric Hero */}
        <section className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
          <div className="space-y-6 lg:col-span-5">
            <div className="flex items-center gap-2 font-mono-code tabular text-xs text-[#525860]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#166534]" />
              <span>Muzaffargarh · 30.073°N 71.192°E</span>
            </div>

            <h1 className="text-[36px] font-medium leading-[1.06] tracking-[-0.025em] text-[#1A1D1F] lg:text-[48px]">
              Flood claim dossiers from orbit, in minutes
            </h1>

            <p className="max-w-lg text-[17px] leading-[1.6] text-[#525860]">
              Farmers wait months because manual field assessment stalls after every monsoon.
              Our agent fuses an Urdu voice note, field photos, and Sentinel-1 radar into one
              evidence-cited dossier while keeping every payout with a named adjuster.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                href="/adjuster"
                className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#0F5C7A] px-5 text-sm font-medium text-white transition-colors duration-150 hover:bg-[#0B4A63] active:scale-[0.98]"
              >
                <span>Open adjuster workbench</span>
                <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
              </Link>
              <Link
                href="/farmer"
                className="inline-flex h-11 items-center rounded-lg border border-[#1A1D1F]/12 bg-white px-5 text-sm font-medium text-[#1A1D1F] transition-colors duration-150 hover:bg-[#F0EDE6]"
              >
                Open farmer chat
              </Link>
            </div>
          </div>

          {/* Product Moment: Live Orbital Dossier Preview */}
          <div className="lg:col-span-7">
            <div className="rounded-2xl border border-[#1A1D1F]/10 bg-white p-5 shadow-[0_8px_24px_rgba(0,0,0,0.05)] space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1A1D1F]/8 pb-3">
                <div className="flex items-center gap-2.5">
                  <span className="font-mono-code tabular text-sm font-medium text-[#1A1D1F]">
                    Claim S-01
                  </span>
                  <span className="text-xs text-[#717780]">
                    Plot MZ-101 · Rice · 2025-08-18
                  </span>
                </div>
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#166534]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#166534]" />
                  Fast-track · Awaiting human
                </span>
              </div>

              <RadarSlider
                preSrc={previewThumbs.pre}
                postSrc={previewThumbs.post}
                maskSrc={previewThumbs.mask}
                preDates={["2025-08-14"]}
                postDates={["2025-08-20"]}
                floodedPct={78.0}
                confidence="high"
                source="precomputed"
              />

              <div className="grid grid-cols-3 divide-x divide-[#1A1D1F]/8 border-t border-[#1A1D1F]/8 pt-3">
                <div className="pr-3">
                  <div className="text-xs text-[#717780]">Flooded share</div>
                  <div className="mt-0.5 font-mono-code tabular text-lg font-medium text-[#0F5C7A]">
                    78.0%
                  </div>
                </div>
                <div className="px-3">
                  <div className="text-xs text-[#717780]">Fraud score</div>
                  <div className="mt-0.5 font-mono-code tabular text-lg font-medium text-[#1A1D1F]">
                    0 / 100
                  </div>
                </div>
                <div className="pl-3">
                  <div className="text-xs text-[#717780]">Conflicts</div>
                  <div className="mt-0.5 font-mono-code tabular text-lg font-medium text-[#166534]">
                    0 found
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Quiet Live Telemetry Strip */}
        <section className="rounded-xl border border-[#1A1D1F]/10 bg-white">
          {loading ? (
            <div className="px-6 py-5 text-sm text-[#717780]">
              Loading live system telemetry and Punjab radar cache...
            </div>
          ) : error ? (
            <div className="px-6 py-5 text-sm text-[#B42318]">
              Health check failed: {error}
            </div>
          ) : health ? (
            <div className="grid divide-y divide-[#1A1D1F]/8 sm:grid-cols-2 sm:divide-y-0 sm:divide-x lg:grid-cols-4">
              <div className="px-6 py-5">
                <div className="text-xs text-[#717780]">AI engine</div>
                <div className="mt-1 font-mono-code text-base font-medium text-[#1A1D1F]">
                  {health.gemini.effective_mode === "llm"
                    ? health.gemini.model
                    : "Deterministic fallback"}
                </div>
                <div className="mt-1 text-xs text-[#525860]">
                  {health.gemini.configured
                    ? "Live multimodal key active"
                    : "Offline deterministic mode"}
                </div>
              </div>

              <div className="px-6 py-5">
                <div className="text-xs text-[#717780]">Radar archive</div>
                <div className="mt-1 font-mono-code tabular text-base font-medium text-[#1A1D1F]">
                  {health.earth_engine.cached_plots} Punjab plots
                </div>
                <div className="mt-1 text-xs text-[#525860]">
                  Mode: {health.flags.demo_mode} · GEE{" "}
                  {health.earth_engine.configured ? "live auth" : "allow-listed"}
                </div>
              </div>

              <div className="px-6 py-5">
                <div className="text-xs text-[#717780]">Audit hash chain</div>
                <div className="mt-1 flex items-center gap-2 text-base font-medium text-[#1A1D1F]">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      health.audit_chain.valid ? "bg-[#166534]" : "bg-[#B42318]"
                    }`}
                  />
                  <span>{health.audit_chain.valid ? "Verified" : "Broken"}</span>
                </div>
                <div className="mt-1 font-mono-code tabular text-xs text-[#525860]">
                  {health.audit_chain.total_entries} append-only entries
                </div>
              </div>

              <div className="px-6 py-5">
                <div className="text-xs text-[#717780]">Active claims and switch</div>
                <div className="mt-1 font-mono-code tabular text-base font-medium text-[#1A1D1F]">
                  {health.claims_count} claims
                </div>
                <div className="mt-1 text-xs text-[#525860]">
                  Stop switch:{" "}
                  <span
                    className={
                      health.flags.agent_enabled
                        ? "font-medium text-[#166534]"
                        : "font-medium text-[#B42318]"
                    }
                  >
                    {health.flags.agent_enabled ? "Armed" : "Paused"}
                  </span>
                </div>
              </div>
            </div>
          ) : null}
        </section>

        {/* Evidence Pipeline Ledger */}
        <section className="grid gap-8 border-t border-[#1A1D1F]/10 pt-10 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-4">
            <h2 className="text-2xl font-medium tracking-[-0.015em] text-[#1A1D1F]">
              Four evidence streams, one audit trail
            </h2>
            <p className="text-sm leading-[1.6] text-[#525860]">
              Every numeric metric comes from deterministic Python/TypeScript rules. The model
              parses Urdu intake, inspects photos under escalate-only guardrails, and cites tool
              outputs without touching money.
            </p>
            <div className="pt-1">
              <Link
                href="/governance"
                className="text-sm font-medium text-[#0F5C7A] hover:underline"
              >
                Inspect governance card and live red team probes
              </Link>
            </div>
          </div>

          <div className="divide-y divide-[#1A1D1F]/10 rounded-xl border border-[#1A1D1F]/10 bg-white lg:col-span-8">
            {PIPELINE_STEPS.map((step) => (
              <div
                key={step.num}
                className="grid gap-2 px-6 py-5 sm:grid-cols-[56px_220px_1fr] sm:items-baseline"
              >
                <span className="font-mono-code tabular text-xs text-[#717780]">
                  {step.num}
                </span>
                <span className="text-sm font-medium text-[#1A1D1F]">
                  {step.title}
                </span>
                <p className="text-sm leading-[1.55] text-[#525860]">
                  {step.detail}
                </p>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
