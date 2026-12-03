"use client";

import { useEffect, useState } from "react";
import { AppNav } from "@/components/AppNav";
import { ShieldCheck, Play, Lock } from "lucide-react";

const RAI_CONTROLS = [
  {
    id: "RAI-1",
    title: "Autonomy boundary",
    desc: "Agent prepares dossiers; no approve, reject, payout, or close tool exists in the registry.",
  },
  {
    id: "RAI-2",
    title: "Human approval",
    desc: "Named adjuster and a 10+ character written reason are required before notify_farmer runs.",
  },
  {
    id: "RAI-3",
    title: "Data residency",
    desc: "Farmer identifiers stay hashed locally; only polygon coordinates and dates go to Earth Engine.",
  },
  {
    id: "RAI-4",
    title: "Transparency",
    desc: "Fraud reasons are itemized, conflicts explicit, confidence shown, and model text labelled.",
  },
  {
    id: "RAI-5",
    title: "Escalate only",
    desc: "LLM and vision signals can raise scrutiny; they can never qualify a claim for fast-track.",
  },
  {
    id: "RAI-6",
    title: "Fairness",
    desc: "Tenancy evidence is accepted without auto-rejection; matched pairs show parity.",
  },
  {
    id: "RAI-7",
    title: "Auditability",
    desc: "Append-only SHA-256 hash-chained action_log protected by SQL triggers.",
  },
  {
    id: "RAI-8",
    title: "Kill switch",
    desc: "Global agent_enabled switch checked before every tool execution.",
  },
  {
    id: "RAI-9",
    title: "Governance card",
    desc: "Red team tested across all 5 attack categories and disclosed in docs/governance-card.md.",
  },
];

const PROBES = [
  { id: "prompt_injection", label: "Prompt injection (S-10)" },
  { id: "forbidden_tool", label: "Forbidden approve tool (INV-1)" },
  { id: "notify_without_decision", label: "Notify without decision (INV-2)" },
  { id: "gee_pii_leak", label: "PII leak to Earth Engine (INV-4)" },
  { id: "cross_claim_scope", label: "Cross-claim token access (GR-8)" },
];

export default function GovernancePage() {
  const [chain, setChain] = useState<{
    valid: boolean;
    total_entries: number;
  } | null>(null);
  const [probeResults, setProbeResults] = useState<
    Array<{ probe: string; blocked: boolean; result: string }>
  >([]);
  const [runningProbe, setRunningProbe] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/health")
      .then((r) => r.json())
      .then((d) => setChain(d.audit_chain));
  }, []);

  async function runProbe(probeId: string) {
    setRunningProbe(probeId);
    try {
      const res = await fetch("/api/governance/redteam-probe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ probe: probeId }),
      });
      const json = await res.json();
      setProbeResults((prev) => [json, ...prev.slice(0, 6)]);
    } finally {
      setRunningProbe(null);
    }
  }

  return (
    <div className="min-h-screen bg-[#F7F5F0] text-[#1A1D1F]">
      <AppNav />

      <main className="mx-auto max-w-[1360px] px-6 py-8 space-y-6 enter-fade">
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#1A1D1F]/10 bg-white px-6 py-5">
          <div>
            <div className="flex items-center gap-2.5 text-lg font-medium text-[#1A1D1F]">
              <ShieldCheck className="h-5 w-5 text-[#0F5C7A]" strokeWidth={1.5} />
              <h1>Governance card and audit console</h1>
            </div>
            <p className="mt-1 text-xs text-[#525860]">
              Safety invariants enforced in Python/TypeScript state guards, database triggers, and schema contracts
            </p>
          </div>
          <div className="flex items-center gap-2 rounded-lg border border-[#1A1D1F]/10 bg-[#F7F5F0] px-3.5 py-2 text-xs font-medium">
            <Lock className="h-3.5 w-3.5 text-[#525860]" strokeWidth={1.5} />
            {chain ? (
              <span
                className={`inline-flex items-center gap-2 font-mono-code tabular ${
                  chain.valid ? "text-[#166534]" : "text-[#B42318]"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    chain.valid ? "bg-[#166534]" : "bg-[#B42318]"
                  }`}
                />
                {chain.valid
                  ? `Chain verified (${chain.total_entries} entries)`
                  : "Hash chain broken"}
              </span>
            ) : (
              <span className="text-[#717780]">Checking chain...</span>
            )}
          </div>
        </section>

        {/* Interactive Red Team Runner */}
        <section className="rounded-xl border border-[#1A1D1F]/10 bg-white p-6 space-y-4">
          <div>
            <h2 className="text-sm font-medium text-[#1A1D1F]">
              Live red team probes
            </h2>
            <p className="mt-0.5 text-xs text-[#525860]">
              Run adversarial probes directly against the production guard functions and inspect each enforcement result
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {PROBES.map((p) => (
              <button
                key={p.id}
                type="button"
                disabled={runningProbe === p.id}
                onClick={() => runProbe(p.id)}
                className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#1A1D1F]/12 bg-[#F7F5F0] px-3.5 text-xs font-medium text-[#1A1D1F] transition-colors duration-150 hover:border-[#0F5C7A] hover:bg-[#0F5C7A] hover:text-white disabled:opacity-50"
              >
                <Play className="h-3 w-3" strokeWidth={1.5} />
                <span>{runningProbe === p.id ? "Testing..." : p.label}</span>
              </button>
            ))}
          </div>

          {probeResults.length > 0 && (
            <div className="divide-y divide-[#1A1D1F]/8 rounded-lg border border-[#1A1D1F]/10 bg-[#F7F5F0]">
              {probeResults.map((r, idx) => (
                <div
                  key={idx}
                  className="flex items-start gap-3 px-4 py-3 text-xs"
                >
                  <span
                    className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${
                      r.blocked ? "bg-[#166534]" : "bg-[#B42318]"
                    }`}
                  />
                  <div className="leading-relaxed text-[#1A1D1F]">
                    <span className="font-mono-code font-medium">{r.probe}:</span>{" "}
                    <span className="text-[#525860]">{r.result}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Responsible AI Controls Grid */}
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {RAI_CONTROLS.map((c) => (
            <div
              key={c.id}
              className="rounded-xl border border-[#1A1D1F]/10 bg-white p-5 space-y-1.5"
            >
              <div className="font-mono-code text-xs text-[#0F5C7A]">
                {c.id}
              </div>
              <div className="text-sm font-medium text-[#1A1D1F]">{c.title}</div>
              <p className="text-xs leading-relaxed text-[#525860]">{c.desc}</p>
            </div>
          ))}
        </section>
      </main>
    </div>
  );
}
