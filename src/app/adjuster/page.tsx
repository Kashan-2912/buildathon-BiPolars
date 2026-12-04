"use client";

import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AppNav } from "@/components/AppNav";
import { CorbelShell } from "@/components/CorbelThemeProvider";
import {
  CorbelAdjusterDashboard,
  type CorbelAdjusterClaim,
} from "@/components/ui/corbel-adjuster-dashboard";
import { FadeIn } from "@/components/ui/MotionPrimitives";
import { AlertCircle, Loader2, Lock, ShieldCheck } from "lucide-react";

interface UserInfo {
  id: string;
  name: string;
  role: "adjuster" | "admin";
  email: string;
}

interface QueuePayload {
  counts: {
    fast_track: number;
    standard: number;
    field_verification: number;
    parked: number;
  };
  total: number;
  claims: CorbelAdjusterClaim[];
}

function AdjusterWorkspaceSkeleton() {
  return (
    <CorbelShell>
      <div className="relative min-h-screen" aria-busy="true" aria-label="Loading adjuster console">
        {/* Top bar */}
        <header className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-4 pt-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="cb-skeleton h-10 w-10 rounded-xl" />
            <div className="space-y-1.5">
              <div className="cb-skeleton h-3.5 w-36 rounded-full" />
              <div className="cb-skeleton h-2.5 w-24 rounded-full" />
            </div>
          </div>
          <div className="hidden items-center gap-2 md:flex">
            <div className="cb-skeleton h-10 w-72 rounded-full" />
          </div>
          <div className="flex items-center gap-2">
            <div className="cb-skeleton h-9 w-24 rounded-full" />
            <div className="cb-skeleton h-9 w-9 rounded-full" />
          </div>
        </header>

        <div className="mx-auto flex max-w-[1440px] gap-5 px-4 pb-10 pt-6 sm:px-6">
          {/* Dock rail */}
          <div className="hidden lg:block">
            <div className="cb-pane flex flex-col items-center gap-3 rounded-full p-2.5">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="cb-skeleton h-10 w-10 rounded-full" />
              ))}
            </div>
          </div>

          <div className="min-w-0 flex-1 space-y-5">
            {/* Title + filters */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="cb-skeleton h-9 w-56 rounded-xl" />
              <div className="cb-skeleton h-9 w-40 rounded-full" />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="cb-skeleton h-10 w-72 rounded-full" />
              <div className="flex gap-2">
                <div className="cb-skeleton h-10 w-28 rounded-full" />
                <div className="cb-skeleton h-10 w-32 rounded-full" />
              </div>
            </div>

            {/* KPI tiles */}
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="cb-pane space-y-3 p-5">
                  <div className="cb-skeleton h-3 w-28 rounded-full" />
                  <div className="cb-skeleton h-8 w-24 rounded-lg" />
                  <div className="cb-skeleton h-5 w-20 rounded-full" />
                </div>
              ))}
            </div>

            {/* Gauge + chart */}
            <div className="grid gap-4 lg:grid-cols-12">
              <div className="cb-pane flex flex-col items-center gap-4 p-6 lg:col-span-5">
                <div className="cb-skeleton h-3.5 w-40 rounded-full" />
                <div className="cb-skeleton h-36 w-64 rounded-t-full" />
                <div className="cb-skeleton h-3 w-48 rounded-full" />
              </div>
              <div className="cb-pane space-y-4 p-6 lg:col-span-7">
                <div className="flex items-center justify-between">
                  <div className="cb-skeleton h-3.5 w-48 rounded-full" />
                  <div className="cb-skeleton h-8 w-36 rounded-full" />
                </div>
                <div className="flex h-44 items-end gap-3">
                  {[55, 30, 78, 42, 66, 25, 70, 48, 35, 60].map((h, i) => (
                    <div
                      key={i}
                      className="cb-skeleton flex-1 rounded-t-lg"
                      style={{ height: `${h}%` }}
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* Table rows */}
            <div className="cb-pane space-y-3 p-5">
              <div className="cb-skeleton h-3.5 w-36 rounded-full" />
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="flex items-center gap-3">
                  <div className="cb-skeleton h-9 w-9 rounded-full" />
                  <div className="flex-1 space-y-1.5">
                    <div className="cb-skeleton h-3 w-1/3 rounded-full" />
                    <div className="cb-skeleton h-2.5 w-1/4 rounded-full" />
                  </div>
                  <div className="cb-skeleton h-6 w-20 rounded-full" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </CorbelShell>
  );
}

