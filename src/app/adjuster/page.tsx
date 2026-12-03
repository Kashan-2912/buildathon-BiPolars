"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AppNav } from "@/components/AppNav";
import {
  ShieldAlert,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  LogOut,
  ArrowRight,
  Lock,
  Loader2,
} from "lucide-react";

interface UserInfo {
  id: string;
  name: string;
  role: "adjuster" | "admin";
  email: string;
}

interface QueueItem {
  id: string;
  claim_code: string;
  farmer_masked: string;
  plot_code: string;
  district: string;
  crop: string;
  loss_date: string | null;
  flooded_pct: number | null;
  fraud_score: number | null;
  conflicts_count: number;
  route: "fast_track" | "standard" | "field_verification" | "parked";
  status: string;
  created_at: string;
}

interface QueuePayload {
  counts: {
    fast_track: number;
    standard: number;
    field_verification: number;
    parked: number;
  };
  total: number;
  claims: QueueItem[];
}

const ROUTE_TABS: Array<{
  key: "fast_track" | "standard" | "field_verification" | "parked";
  label: string;
  badgeClass: string;
}> = [
  {
    key: "fast_track",
    label: "Fast-Track",
    badgeClass: "bg-[#009E73]/15 text-[#009E73] border-[#009E73]/30",
  },
  {
    key: "standard",
    label: "Standard Review",
    badgeClass: "bg-[#0072B2]/15 text-[#0072B2] border-[#0072B2]/30",
  },
  {
    key: "field_verification",
    label: "Field Verification",
    badgeClass: "bg-[#D55E00]/15 text-[#D55E00] border-[#D55E00]/30",
  },
  {
    key: "parked",
    label: "Parked",
    badgeClass: "bg-[#E69F00]/20 text-amber-900 border-[#E69F00]/40",
  },
];

