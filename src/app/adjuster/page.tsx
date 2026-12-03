"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AppNav } from "@/components/AppNav";
import {
  PauseCircle,
  PlayCircle,
  RefreshCw,
  LogOut,
  ArrowRight,
  Lock,
  Loader2,
  AlertCircle,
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
  dotColor: string;
}> = [
  { key: "fast_track", label: "Fast-track", dotColor: "bg-[#166534]" },
  { key: "standard", label: "Standard review", dotColor: "bg-[#0F5C7A]" },
  { key: "field_verification", label: "Field verification", dotColor: "bg-[#B42318]" },
  { key: "parked", label: "Parked", dotColor: "bg-[#9A5B13]" },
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
      setLoginError(json?.error?.message || "Login failed");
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
      setActionMsg(json?.error?.message || "Admin role required for stop switch");
      return;
    }
    setFlags((f) => ({ ...f, agent_enabled: nextEnabled }));
    setActionMsg(
      nextEnabled
        ? "Agent resumed by administrator"
        : "Global stop switch active — all agent tools paused"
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
      setActionMsg(json?.error?.message || "Admin role required to change modes");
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
          ? `Audit chain verified (${json.total_entries} SHA-256 entries intact)`
          : `Audit chain broken at entry ${json.broken_at_id}`
      );
    }
  }

  async function reseedAll() {
    setActionMsg("Reseeding 50 Punjab plots and 11 scenarios...");
    const res = await fetch("/api/dev/seed?force=true", { method: "POST" });
    if (res.ok) {
      await loadWorkspace();
      setActionMsg("Reseeded 50 plots and scenarios S-01 through S-11");
    } else {
      const j = await res.json();
      setActionMsg(j?.error?.message || "Reseed requires admin privileges");
    }
  }

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#F7F5F0] text-[#1A1D1F]">
        <AppNav />
        <div className="mx-auto max-w-md p-12 text-center text-sm text-[#717780]">
          Checking adjuster session...
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-[#F7F5F0] text-[#1A1D1F]">
        <AppNav />
        <main className="mx-auto max-w-sm px-6 py-14 enter-fade">
          <div className="rounded-2xl border border-[#1A1D1F]/10 bg-white p-6 shadow-[0_1px_2px_rgba(0,0,0,0.04)] space-y-5">
            <div className="flex items-center gap-2.5">
              <Lock className="h-4 w-4 text-[#0F5C7A]" strokeWidth={1.5} />
              <h1 className="text-lg font-medium text-[#1A1D1F]">
                Adjuster sign in
              </h1>
            </div>
            <p className="text-xs leading-relaxed text-[#525860]">
              Every payout decision and route override requires an authenticated named adjuster.
            </p>

            {loginError && (
              <div className="rounded-lg border border-[#B42318]/20 bg-[#B42318]/5 px-3 py-2 text-xs font-medium text-[#B42318]">
                {loginError}
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label className="text-xs font-medium text-[#525860]">Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-[#1A1D1F]/15 bg-[#F7F5F0] px-3 text-sm text-[#1A1D1F]"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-[#525860]">Password</label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-[#1A1D1F]/15 bg-[#F7F5F0] px-3 text-sm text-[#1A1D1F]"
                />
              </div>
              <button
                type="button"
                onClick={() => doLogin(email, password)}
                className="h-10 w-full rounded-lg bg-[#0F5C7A] text-sm font-medium text-white transition-colors duration-150 hover:bg-[#0B4A63]"
              >
                Sign in
              </button>
            </div>

            <div className="border-t border-[#1A1D1F]/10 pt-4 space-y-2">
              <div className="text-xs text-[#717780]">Demo accounts</div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => doLogin("adjuster@floodclaim.pk", "adjuster123")}
                  className="h-9 rounded-lg border border-[#1A1D1F]/12 bg-[#F7F5F0] px-3 text-xs font-medium text-[#1A1D1F] transition-colors duration-150 hover:bg-[#EAE6DD]"
                >
                  Amina Tariq (Adjuster)
                </button>
                <button
                  type="button"
                  onClick={() => doLogin("admin@floodclaim.pk", "admin123")}
                  className="h-9 rounded-lg border border-[#1A1D1F]/12 bg-[#F7F5F0] px-3 text-xs font-medium text-[#1A1D1F] transition-colors duration-150 hover:bg-[#EAE6DD]"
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
    <div className="min-h-screen bg-[#F7F5F0] text-[#1A1D1F]">
      <AppNav />

      <main className="mx-auto max-w-[1440px] px-6 py-6 space-y-5 enter-fade">
        {/* Top Controls Bar */}
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#1A1D1F]/10 bg-white px-5 py-4">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-xl font-medium tracking-[-0.01em] text-[#1A1D1F]">
                Claims adjuster queue
              </h1>
              <span className="font-mono-code text-xs text-[#717780]">
                {user.name} · {user.role}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-[#525860]">
              Evidence fused across farmer intake, photo forensics, Sentinel-1 SAR, and policy rules
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={toggleStopSwitch}
              className={`inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-xs font-medium transition-colors duration-150 ${
                flags.agent_enabled
                  ? "border-[#1A1D1F]/12 bg-[#F7F5F0] text-[#1A1D1F] hover:bg-[#EAE6DD]"
                  : "border-[#B42318] bg-[#B42318] text-white"
              }`}
            >
              {flags.agent_enabled ? (
                <>
                  <PauseCircle className="h-4 w-4 text-[#166534]" strokeWidth={1.5} />
                  <span>Stop switch: Armed</span>
                </>
              ) : (
                <>
                  <PlayCircle className="h-4 w-4" strokeWidth={1.5} />
                  <span>Stop switch: Paused</span>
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
              className="h-9 rounded-lg border border-[#1A1D1F]/12 bg-[#F7F5F0] px-3 text-xs font-medium text-[#525860] transition-colors duration-150 hover:bg-[#EAE6DD] hover:text-[#1A1D1F]"
            >
              Radar: <span className="font-mono-code text-[#1A1D1F]">{flags.demo_mode}</span>
            </button>

            <button
              type="button"
              onClick={() =>
                toggleMode({
                  agent_mode: flags.agent_mode === "llm" ? "deterministic" : "llm",
                })
              }
              className="h-9 rounded-lg border border-[#1A1D1F]/12 bg-[#F7F5F0] px-3 text-xs font-medium text-[#525860] transition-colors duration-150 hover:bg-[#EAE6DD] hover:text-[#1A1D1F]"
            >
              Agent: <span className="font-mono-code text-[#1A1D1F]">{flags.agent_mode}</span>
            </button>

            <button
              type="button"
              onClick={verifyChainNow}
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#1A1D1F]/12 bg-[#F7F5F0] px-3 text-xs font-medium text-[#1A1D1F] transition-colors duration-150 hover:bg-[#EAE6DD]"
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  chainStatus?.valid ? "bg-[#166534]" : "bg-[#B42318]"
                }`}
              />
              <span className="font-mono-code tabular">
                Chain ({chainStatus?.total_entries ?? 0})
              </span>
            </button>

            {user.role === "admin" && (
              <button
                type="button"
                onClick={reseedAll}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#1A1D1F]/12 bg-[#F7F5F0] px-3 text-xs font-medium text-[#1A1D1F] transition-colors duration-150 hover:bg-[#EAE6DD]"
              >
                <RefreshCw className="h-3.5 w-3.5 text-[#525860]" strokeWidth={1.5} />
                <span>Reseed</span>
              </button>
            )}

            <button
              type="button"
              onClick={logout}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#1A1D1F]/12 px-3 text-xs font-medium text-[#525860] transition-colors duration-150 hover:bg-[#F0EDE6] hover:text-[#1A1D1F]"
            >
              <LogOut className="h-3.5 w-3.5" strokeWidth={1.5} />
              <span>Sign out</span>
            </button>
          </div>
        </section>

        {actionMsg && (
          <div className="flex items-center gap-2 rounded-xl border border-[#1A1D1F]/10 bg-white px-4 py-3 text-xs font-medium text-[#1A1D1F]">
            <AlertCircle className="h-4 w-4 text-[#0F5C7A]" strokeWidth={1.5} />
            <span>{actionMsg}</span>
          </div>
        )}

        {/* Route Filter Tabs */}
        <section className="flex flex-wrap items-center gap-1.5 border-b border-[#1A1D1F]/10 pb-3">
          <button
            type="button"
            onClick={() => setActiveTab("all")}
            className={`h-9 rounded-lg px-3.5 text-xs font-medium transition-colors duration-150 ${
              activeTab === "all"
                ? "bg-[#1A1D1F] text-white"
                : "bg-white border border-[#1A1D1F]/10 text-[#525860] hover:text-[#1A1D1F]"
            }`}
          >
            All claims{" "}
            <span className="font-mono-code tabular opacity-75">
              ({queue?.total ?? 0})
            </span>
          </button>
          {ROUTE_TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setActiveTab(t.key)}
              className={`inline-flex h-9 items-center gap-2 rounded-lg px-3.5 text-xs font-medium transition-colors duration-150 ${
                activeTab === t.key
                  ? "bg-[#0F5C7A] text-white"
                  : "bg-white border border-[#1A1D1F]/10 text-[#525860] hover:text-[#1A1D1F]"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  activeTab === t.key ? "bg-white" : t.dotColor
                }`}
              />
              <span>{t.label}</span>
              <span className="font-mono-code tabular opacity-75">
                ({queue?.counts[t.key] ?? 0})
              </span>
            </button>
          ))}
        </section>

        {/* Queue Table */}
        <section className="overflow-hidden rounded-xl border border-[#1A1D1F]/10 bg-white">
          {loadingQueue ? (
            <div className="flex items-center justify-center gap-2 p-12 text-sm text-[#717780]">
              <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} />
              <span>Loading claims queue...</span>
            </div>
          ) : visibleClaims.length === 0 ? (
            <div className="p-12 text-center text-sm text-[#717780]">
              No claims in this route bucket
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#1A1D1F]/10 bg-[#F7F5F0] text-xs font-medium text-[#717780]">
                  <tr>
                    <th className="px-4 py-3 font-medium">Claim</th>
                    <th className="px-4 py-3 font-medium">Farmer</th>
                    <th className="px-4 py-3 font-medium">Plot and district</th>
                    <th className="px-4 py-3 font-medium">Crop</th>
                    <th className="px-4 py-3 text-right font-medium">Flooded</th>
                    <th className="px-4 py-3 text-right font-medium">Fraud score</th>
                    <th className="px-4 py-3 font-medium">Conflicts</th>
                    <th className="px-4 py-3 font-medium">Route and state</th>
                    <th className="px-4 py-3 text-right font-medium">Dossier</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1A1D1F]/8">
                  {visibleClaims.map((c) => {
                    const tabMeta = ROUTE_TABS.find((t) => t.key === c.route);
                    const scoreClass =
                      (c.fraud_score ?? 0) >= 70
                        ? "text-[#B42318]"
                        : (c.fraud_score ?? 0) >= 30
                          ? "text-[#9A5B13]"
                          : "text-[#166534]";

                    return (
                      <tr
                        key={c.id}
                        className="h-12 transition-colors duration-100 hover:bg-[#F7F5F0]/70"
                      >
                        <td className="px-4 py-3 font-mono-code tabular font-medium text-[#1A1D1F]">
                          {c.claim_code}
                        </td>
                        <td className="px-4 py-3 text-[#525860]">{c.farmer_masked}</td>
                        <td className="px-4 py-3">
                          <span className="font-mono-code font-medium text-[#1A1D1F]">
                            {c.plot_code}
                          </span>{" "}
                          <span className="text-[#717780]">· {c.district}</span>
                        </td>
                        <td className="px-4 py-3 capitalize text-[#525860]">{c.crop}</td>
                        <td className="px-4 py-3 text-right font-mono-code tabular font-medium text-[#0F5C7A]">
                          {c.flooded_pct !== null ? `${c.flooded_pct.toFixed(1)}%` : "—"}
                        </td>
                        <td
                          className={`px-4 py-3 text-right font-mono-code tabular font-medium ${scoreClass}`}
                        >
                          {c.fraud_score !== null ? `${c.fraud_score} / 100` : "—"}
                        </td>
                        <td className="px-4 py-3">
                          {c.conflicts_count > 0 ? (
                            <span className="font-mono-code tabular font-medium text-[#B42318]">
                              {c.conflicts_count} conflict{c.conflicts_count > 1 ? "s" : ""}
                            </span>
                          ) : (
                            <span className="text-[#717780]">None</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                tabMeta?.dotColor || "bg-[#717780]"
                              }`}
                            />
                            <span className="font-medium text-[#1A1D1F]">{c.route}</span>
                            <span className="font-mono-code text-[11px] text-[#717780]">
                              {c.status}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Link
                            href={`/adjuster/claims/${c.id}`}
                            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#1A1D1F]/12 bg-[#F7F5F0] px-3 text-xs font-medium text-[#1A1D1F] transition-colors duration-150 hover:border-[#0F5C7A] hover:bg-[#0F5C7A] hover:text-white"
                          >
                            <span>Open</span>
                            <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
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