export default function AdjusterQueuePage() {
  const [user, setUser] = useState<UserInfo | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [signingIn, setSigningIn] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);

  const [queue, setQueue] = useState<QueuePayload | null>(null);
  const [loadingQueue, setLoadingQueue] = useState(false);
  const [workspaceReady, setWorkspaceReady] = useState(false);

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
      setWorkspaceReady(true);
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
    if (!loginEmail.trim() || !loginPass) {
      setLoginError("Please enter both email and password.");
      return;
    }
    setLoginError(null);
    setSigningIn(true);
    try {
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
    } finally {
      setSigningIn(false);
    }
  }

  async function logout() {
    await fetch("/api/auth/me", { method: "POST" });
    setUser(null);
    setQueue(null);
    setWorkspaceReady(false);
    setActionMsg(null);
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
    return <AdjusterWorkspaceSkeleton />;
  }

  if (!user) {
    return (
      <CorbelShell>
        <AppNav />

        <main className="mx-auto max-w-md px-5 py-16">
          <FadeIn y={12}>
            <div className="cb-pane overflow-hidden rounded-[26px]">
              <div className="cb-ocean rounded-none border-b border-[var(--cb-line)] px-6 py-6">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-xs font-semibold">
                    <span
                      className="cb-ping relative inline-block h-2.5 w-2.5 rounded-full bg-[var(--cb-up)] text-[var(--cb-up)]"
                      aria-hidden="true"
                    />
                    <span>Staff Auth Gate</span>
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 font-mono-code text-[10px] font-semibold">
                    <ShieldCheck className="h-3 w-3" />
                    RBAC
                  </span>
                </div>
                <h1 className="mt-3.5 text-xl font-bold tracking-tight">
                  Staff &amp; Adjuster Sign In
                </h1>
                <p className="mt-1.5 text-xs leading-relaxed opacity-85">
                  Authorized insurer adjusters and administrators only. Every payout decision
                  and route override requires provisioned staff credentials.
                </p>
              </div>

              <div className="space-y-4 p-6">
                <AnimatePresence>
                  {loginError && (
                    <motion.div
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      className="flex items-start gap-2 rounded-[14px] bg-[var(--cb-down-soft)] px-3.5 py-2.5 text-xs font-semibold text-[var(--cb-down)]"
                    >
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{loginError}</span>
                    </motion.div>
                  )}
                </AnimatePresence>

                <div className="space-y-3.5">
                  <div>
                    <label
                      htmlFor="staff-email"
                      className="block text-xs font-semibold text-[var(--cb-text)]"
                    >
                      Staff email
                    </label>
                    <input
                      id="staff-email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      placeholder="name@floodclaim.pk"
                      onChange={(e) => setEmail(e.target.value)}
                      className="cb-input mt-1.5"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="staff-password"
                      className="block text-xs font-semibold text-[var(--cb-text)]"
                    >
                      Password
                    </label>
                    <input
                      id="staff-password"
                      type="password"
                      autoComplete="current-password"
                      value={password}
                      placeholder="Enter staff password"
                      onChange={(e) => setPassword(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && email.trim() && password) {
                          doLogin(email, password);
                        }
                      }}
                      className="cb-input mt-1.5"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={signingIn}
                    onClick={() => doLogin(email, password)}
                    className="cb-btn cb-btn-ink w-full cursor-pointer"
                  >
                    {signingIn ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Signing in...</span>
                      </>
                    ) : (
                      <>
                        <Lock className="h-3.5 w-3.5" />
                        <span>Sign in</span>
                      </>
                    )}
                  </button>

                  <div className="cb-well rounded-[14px] border border-[var(--cb-line)] px-3.5 py-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[var(--cb-text)]">
                        Usman Majeed (Admin)
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setEmail("admin@floodclaim.pk");
                          setPassword("admin123");
                          setLoginError(null);
                        }}
                        className="cb-btn cb-btn-sm cursor-pointer px-2.5 py-1 text-[11px]"
                      >
                        Fill
                      </button>
                    </div>
                    <div className="mt-1.5 space-y-0.5 font-mono-code text-[11.5px] text-[var(--cb-muted)]">
                      <div>
                        Email:{" "}
                        <span className="font-semibold text-[var(--cb-text)]">
                          admin@floodclaim.pk
                        </span>
                      </div>
                      <div>
                        Password:{" "}
                        <span className="font-semibold text-[var(--cb-text)]">
                          admin123
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </FadeIn>
        </main>
      </CorbelShell>
    );
  }

  if (!queue && !workspaceReady) {
    return <AdjusterWorkspaceSkeleton />;
  }

  return (
    <CorbelAdjusterDashboard
      user={user}
      queue={queue}
      loadingQueue={loadingQueue}
      flags={flags}
      chainStatus={chainStatus}
      actionMsg={actionMsg}
      onToggleStopSwitch={toggleStopSwitch}
      onToggleMode={toggleMode}
      onVerifyChain={verifyChainNow}
      onReseed={reseedAll}
      onRefresh={loadWorkspace}
      onLogout={logout}
    />
  );
}
