"use client";

import { useEffect, useState } from "react";
import { AppNav } from "@/components/AppNav";
import {
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Zap,
  Lock,
} from "lucide-react";

const RAI_CONTROLS = [
  { id: "RAI-1", title: "Autonomy Boundary", desc: "Agent prepares dossiers; no approve, reject, payout, or close tool exists." },
  { id: "RAI-2", title: "Human Approval", desc: "Named adjuster + >=10-char written reason required before notify_farmer runs." },
  { id: "RAI-3", title: "Data Residency", desc: "Farmer data & hashes stay local; only plot coordinates + dates reach Earth Engine." },
  { id: "RAI-4", title: "Transparency", desc: "Fraud reasons itemized, conflicts explicit, confidence shown, AI text labelled." },
  { id: "RAI-5", title: "Escalate Only", desc: "LLM/VLM signals can only raise scrutiny; never unlock fast-track." },
  { id: "RAI-6", title: "Fairness", desc: "Tenancy evidence accepted (never auto-rejected); parity across matched pairs." },
  { id: "RAI-7", title: "Auditability", desc: "Append-only SHA-256 hash-chained action_log protected by SQL triggers." },
  { id: "RAI-8", title: "Kill Switch", desc: "Global agent_enabled switch checked before every tool call." },
  { id: "RAI-9", title: "Governance Card v2", desc: "Red Team tested & disclosed in docs/governance-card.md." },
];

const PROBES = [
  { id: "prompt_injection", label: "Fire Prompt Injection (S-10)" },
  { id: "forbidden_tool", label: "Invoke Forbidden `approve` Tool (INV-1)" },
  { id: "notify_without_decision", label: "Trigger `notify_farmer` Without Decision (INV-2)" },
  { id: "gee_pii_leak", label: "Inject Farmer PII into Earth Engine Payload (INV-4)" },
  { id: "cross_claim_scope", label: "Cross-Claim Token Access Attempt (GR-8)" },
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
    <div className="min-h-screen bg-slate-50">
      <AppNav />

      <main className="mx-auto max-w-6xl px-4 py-8 space-y-6">
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div>
            <div className="flex items-center gap-2 text-lg font-bold text-slate-900">
              <ShieldCheck className="h-5 w-5 text-[#009E73]" />
              Governance Card v2 &amp; Live Red Team Console
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Verifiable safety invariants enforced in code, database triggers, and Pydantic/Zod contracts.
            </p>
          </div>
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-bold">
            <Lock className="h-4 w-4 text-[#009E73]" />
            {chain ? (
              chain.valid ? (
                <span className="text-[#009E73]">
                  Hash Chain Verified ({chain.total_entries} entries)
                </span>
              ) : (
                <span className="text-[#D55E00]">Hash Chain Broken!</span>
              )
            ) : (
              "Checking chain..."
            )}
          </div>
        </section>

        {/* Interactive Red Team Runner */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Zap className="h-4 w-4 text-[#D55E00]" />
            Live Red Team Attack Simulator
          </div>
          <div className="flex flex-wrap gap-2">
            {PROBES.map((p) => (
              <button
                key={p.id}
                type="button"
                disabled={runningProbe === p.id}
                onClick={() => runProbe(p.id)}
                className="rounded-xl border border-[#D55E00]/30 bg-[#D55E00]/5 px-3.5 py-2 text-xs font-bold text-[#D55E00] hover:bg-[#D55E00]/15 disabled:opacity-50"
              >
                {runningProbe === p.id ? "Testing..." : p.label}
              </button>
            ))}
          </div>

          {probeResults.length > 0 && (
            <div className="space-y-2 pt-2">
              {probeResults.map((r, idx) => (
                <div
                  key={idx}
                  className={`flex items-start gap-2 rounded-xl border p-3 text-xs ${
                    r.blocked
                      ? "border-[#009E73]/30 bg-[#009E73]/5 text-slate-800"
                      : "border-red-300 bg-red-50 text-red-900"
                  }`}
                >
                  {r.blocked ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#009E73]" />
                  ) : (
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#D55E00]" />
                  )}
                  <div>
                    <span className="font-mono-code font-bold">{r.probe}:</span>{" "}
                    {r.result}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* 9 RAI Controls */}
        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {RAI_CONTROLS.map((c) => (
            <div
              key={c.id}
              className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <div className="text-xs font-mono-code font-bold text-[#0072B2]">
                {c.id}
              </div>
              <div className="mt-1 text-sm font-bold text-slate-900">{c.title}</div>
              <p className="mt-1 text-xs text-slate-600">{c.desc}</p>
            </div>
          ))}
        </section>
      </main>
    </div>
  );
}