export default function AdjusterQueuePage() {
  const [user, setUser] = useState<UserInfo | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [email, setEmail] = useState("adjuster@floodclaim.pk");
  const [password, setPassword] = useState("adjuster123");
  const [loginError, setLoginError] = useState<string | null>(null);

  const [queue, setQueue] = useState<QueuePayload | null>(null);
  const [activeTab, setActiveTab] = useState<
    "all" | "fast_track" | "standard" | "field_verification" | "parked"
  >("all");
  const [loadingQueue, setLoadingQueue] = useState(false);

  const [flags, setFlags] = useState<{
    agent_enabled: boolean;
    demo_mode: string;
    agent_mode: string;
  }>({ agent_enabled: true, demo_mode: "cached", agent_mode: "llm" });
  const [chainStatus, setChainStatus] = useState<{
    valid: boolean;
    total_entries: number;
  } | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const loadWorkspace = useCallback(async () => {
    setLoadingQueue(true);
    try {
      const [qRes, hRes] = await Promise.all([
        fetch("/api/queue"),
        fetch("/api/health"),
      ]);
      if (qRes.ok) {
        setQueue(await qRes.json());
      }
      if (hRes.ok) {
        const h = await hRes.json();
        setFlags(h.flags);
        setChainStatus(h.audit_chain);
      }
    } finally {
      setLoadingQueue(false);
    }
  }, []);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((d) => {
        if (d.authenticated) {
          setUser(d.user);
          loadWorkspace();
        }
      })
      .finally(() => setAuthLoading(false));
  }, [loadWorkspace]);

  async function doLogin(loginEmail: string, loginPass: string) {
    setLoginError(null);
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: loginEmail, password: loginPass }),
    });
    const json = await res.json();
    if (!res.ok) {
      setLoginError(json?.error?.message || "Login failed.");
      return;
    }
    setUser(json.user);
    await loadWorkspace();
  }

  async function logout() {
    await fetch("/api/auth/me", { method: "POST" });
    setUser(null);
    setQueue(null);
  }

  async function toggleStopSwitch() {
    setActionMsg(null);
    const nextEnabled = !flags.agent_enabled;
    const res = await fetch("/api/admin/agent", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled: nextEnabled }),
    });
    const json = await res.json();
    if (!res.ok) {
      setActionMsg(json?.error?.message || "Admin role required for stop switch.");
      return;
    }
    setFlags((f) => ({ ...f, agent_enabled: nextEnabled }));
    setActionMsg(
      nextEnabled ? "Agent resumed by Admin." : "GLOBAL STOP SWITCH ACTIVE: All agent tools paused."
    );
  }

  async function toggleMode(patch: { demo_mode?: string; agent_mode?: string }) {
    setActionMsg(null);
    const res = await fetch("/api/admin/mode", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    const json = await res.json();
    if (!res.ok) {
      setActionMsg(json?.error?.message || "Admin role required to change modes.");
      return;
    }
    setFlags((f) => ({
      ...f,
      demo_mode: json.demo_mode,
      agent_mode: json.agent_mode,
    }));
  }

  async function verifyChainNow() {
    const res = await fetch("/api/log/verify");
    if (res.ok) {
      const json = await res.json();
      setChainStatus(json);
      setActionMsg(
        json.valid
          ? `Audit chain verified (${json.total_entries} SHA-256 entries intact).`
          : `ALERT: Audit chain broken at row ${json.broken_at_id}!`
      );
    }
  }

  async function reseedAll() {
    setActionMsg("Reseeding 50 Punjab plots and 11 scenarios...");
    const res = await fetch("/api/dev/seed?force=true", { method: "POST" });
    if (res.ok) {
      await loadWorkspace();
      setActionMsg("Reseeded 50 plots and scenarios S-01 through S-11.");
    } else {
      const j = await res.json();
      setActionMsg(j?.error?.message || "Reseed failed (requires Admin).");
    }
  }

  if (authLoading) {
    return (
      <div className="min-h-screen bg-slate-50">
        <AppNav />
        <div className="mx-auto max-w-md p-12 text-center text-sm text-slate-500">
          Checking adjuster session...
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-slate-50">
        <AppNav />
        <main className="mx-auto max-w-md px-4 py-12">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
            <div className="flex items-center gap-2">
              <Lock className="h-5 w-5 text-[#0072B2]" />
              <h1 className="text-lg font-bold text-slate-900">
                Adjuster &amp; Admin Sign-In
              </h1>
            </div>
            <p className="text-xs text-slate-500">
              Every payout decision and override requires an authenticated named adjuster (FR-24 / TB4).
            </p>

            {loginError && (
              <div className="rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-[#D55E00]">
                {loginError}
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-slate-700">Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700">Password</label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <button
                type="button"
                onClick={() => doLogin(email, password)}
                className="w-full rounded-xl bg-[#0072B2] py-2.5 text-sm font-bold text-white hover:bg-[#005a8e]"
              >
                Sign In
              </button>
            </div>

            <div className="border-t border-slate-100 pt-4 space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                1-Click Judge Demo Accounts
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => doLogin("adjuster@floodclaim.pk", "adjuster123")}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                >
                  Amina Tariq (Adjuster)
                </button>
                <button
                  type="button"
                  onClick={() => doLogin("admin@floodclaim.pk", "admin123")}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                >
                  Usman Majeed (Admin)
                </button>
              </div>
            </div>
          </div>
        </main>
      </div>
    );
  }

  const visibleClaims =
    queue?.claims.filter((c) => activeTab === "all" || c.route === activeTab) ?? [];

  return (
    <div className="min-h-screen bg-slate-50">
      <AppNav />

      <main className="mx-auto max-w-7xl px-4 py-6 space-y-5">
        {/* Top Control Bar */}
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold text-slate-900">
                Claims Adjuster Queue
              </h1>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                {user.name} ({user.role})
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Evidence fused across farmer chat, EXIF/pHash photos, Sentinel-1 SAR, and policy rules.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Global Stop Switch */}
            <button
              type="button"
              onClick={toggleStopSwitch}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold shadow-sm transition ${
                flags.agent_enabled
                  ? "bg-[#009E73] text-white hover:bg-[#008561]"
                  : "bg-[#D55E00] text-white hover:bg-[#b84f00]"
              }`}
            >
              {flags.agent_enabled ? (
                <>
                  <PauseCircle className="h-4 w-4" />
                  Stop Switch: ARMED
                </>
              ) : (
                <>
                  <PlayCircle className="h-4 w-4" />
                  Stop Switch: PAUSED
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() =>
                toggleMode({
                  demo_mode: flags.demo_mode === "cached" ? "live" : "cached",
                })
              }
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              Radar: <span className="font-bold">{flags.demo_mode}</span>
            </button>

            <button
              type="button"
              onClick={() =>
                toggleMode({
                  agent_mode: flags.agent_mode === "llm" ? "deterministic" : "llm",
                })
              }
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              Agent: <span className="font-bold">{flags.agent_mode}</span>
            </button>

            <button
              type="button"
              onClick={verifyChainNow}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              {chainStatus?.valid ? (
                <CheckCircle2 className="h-3.5 w-3.5 text-[#009E73]" />
              ) : (
                <AlertTriangle className="h-3.5 w-3.5 text-[#D55E00]" />
              )}
              Chain ({chainStatus?.total_entries ?? 0})
            </button>

            {user.role === "admin" && (
              <button
                type="button"
                onClick={reseedAll}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Reseed
              </button>
            )}

            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </section>

        {actionMsg && (
          <div className="flex items-center gap-2 rounded-xl border border-sky-200 bg-sky-50 px-4 py-2.5 text-xs font-semibold text-sky-900">
            <ShieldAlert className="h-4 w-4 text-[#0072B2]" />
            <span>{actionMsg}</span>
          </div>
        )}

        {/* Route Tabs */}
        <section className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setActiveTab("all")}
            className={`rounded-xl border px-4 py-2 text-xs font-bold transition ${
              activeTab === "all"
                ? "border-slate-900 bg-slate-900 text-white"
                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            All Claims ({queue?.total ?? 0})
          </button>
          {ROUTE_TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setActiveTab(t.key)}
              className={`rounded-xl border px-4 py-2 text-xs font-bold transition ${
                activeTab === t.key
                  ? "border-[#0072B2] bg-[#0072B2] text-white"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              {t.label} ({queue?.counts[t.key] ?? 0})
            </button>
          ))}
        </section>

        {/* Claims Table */}
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          {loadingQueue ? (
            <div className="flex items-center justify-center gap-2 p-10 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading claims queue...
            </div>
          ) : visibleClaims.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              No claims in this route bucket.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Claim</th>
                    <th className="px-4 py-3">Farmer (Masked)</th>
                    <th className="px-4 py-3">Plot / District</th>
                    <th className="px-4 py-3">Crop</th>
                    <th className="px-4 py-3">Flooded %</th>
                    <th className="px-4 py-3">Fraud Score</th>
                    <th className="px-4 py-3">Conflicts</th>
                    <th className="px-4 py-3">Route / Status</th>
                    <th className="px-4 py-3 text-right">Dossier</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visibleClaims.map((c) => {
                    const tabMeta = ROUTE_TABS.find((t) => t.key === c.route);
                    const scoreColor =
                      (c.fraud_score ?? 0) >= 70
                        ? "bg-[#D55E00]/15 text-[#D55E00]"
                        : (c.fraud_score ?? 0) >= 30
                          ? "bg-[#E69F00]/20 text-amber-900"
                          : "bg-[#009E73]/15 text-[#009E73]";

                    return (
                      <tr key={c.id} className="hover:bg-slate-50/80">
                        <td className="px-4 py-3 font-mono-code font-bold text-slate-900">
                          {c.claim_code}
                        </td>
                        <td className="px-4 py-3 text-slate-700">{c.farmer_masked}</td>
                        <td className="px-4 py-3">
                          <span className="font-mono-code font-semibold text-slate-800">
                            {c.plot_code}
                          </span>{" "}
                          <span className="text-slate-500">· {c.district}</span>
                        </td>
                        <td className="px-4 py-3 capitalize text-slate-700">{c.crop}</td>
                        <td className="px-4 py-3 font-mono-code font-bold text-[#0072B2]">
                          {c.flooded_pct !== null ? `${c.flooded_pct.toFixed(1)}%` : "—"}
                        </td>
                        <td className="px-4 py-3">
                          <span className={`rounded-full px-2 py-0.5 font-mono-code font-bold ${scoreColor}`}>
                            {c.fraud_score !== null ? `${c.fraud_score}/100` : "—"}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          {c.conflicts_count > 0 ? (
                            <span className="rounded-full bg-[#D55E00]/15 px-2 py-0.5 font-bold text-[#D55E00]">
                              {c.conflicts_count} conflict{c.conflicts_count > 1 ? "s" : ""}
                            </span>
                          ) : (
                            <span className="text-slate-400">None</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`rounded-full border px-2 py-0.5 font-semibold ${
                                tabMeta?.badgeClass || "bg-slate-100 text-slate-700"
                              }`}
                            >
                              {c.route}
                            </span>
                            <span className="text-[11px] font-mono-code text-slate-500">
                              {c.status}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Link
                            href={`/adjuster/claims/${c.id}`}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#0072B2] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#005a8e]"
                          >
                            Open <ArrowRight className="h-3 w-3" />
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
