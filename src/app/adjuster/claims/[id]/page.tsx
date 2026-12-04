"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
} from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useParams } from "next/navigation";
import { motion } from "motion/react";
import { AppNav } from "@/components/AppNav";
import { CorbelShell } from "@/components/CorbelThemeProvider";
import { RadarSlider } from "@/components/RadarSlider";
import { FadeIn, ScoreGauge, cn } from "@/components/ui/MotionPrimitives";
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  FileCheck2,
  FileText,
  Fingerprint,
  Hash,
  HelpCircle,
  Loader2,
  Lock,
  MapPin,
  Radar,
  Scale,
  Send,
  ShieldAlert,
  Sparkles,
  UserCheck,
  XCircle,
} from "lucide-react";

const PlotMap = dynamic(
  () => import("@/components/PlotMap").then((m) => m.PlotMap),
  {
    ssr: false,
    loading: () => (
      <div className="cb-pane overflow-hidden">
        <div className="flex items-center justify-between border-b border-[var(--cb-line)] px-4 py-3">
          <div className="h-4 w-44 rounded-full bg-[var(--cb-well)] animate-pulse" />
          <div className="h-4 w-24 rounded-full bg-[var(--cb-well)] animate-pulse" />
        </div>
        <div className="h-60 w-full animate-pulse bg-[var(--cb-well)]" />
      </div>
    ),
  }
);

interface DossierApiPayload {
  claim: {
    id: string;
    claim_code: string;
    status: string;
    route: string | null;
    fraud_score: number | null;
    crop_declared: string | null;
    loss_date: string | null;
    description_raw: string | null;
    name_masked: string | null;
    tenure_type: string | null;
    plot_code: string | null;
    district: string | null;
    area_ha: number | null;
    geom_geojson: { type: "Polygon"; coordinates: [number, number][][] } | null;
  };
  dossier: {
    dossier_id: string;
    version: number;
    route: string;
    route_reason: string;
    flood_mask?: {
      flooded_pct: number;
      flooded_ha: number;
      valid_pixel_share: number;
      gap_days: number | null;
      confidence: string;
      source: string;
      pre: { dates: string[]; orbit: number | null; pass: string | null };
      post: { dates: string[]; orbit: number | null; pass: string | null };
      thumbs: { pre: string; post: string; mask: string };
      limitations: string[];
    };
    cultivation_check?: {
      status: string;
      vh_series: Array<{ date: string; db: number }>;
      amplitude_db: number;
      trend_db: number;
    };
    photos?: {
      photos: Array<{
        evidence_id: string;
        gps: { lat: number; lng: number; source: string } | null;
        taken_at: string | null;
        distance_m: number | null;
        distance_band: string;
        duplicate_of: string | null;
        dup_scope: string;
        has_exif_metadata: boolean;
        vlm: {
          water_visible: boolean;
          description: string;
          quality_flags: string[];
          text_in_image: string | null;
          model_generated: true;
        } | null;
      }>;
    };
    policy_rules?: {
      eligible: boolean;
      reasons: string[];
      flags: string[];
      sum_insured: number;
      deductible_pct: number;
      payout_range: { low: number; high: number; currency: string; basis: string };
    };
    fraud_score?: {
      score: number;
      reasons: Array<{
        rule_id: string;
        points: number;
        evidence_ref: string;
        text: string;
      }>;
    };
    conflicts: Array<{
      conflict_id: string;
      severity: string;
      title: string;
      detail: string;
      evidence_refs: string[];
    }>;
    narrative: Array<{
      sentence: string;
      evidence_refs: string[];
      model_generated: boolean;
    }>;
  } | null;
  evidence: Array<{
    id: string;
    type: string;
    url: string;
    sha256: string;
    phash: string | null;
  }>;
  decisions: Array<{
    id: string;
    decision: string;
    reason: string;
    adjuster_name: string;
    created_at: string;
  }>;
}

interface ActionLogItem {
  id: number;
  ts: string;
  actor_type: string;
  actor_id: string;
  action: string;
  input: unknown;
  output: unknown;
  prev_hash: string;
  hash: string;
}

function initialsOf(name: string | null | undefined): string {
  const clean = (name || "Farmer").trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "FM";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0].charAt(0)}${parts[1].charAt(0)}`.toUpperCase();
}

function hueOf(seed: string): number {
  let h = 0;
  for (let i = 0; i < seed.length; i++) {
    h = (h * 31 + seed.charCodeAt(i)) % 360;
  }
  return h;
}

function getRouteBadgeStyle(route: string | null): {
  label: string;
  bg: string;
  color: string;
  dot: string;
} {
  switch (route) {
    case "fast_track":
      return {
        label: "Fast-track",
        bg: "var(--cb-up-soft)",
        color: "var(--cb-up)",
        dot: "var(--cb-up)",
      };
    case "standard":
      return {
        label: "Standard review",
        bg: "var(--cb-primary-soft)",
        color: "var(--cb-primary-ink)",
        dot: "var(--cb-primary)",
      };
    case "field_verification":
      return {
        label: "Field verification",
        bg: "var(--cb-warn-soft)",
        color: "var(--cb-warn)",
        dot: "var(--cb-warn)",
      };
    case "parked":
      return {
        label: "Parked",
        bg: "var(--cb-down-soft)",
        color: "var(--cb-down)",
        dot: "var(--cb-down)",
      };
    default:
      return {
        label: route || "Unrouted",
        bg: "var(--cb-well)",
        color: "var(--cb-muted)",
        dot: "var(--cb-faint)",
      };
  }
}

function getStatusBadgeStyle(status: string): {
  bg: string;
  color: string;
} {
  switch (status) {
    case "CLOSED":
    case "DECIDED":
      return { bg: "var(--cb-up-soft)", color: "var(--cb-up)" };
    case "AWAITING_HUMAN":
      return { bg: "var(--cb-primary-soft)", color: "var(--cb-primary-ink)" };
    case "PARKED":
    case "NEEDS_INFO":
      return { bg: "var(--cb-warn-soft)", color: "var(--cb-warn)" };
    default:
      return { bg: "var(--cb-well)", color: "var(--cb-muted)" };
  }
}

function CultivationChart({
  series,
}: {
  series: Array<{ date: string; db: number }>;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (!series || series.length < 2) {
    return (
      <div className="flex h-36 items-center justify-center rounded-[14px] border border-dashed border-[var(--cb-line-2)] bg-[var(--cb-well)] text-xs text-[var(--cb-muted)]">
        No VH time series available
      </div>
    );
  }

  const dbs = series.map((s) => s.db);
  const min = Math.floor(Math.min(...dbs) - 1);
  const max = Math.ceil(Math.max(...dbs) + 1);
  const span = Math.max(max - min, 1);
  const W = 540;
  const H = 164;
  const padLeft = 44;
  const padRight = 14;
  const padTop = 16;
  const padBottom = 28;
  const plotH = H - padTop - padBottom;

  const coords = series.map((s, idx) => {
    const x =
      padLeft + (idx / (series.length - 1)) * (W - padLeft - padRight);
    const y = padTop + plotH - ((s.db - min) / span) * plotH;
    return { x, y, db: s.db, date: s.date };
  });

  const linePath = coords.reduce((acc, pt, i, arr) => {
    if (i === 0) return `M ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`;
    const prev = arr[i - 1];
    const midX = ((prev.x + pt.x) / 2).toFixed(1);
    const midY = ((prev.y + pt.y) / 2).toFixed(1);
    if (i === 1) {
      return `${acc} Q ${prev.x.toFixed(1)} ${prev.y.toFixed(1)} ${midX} ${midY}`;
    }
    return `${acc} T ${midX} ${midY}${
      i === arr.length - 1 ? ` L ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}` : ""
    }`;
  }, "");

  const last = coords[coords.length - 1];
  const first = coords[0];
  const baselineY = (padTop + plotH).toFixed(1);
  const areaPath = `${linePath} L ${last.x.toFixed(1)} ${baselineY} L ${first.x.toFixed(1)} ${baselineY} Z`;

  const midDb = ((min + max) / 2).toFixed(1);
  const midIdx = Math.floor((coords.length - 1) / 2);
  const activePoint = hoveredIdx !== null ? coords[hoveredIdx] : null;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-[11px]">
        <span className="text-[var(--cb-muted)]">
          Sentinel-1 VH backscatter (dB) over 90-day pre-loss window
        </span>
        {activePoint ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--cb-primary-soft)] px-2.5 py-0.5 font-mono-code tabular font-semibold text-[var(--cb-primary-ink)]">
            <span>{activePoint.date}</span>
            <span>·</span>
            <span>{activePoint.db.toFixed(2)} dB</span>
          </span>
        ) : (
          <span className="font-mono-code text-[var(--cb-faint)]">
            Hover points to inspect dB
          </span>
        )}
      </div>

      <svg viewBox={`0 0 ${W} ${H}`} className="h-44 w-full select-none">
        <defs>
          <linearGradient id="vhCorbelArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--cb-c1)" stopOpacity="0.3" />
            <stop offset="100%" stopColor="var(--cb-c1)" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {[padTop, padTop + plotH / 2, padTop + plotH].map((yPos, idx) => (
          <line
            key={idx}
            x1={padLeft}
            y1={yPos}
            x2={W - padRight}
            y2={yPos}
            stroke="var(--cb-line)"
            strokeDasharray={idx === 2 ? undefined : "3 3"}
            strokeWidth="1"
          />
        ))}

        <text
          x={padLeft - 6}
          y={padTop + 3}
          textAnchor="end"
          fill="var(--cb-faint)"
          fontSize="10"
          fontFamily="monospace"
        >
          {max}dB
        </text>
        <text
          x={padLeft - 6}
          y={padTop + plotH / 2 + 3}
          textAnchor="end"
          fill="var(--cb-faint)"
          fontSize="10"
          fontFamily="monospace"
        >
          {midDb}
        </text>
        <text
          x={padLeft - 6}
          y={padTop + plotH + 3}
          textAnchor="end"
          fill="var(--cb-faint)"
          fontSize="10"
          fontFamily="monospace"
        >
          {min}dB
        </text>

        <path d={areaPath} fill="url(#vhCorbelArea)" />

        <path
          d={linePath}
          fill="none"
          stroke="var(--cb-c1)"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {activePoint && (
          <line
            x1={activePoint.x}
            y1={padTop}
            x2={activePoint.x}
            y2={padTop + plotH}
            stroke="var(--cb-primary)"
            strokeOpacity="0.4"
            strokeDasharray="3 3"
            strokeWidth="1"
          />
        )}

        {[0, midIdx, coords.length - 1].map((idx) => {
          const pt = coords[idx];
          if (!pt) return null;
          const anchor =
            idx === 0 ? "start" : idx === coords.length - 1 ? "end" : "middle";
          return (
            <text
              key={idx}
              x={pt.x}
              y={H - 8}
              textAnchor={anchor}
              fill="var(--cb-faint)"
              fontSize="10"
              fontFamily="monospace"
            >
              {pt.date.slice(5)}
            </text>
          );
        })}

        {coords.map((c, i) => {
          const isActive = hoveredIdx === i;
          return (
            <g
              key={i}
              onMouseEnter={() => setHoveredIdx(i)}
              onMouseLeave={() => setHoveredIdx(null)}
              className="cursor-pointer"
            >
              <circle cx={c.x} cy={c.y} r="10" fill="transparent" />
              {isActive && (
                <circle
                  cx={c.x}
                  cy={c.y}
                  r="6"
                  fill="var(--cb-c1)"
                  fillOpacity="0.22"
                />
              )}
              <circle
                cx={c.x}
                cy={c.y}
                r={isActive ? "4" : "2.75"}
                fill={isActive ? "var(--cb-c1)" : "var(--cb-float)"}
                stroke="var(--cb-c1)"
                strokeWidth="2"
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export default function ClaimDossierPage() {
  const params = useParams<{ id: string }>();
  const claimId = params.id;

  const [tab, setTab] = useState<"dossier" | "log">("dossier");
  const [data, setData] = useState<DossierApiPayload | null>(null);
  const [logEntries, setLogEntries] = useState<ActionLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [reason, setReason] = useState("");
  const [overrideRoute, setOverrideRoute] = useState("standard");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);

  const [highlightedRef, setHighlightedRef] = useState<string | null>(null);
  const [copiedHash, setCopiedHash] = useState<string | null>(null);
  const [expandedLogIds, setExpandedLogIds] = useState<Record<number, boolean>>({});
  const [expandAllLogs, setExpandAllLogs] = useState(false);

  const loadDossier = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [dosRes, logRes] = await Promise.all([
        fetch(`/api/claims/${claimId}/dossier`),
        fetch(`/api/claims/${claimId}/log`),
      ]);
      if (dosRes.status === 403) {
        setError("Adjuster authentication required. Sign in at Adjuster queue first.");
        return;
      }
      if (!dosRes.ok) {
        const j = await dosRes.json();
        setError(j?.error?.message || "Failed to load dossier");
        return;
      }
      const dosJson = (await dosRes.json()) as DossierApiPayload;
      setData(dosJson);
      if (dosJson.claim.route) setOverrideRoute(dosJson.claim.route);

      if (logRes.ok) {
        const logJson = await logRes.json();
        setLogEntries(logJson.entries ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [claimId]);

  useEffect(() => {
    loadDossier();
  }, [loadDossier]);

  const photoPins = useMemo(() => {
    return (data?.dossier?.photos?.photos ?? [])
      .filter((p) => p.gps !== null)
      .map((p) => ({
        evidence_id: p.evidence_id,
        lat: p.gps!.lat,
        lng: p.gps!.lng,
        distance_m: p.distance_m,
        distance_band: p.distance_band,
      }));
  }, [data]);

  function focusEvidenceRef(ref: string) {
    setHighlightedRef(ref);
    const normalized = ref.toLowerCase();
    let targetId = `evidence-${ref}`;
    if (normalized.startsWith("sar") || normalized.includes("flood")) {
      targetId = "evidence-radar";
    } else if (normalized.includes("vh") || normalized.includes("cult")) {
      targetId = "evidence-cultivation";
    } else if (normalized.includes("plot") || normalized.includes("gps")) {
      targetId = "evidence-map";
    }
    const el =
      document.getElementById(targetId) ??
      document.getElementById("evidence-radar");
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    window.setTimeout(() => {
      setHighlightedRef((curr) => (curr === ref ? null : curr));
    }, 2200);
  }

  function handleCopyHash(hash: string) {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(hash).catch(() => {});
    }
    setCopiedHash(hash);
    window.setTimeout(() => {
      setCopiedHash((curr) => (curr === hash ? null : curr));
    }, 1500);
  }

  function toggleLogEntry(id: number) {
    setExpandedLogIds((prev) => ({
      ...prev,
      [id]: !(prev[id] ?? expandAllLogs),
    }));
  }

  function toggleAllLogs() {
    const next = !expandAllLogs;
    setExpandAllLogs(next);
    const map: Record<number, boolean> = {};
    for (const entry of logEntries) {
      map[entry.id] = next;
    }
    setExpandedLogIds(map);
  }

  async function submitDecision(decision: "approve" | "reject") {
    if (reason.trim().length < 10) {
      setFeedback({
        tone: "error",
        text: "Written reason must be at least 10 characters.",
      });
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/claims/${claimId}/decision`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": `${claimId}-${decision}-${Date.now()}`,
        },
        body: JSON.stringify({ decision, reason }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({
          tone: "error",
          text: json?.error?.message || "Decision failed",
        });
        return;
      }
      setFeedback({
        tone: "success",
        text: `Decision "${decision}" recorded and farmer notified in Urdu (${json.notification?.template_id})`,
      });
      setReason("");
      await loadDossier();
    } finally {
      setSubmitting(false);
    }
  }

  async function submitOverride(targetRoute?: string) {
    const routeToSend = targetRoute ?? overrideRoute;
    if (reason.trim().length < 10) {
      setFeedback({
        tone: "error",
        text: "Override / info-request reason must be at least 10 characters.",
      });
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/claims/${claimId}/override`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ new_route: routeToSend, reason }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({
          tone: "error",
          text: json?.error?.message || "Override failed",
        });
        return;
      }
      setFeedback({
        tone: "success",
        text:
          routeToSend === "parked"
            ? "Claim parked for additional farmer information and logged."
            : `Route overridden to ${json.new_route} and logged.`,
      });
      setReason("");
      await loadDossier();
    } finally {
      setSubmitting(false);
    }
  }

  async function submitDispatch() {
    if (reason.trim().length < 10) {
      setFeedback({
        tone: "error",
        text: "Surveyor dispatch note must be at least 10 characters.",
      });
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/claims/${claimId}/dispatch`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({
          tone: "error",
          text: json?.error?.message || "Dispatch failed",
        });
        return;
      }
      setFeedback({
        tone: "success",
        text: "Human surveyor dispatched and farmer notified via T-OUT-FIELD.",
      });
      setReason("");
      await loadDossier();
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <CorbelShell>
        <AppNav />
        <div className="mx-auto max-w-[1440px] px-4 sm:px-6 py-8 space-y-5">
          <div className="cb-pane h-20 animate-pulse" />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="cb-pane h-28 animate-pulse" />
            <div className="cb-pane h-28 animate-pulse" />
            <div className="cb-pane h-28 animate-pulse" />
            <div className="cb-pane h-28 animate-pulse" />
          </div>
          <div className="grid gap-5 lg:grid-cols-12">
            <div className="lg:col-span-7 space-y-5">
              <div className="cb-pane h-80 animate-pulse" />
              <div className="cb-pane h-64 animate-pulse" />
            </div>
            <div className="lg:col-span-5 space-y-5">
              <div className="cb-pane h-48 animate-pulse" />
              <div className="cb-pane h-48 animate-pulse" />
              <div className="cb-pane h-60 animate-pulse" />
            </div>
          </div>
          <div className="flex items-center justify-center gap-2 text-xs text-[var(--cb-muted)]">
            <Loader2
              className="h-4 w-4 animate-spin text-[var(--cb-primary)]"
              strokeWidth={1.85}
            />
            <span>Loading claim investigation dossier...</span>
          </div>
        </div>
      </CorbelShell>
    );
  }

  if (error || !data) {
    return (
      <CorbelShell>
        <AppNav />
        <div className="mx-auto max-w-xl p-8">
          <div className="cb-pane p-6 space-y-4">
            <div
              className="flex items-center gap-2.5 text-sm font-semibold"
              style={{ color: "var(--cb-down)" }}
            >
              <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={1.85} />
              <span>{error || "Claim not found"}</span>
            </div>
            <Link href="/adjuster?view=queue" className="cb-btn cb-btn-ink cb-btn-sm">
              <ArrowLeft className="h-4 w-4" strokeWidth={1.85} />
              <span>Back to adjuster queue</span>
            </Link>
          </div>
        </div>
      </CorbelShell>
    );
  }

  const { claim, dossier, evidence, decisions } = data;
  const flood = dossier?.flood_mask;
  const cult = dossier?.cultivation_check;
  const policy = dossier?.policy_rules;
  const fraud = dossier?.fraud_score;

  const noImagery = Boolean(
    flood &&
      flood.valid_pixel_share === 0 &&
      flood.pre.dates.length === 0 &&
      flood.post.dates.length === 0
  );

  const routeBadge = getRouteBadgeStyle(claim.route);
  const statusStyle = getStatusBadgeStyle(claim.status);
  const isCompleted =
    claim.status === "CLOSED" ||
    claim.status === "DECIDED" ||
    decisions.some((d) => d.decision === "approve" || d.decision === "reject");

  const farmerDisplay = claim.name_masked || "Farmer";
  const farmerHue = hueOf(claim.claim_code || farmerDisplay);
  const fraudScoreVal = fraud?.score ?? 0;
  const fraudTierLabel =
    fraudScoreVal <= 25
      ? "Low risk"
      : fraudScoreVal <= 60
        ? "Moderate risk"
        : "High risk";

  return (
    <CorbelShell>
      <AppNav />

      {/* Sticky Corbel Glass Header */}
      <div className="sticky top-14 z-30 px-4 sm:px-6 pt-3">
        <div className="cb-pane mx-auto max-w-[1440px] rounded-[22px] bg-[var(--cb-glass-3)] p-4 backdrop-blur-xl">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 min-w-0">
              <Link href="/adjuster?view=queue" className="cb-btn cb-btn-sm">
                <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.85} />
                <span>Back to Queue</span>
              </Link>

              <div className="flex items-center gap-3 min-w-0">
                <span
                  aria-hidden="true"
                  className="cb-av h-9 w-9 text-xs"
                  style={{ "--h": farmerHue } as CSSProperties}
                >
                  {initialsOf(farmerDisplay)}
                </span>

                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="font-mono-code tabular text-base font-bold tracking-tight text-[var(--cb-text)]">
                      {claim.claim_code}
                    </h1>
                    <span
                      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                      style={{
                        background: routeBadge.bg,
                        color: routeBadge.color,
                      }}
                    >
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ background: routeBadge.dot }}
                      />
                      {routeBadge.label}
                    </span>
                    <span
                      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-mono-code text-[11px] font-semibold"
                      style={{
                        background: statusStyle.bg,
                        color: statusStyle.color,
                      }}
                    >
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ background: statusStyle.color }}
                      />
                      {claim.status}
                    </span>
                  </div>

                  <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-[var(--cb-muted)]">
                    <span className="inline-flex items-center gap-1 font-semibold text-[var(--cb-text)]">
                      <UserCheck
                        className="h-3.5 w-3.5 text-[var(--cb-primary-ink)]"
                        strokeWidth={1.85}
                      />
                      {farmerDisplay}
                    </span>
                    <span className="opacity-40">·</span>
                    <span className="capitalize">
                      Tenure:{" "}
                      <span className="font-semibold text-[var(--cb-text)]">
                        {claim.tenure_type || "owner"}
                      </span>
                    </span>
                    <span className="opacity-40">·</span>
                    <span>
                      Plot{" "}
                      <span className="font-mono-code font-semibold text-[var(--cb-text)]">
                        {claim.plot_code || "N/A"}
                      </span>
                    </span>
                    <span className="opacity-40">·</span>
                    <span className="capitalize">
                      Crop:{" "}
                      <span className="font-semibold text-[var(--cb-text)]">
                        {claim.crop_declared || "N/A"}
                      </span>
                    </span>
                    <span className="opacity-40">·</span>
                    <span>
                      Loss{" "}
                      <span className="font-mono-code tabular font-semibold text-[var(--cb-text)]">
                        {claim.loss_date || "Missing"}
                      </span>
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {/* Corbel Pill Tab Switcher */}
              <div
                role="tablist"
                aria-label="Dossier view switcher"
                className="cb-well inline-flex items-center gap-0.5 rounded-full p-1 shadow-[inset_0_0_0_1px_var(--cb-line)]"
              >
                {(
                  [
                    {
                      id: "dossier",
                      label: "Dossier",
                      icon: <FileText className="h-3.5 w-3.5" strokeWidth={1.85} />,
                    },
                    {
                      id: "log",
                      label: "Action Log",
                      badge: logEntries.length,
                      icon: <Lock className="h-3.5 w-3.5" strokeWidth={1.85} />,
                    },
                  ] as const
                ).map((item) => {
                  const active = tab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setTab(item.id)}
                      className={cn(
                        "relative inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition-colors cursor-pointer",
                        active
                          ? "text-[var(--cb-on-pill)]"
                          : "text-[var(--cb-muted)] hover:text-[var(--cb-text)]"
                      )}
                    >
                      {active && (
                        <motion.span
                          layoutId="dossier-section-tabs"
                          transition={{ type: "spring", stiffness: 420, damping: 34 }}
                          className="absolute inset-0 z-0 rounded-full bg-[var(--cb-pill)] shadow-xs"
                        />
                      )}
                      <span className="relative z-10 inline-flex items-center gap-1.5">
                        {item.icon}
                        <span>{item.label}</span>
                        {"badge" in item && (
                          <span
                            className={cn(
                              "inline-flex items-center justify-center rounded-full px-1.5 py-0.5 font-mono-code tabular text-[10px] leading-none font-bold",
                              active
                                ? "bg-white/20 text-[var(--cb-on-pill)]"
                                : "bg-[var(--cb-glass-2)] text-[var(--cb-text)]"
                            )}
                          >
                            {item.badge}
                          </span>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>

              {dossier && (
                <a
                  href={`/api/claims/${claim.id}/dossier.pdf`}
                  className="cb-btn cb-btn-ink cb-btn-sm"
                >
                  <Download className="h-3.5 w-3.5" strokeWidth={1.85} />
                  <span>Download PDF</span>
                </a>
              )}
            </div>
          </div>
        </div>
      </div>

      <main className="mx-auto max-w-[1440px] px-4 sm:px-6 py-5 space-y-5">
        {feedback && (
          <FadeIn y={6}>
            <div
              className="cb-pane flex items-center justify-between gap-3 px-4 py-3 text-xs font-semibold"
              style={{
                background:
                  feedback.tone === "success"
                    ? "var(--cb-up-soft)"
                    : "var(--cb-down-soft)",
                color:
                  feedback.tone === "success"
                    ? "var(--cb-up)"
                    : "var(--cb-down)",
              }}
            >
              <div className="flex items-center gap-2">
                {feedback.tone === "success" ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={1.85} />
                ) : (
                  <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={1.85} />
                )}
                <span>{feedback.text}</span>
              </div>
              <button
                type="button"
                onClick={() => setFeedback(null)}
                className="text-[11px] underline-offset-2 hover:underline cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          </FadeIn>
        )}

        {tab === "log" ? (
          <FadeIn>
            <div className="cb-pane p-5 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--cb-line)] pb-4">
                <div className="flex items-center gap-3">
                  <span
                    className="grid h-9 w-9 place-items-center rounded-[12px]"
                    style={{
                      background: "var(--cb-up-soft)",
                      color: "var(--cb-up)",
                    }}
                  >
                    <Lock className="h-4 w-4" strokeWidth={1.85} />
                  </span>
                  <div>
                    <h2 className="text-sm font-semibold text-[var(--cb-text)]">
                      Cryptographic Action Log (INV-6)
                    </h2>
                    <p className="text-xs text-[var(--cb-muted)]">
                      Append-only SHA-256 hash-chained audit trail · Update &amp; delete blocked by SQL triggers
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  <span
                    className="inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold"
                    style={{
                      background: "var(--cb-up-soft)",
                      color: "var(--cb-up)",
                    }}
                  >
                    <span
                      className="cb-ping relative inline-block h-2 w-2 rounded-full"
                      style={{ background: "var(--cb-up)" }}
                    />
                    {logEntries.length} chained entries
                  </span>
                  {logEntries.length > 0 && (
                    <button
                      type="button"
                      onClick={toggleAllLogs}
                      className="cb-btn cb-btn-sm"
                    >
                      {expandAllLogs ? "Collapse payloads" : "Expand payloads"}
                    </button>
                  )}
                </div>
              </div>

              {logEntries.length === 0 ? (
                <div className="rounded-[16px] border border-dashed border-[var(--cb-line-2)] bg-[var(--cb-well)] p-8 text-center text-xs text-[var(--cb-muted)]">
                  No audit log entries recorded for this claim yet.
                </div>
              ) : (
                <div className="relative ml-3 border-l-2 border-[var(--cb-line-2)] pl-6 space-y-4">
                  {logEntries.map((entry) => {
                    const isExpanded = expandedLogIds[entry.id] ?? expandAllLogs;
                    const actorStyle =
                      entry.actor_type === "human"
                        ? {
                            bg: "var(--cb-primary-soft)",
                            color: "var(--cb-primary-ink)",
                            dot: "var(--cb-primary)",
                          }
                        : entry.actor_type === "agent"
                          ? {
                              bg: "var(--cb-up-soft)",
                              color: "var(--cb-up)",
                              dot: "var(--cb-up)",
                            }
                          : {
                              bg: "var(--cb-well)",
                              color: "var(--cb-muted)",
                              dot: "var(--cb-faint)",
                            };

                    return (
                      <div
                        key={entry.id}
                        className="cb-pane relative rounded-[18px] p-4 transition-colors"
                      >
                        <span
                          className="absolute -left-[31px] top-5 h-3 w-3 rounded-full ring-4 ring-[var(--cb-bg)]"
                          style={{ background: actorStyle.dot }}
                        />

                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono-code tabular text-xs font-bold text-[var(--cb-faint)]">
                              #{entry.id}
                            </span>
                            <span
                              className="inline-flex items-center rounded-full px-2.5 py-0.5 font-mono-code text-[11px] font-semibold"
                              style={{
                                background: actorStyle.bg,
                                color: actorStyle.color,
                              }}
                            >
                              {entry.actor_type}:{entry.actor_id}
                            </span>
                            <span className="text-xs sm:text-sm font-semibold text-[var(--cb-text)]">
                              {entry.action}
                            </span>
                          </div>

                          <div className="flex items-center gap-2">
                            <span className="font-mono-code tabular text-[11px] text-[var(--cb-faint)]">
                              {entry.ts}
                            </span>
                            <button
                              type="button"
                              onClick={() => toggleLogEntry(entry.id)}
                              className="cb-btn cb-btn-sm"
                            >
                              {isExpanded ? (
                                <>
                                  <ChevronDown className="h-3.5 w-3.5" />
                                  <span>Hide I/O</span>
                                </>
                              ) : (
                                <>
                                  <ChevronRight className="h-3.5 w-3.5" />
                                  <span>Inspect I/O</span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>

                        <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px]">
                          <span
                            title={`Previous hash: ${entry.prev_hash}`}
                            className="cb-well inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-mono-code text-[var(--cb-muted)] shadow-[inset_0_0_0_1px_var(--cb-line)]"
                          >
                            <Hash className="h-3 w-3 text-[var(--cb-faint)]" />
                            prev {entry.prev_hash.slice(0, 14)}…
                          </span>
                          <span className="text-[var(--cb-faint)]">→</span>
                          <button
                            type="button"
                            onClick={() => handleCopyHash(entry.hash)}
                            title={`Entry hash: ${entry.hash} (click to copy)`}
                            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-mono-code font-semibold transition-opacity hover:opacity-85 cursor-pointer"
                            style={{
                              background: "var(--cb-up-soft)",
                              color: "var(--cb-up)",
                            }}
                          >
                            <span>hash {entry.hash.slice(0, 14)}…</span>
                            {copiedHash === entry.hash ? (
                              <Check className="h-3 w-3" />
                            ) : (
                              <Copy className="h-3 w-3 opacity-75" />
                            )}
                          </button>
                        </div>

                        {isExpanded ? (
                          <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                            <div className="cb-well rounded-[14px] border border-[var(--cb-line)] p-3 text-[11px]">
                              <div className="mb-1 font-mono-code text-[10px] font-semibold uppercase tracking-wider text-[var(--cb-primary-ink)]">
                                Input payload
                              </div>
                              <pre className="overflow-x-auto font-mono-code whitespace-pre-wrap break-all leading-relaxed text-[var(--cb-text)]">
                                {JSON.stringify(entry.input, null, 2)}
                              </pre>
                            </div>
                            <div className="cb-well rounded-[14px] border border-[var(--cb-line)] p-3 text-[11px]">
                              <div
                                className="mb-1 font-mono-code text-[10px] font-semibold uppercase tracking-wider"
                                style={{ color: "var(--cb-up)" }}
                              >
                                Output payload
                              </div>
                              <pre className="overflow-x-auto font-mono-code whitespace-pre-wrap break-all leading-relaxed text-[var(--cb-text)]">
                                {JSON.stringify(entry.output, null, 2)}
                              </pre>
                            </div>
                          </div>
                        ) : (
                          <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
                            <div className="cb-well truncate rounded-[10px] px-2.5 py-1.5 font-mono-code text-[11px] text-[var(--cb-muted)] shadow-[inset_0_0_0_1px_var(--cb-line)]">
                              <span className="text-[var(--cb-faint)]">in: </span>
                              {JSON.stringify(entry.input)}
                            </div>
                            <div className="cb-well truncate rounded-[10px] px-2.5 py-1.5 font-mono-code text-[11px] text-[var(--cb-muted)] shadow-[inset_0_0_0_1px_var(--cb-line)]">
                              <span className="text-[var(--cb-faint)]">out: </span>
                              {JSON.stringify(entry.output)}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </FadeIn>
        ) : !dossier ? (
          <FadeIn>
            <div
              className="cb-pane p-6 space-y-2"
              style={{ background: "var(--cb-warn-soft)" }}
            >
              <div
                className="flex items-center gap-2 text-sm font-semibold"
                style={{ color: "var(--cb-warn)" }}
              >
                <AlertTriangle className="h-4 w-4" strokeWidth={1.85} />
                <span>Incomplete investigation dossier</span>
              </div>
              <p className="text-xs leading-relaxed text-[var(--cb-text)]">
                No complete dossier yet (state:{" "}
                <span className="font-mono-code font-semibold">{claim.status}</span>).
                This claim is awaiting missing farmer fields or parked after two unanswered requests.
              </p>
            </div>
          </FadeIn>
        ) : (
          <div className="space-y-5">
            {/* Top 4 Consistent Glass KPI Cards */}
            <FadeIn>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="cb-pane p-4 sm:p-5 flex flex-col justify-between gap-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[var(--cb-muted)]">
                      Flooded share
                    </span>
                    <span className="grid h-7 w-7 place-items-center rounded-[9px] bg-[var(--cb-primary-soft)] text-[var(--cb-primary-ink)]">
                      <Radar className="h-3.5 w-3.5" strokeWidth={1.85} />
                    </span>
                  </div>
                  <div className="font-mono-code tabular text-2xl font-bold tracking-tight text-[var(--cb-text)]">
                    {flood
                      ? noImagery
                        ? "N/A"
                        : `${flood.flooded_pct.toFixed(1)}%`
                      : "—"}
                  </div>
                  <div className="font-mono-code tabular text-[11px] font-medium text-[var(--cb-muted)]">
                    {flood
                      ? noImagery
                        ? "No Sentinel-1 pass"
                        : `${flood.flooded_ha.toFixed(2)} / ${claim.area_ha ?? "—"} ha · ${flood.confidence}`
                      : "Not assessed"}
                  </div>
                </div>

                <div className="cb-pane p-4 sm:p-5 flex flex-col justify-between gap-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[var(--cb-muted)]">
                      Fraud score
                    </span>
                    <span
                      className="grid h-7 w-7 place-items-center rounded-[9px]"
                      style={{
                        background:
                          fraudScoreVal >= 60
                            ? "var(--cb-down-soft)"
                            : fraudScoreVal > 25
                              ? "var(--cb-warn-soft)"
                              : "var(--cb-up-soft)",
                        color:
                          fraudScoreVal >= 60
                            ? "var(--cb-down)"
                            : fraudScoreVal > 25
                              ? "var(--cb-warn)"
                              : "var(--cb-up)",
                      }}
                    >
                      <ShieldAlert className="h-3.5 w-3.5" strokeWidth={1.85} />
                    </span>
                  </div>
                  <div className="font-mono-code tabular text-2xl font-bold tracking-tight text-[var(--cb-text)]">
                    {fraudScoreVal} / 100
                  </div>
                  <div className="font-mono-code tabular text-[11px] font-medium text-[var(--cb-muted)]">
                    {fraud?.reasons.length ?? 0} rule flags · {fraudTierLabel}
                  </div>
                </div>

                <div className="cb-pane p-4 sm:p-5 flex flex-col justify-between gap-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[var(--cb-muted)]">
                      Indicative payout range
                    </span>
                    <span
                      className="grid h-7 w-7 place-items-center rounded-[9px]"
                      style={{
                        background: "var(--cb-up-soft)",
                        color: "var(--cb-up)",
                      }}
                    >
                      <Scale className="h-3.5 w-3.5" strokeWidth={1.85} />
                    </span>
                  </div>
                  <div className="font-mono-code tabular text-lg sm:text-xl font-bold tracking-tight text-[var(--cb-text)]">
                    {policy?.payout_range.currency || "PKR"}{" "}
                    {(policy?.payout_range.low ?? 0).toLocaleString("en-US")} –{" "}
                    {(policy?.payout_range.high ?? 0).toLocaleString("en-US")}
                  </div>
                  <div className="font-mono-code tabular text-[11px] font-medium text-[var(--cb-muted)]">
                    Sum insured {(policy?.sum_insured ?? 0).toLocaleString("en-US")} ·{" "}
                    {((policy?.deductible_pct ?? 0) * 100).toFixed(0)}% deductible
                  </div>
                </div>

                <div className="cb-pane p-4 sm:p-5 flex flex-col justify-between gap-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[var(--cb-muted)]">
                      Policy &amp; conflicts
                    </span>
                    <span
                      className="grid h-7 w-7 place-items-center rounded-[9px]"
                      style={{
                        background: policy?.eligible
                          ? "var(--cb-up-soft)"
                          : "var(--cb-down-soft)",
                        color: policy?.eligible
                          ? "var(--cb-up)"
                          : "var(--cb-down)",
                      }}
                    >
                      <AlertTriangle className="h-3.5 w-3.5" strokeWidth={1.85} />
                    </span>
                  </div>
                  <div className="text-2xl font-bold tracking-tight text-[var(--cb-text)]">
                    {policy?.eligible ? "Eligible" : "Ineligible"}
                  </div>
                  <div className="font-mono-code tabular text-[11px] font-medium text-[var(--cb-muted)]">
                    {dossier.conflicts.length} conflicts ·{" "}
                    {(cult?.status ?? "not_assessed").replaceAll("_", " ")}
                  </div>
                </div>
              </div>
            </FadeIn>

            {/* 2-Column Consistent Glass Bento Dossier */}
            <div className="grid gap-5 lg:grid-cols-12 items-start">
              {/* LEFT COLUMN: RadarSlider, PlotMap, VH Sparkline, Photo Forensics */}
              <div className="space-y-5 lg:col-span-7">
                <FadeIn>
                  <div
                    id="evidence-radar"
                    className={cn(
                      "rounded-[22px] transition-all duration-300",
                      highlightedRef &&
                        (highlightedRef.toLowerCase().startsWith("sar") ||
                          highlightedRef.toLowerCase().includes("flood")) &&
                        "ring-2 ring-[var(--cb-primary)] ring-offset-2 ring-offset-[var(--cb-bg)]"
                    )}
                  >
                    <div className="cb-pane p-4 sm:p-5 space-y-4">
                      {flood ? (
                        noImagery ? (
                          <div
                            className="rounded-[16px] border border-[var(--cb-line)] p-4 space-y-2.5"
                            style={{ background: "var(--cb-warn-soft)" }}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <Radar
                                  className="h-4 w-4"
                                  style={{ color: "var(--cb-warn)" }}
                                  strokeWidth={1.85}
                                />
                                <span className="text-sm font-semibold text-[var(--cb-text)]">
                                  Sentinel-1 VV pass comparison
                                </span>
                              </div>
                              <span
                                className="rounded-full px-2.5 py-0.5 font-mono-code text-[11px] font-semibold"
                                style={{
                                  background: "var(--cb-glass-3)",
                                  color: "var(--cb-warn)",
                                }}
                              >
                                No imagery available
                              </span>
                            </div>
                            <p className="text-xs leading-relaxed text-[var(--cb-muted)]">
                              Google Earth Engine found no Sentinel-1 satellite pass within the
                              24-day pre / 12-day post window for this loss date (common for
                              pre-2017 or future dates). Satellite verification was not possible —
                              this claim is routed for human adjuster / field review and cannot be
                              fast-tracked.
                            </p>
                          </div>
                        ) : (
                          <RadarSlider
                            preSrc={flood.thumbs.pre}
                            postSrc={flood.thumbs.post}
                            maskSrc={flood.thumbs.mask}
                            preDates={flood.pre.dates}
                            postDates={flood.post.dates}
                            floodedPct={flood.flooded_pct}
                            confidence={flood.confidence}
                            source={flood.source}
                          />
                        )
                      ) : null}

                      {flood && (
                        <div className="space-y-3 border-t border-[var(--cb-line)] pt-4">
                          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                            <div className="cb-well rounded-[14px] border border-[var(--cb-line)] p-3">
                              <div className="text-[11px] text-[var(--cb-muted)]">
                                Flooded area
                              </div>
                              <div className="mt-1 font-mono-code tabular text-lg font-bold text-[var(--cb-text)]">
                                {noImagery ? "N/A" : `${flood.flooded_pct.toFixed(1)}%`}
                              </div>
                              <div className="mt-0.5 font-mono-code tabular text-[11px] text-[var(--cb-faint)]">
                                {noImagery
                                  ? "No SAR pass"
                                  : `${flood.flooded_ha.toFixed(2)} / ${claim.area_ha ?? "—"} ha`}
                              </div>
                            </div>

                            <div className="cb-well rounded-[14px] border border-[var(--cb-line)] p-3">
                              <div className="text-[11px] text-[var(--cb-muted)]">
                                Radar confidence
                              </div>
                              <div className="mt-1 text-lg font-bold capitalize text-[var(--cb-text)]">
                                {flood.confidence}
                              </div>
                              <div className="mt-0.5 font-mono-code tabular text-[11px] text-[var(--cb-faint)]">
                                Orbit {flood.pre.orbit ?? "—"} {flood.pre.pass ?? ""}
                              </div>
                            </div>

                            <div className="cb-well rounded-[14px] border border-[var(--cb-line)] p-3">
                              <div className="text-[11px] text-[var(--cb-muted)]">
                                Valid pixels &amp; gap
                              </div>
                              <div className="mt-1 font-mono-code tabular text-lg font-bold text-[var(--cb-text)]">
                                {(flood.valid_pixel_share * 100).toFixed(0)}%
                              </div>
                              <div className="mt-0.5 font-mono-code tabular text-[11px] text-[var(--cb-faint)]">
                                Pass gap {flood.gap_days ?? "—"} days
                              </div>
                            </div>

                            <div className="cb-well rounded-[14px] border border-[var(--cb-line)] p-3">
                              <div className="text-[11px] text-[var(--cb-muted)]">
                                Cultivation check
                              </div>
                              <div
                                className="mt-1 text-sm font-bold capitalize"
                                style={{ color: "var(--cb-up)" }}
                              >
                                {(cult?.status ?? "not_assessed").replaceAll("_", " ")}
                              </div>
                              <div className="mt-1 font-mono-code tabular text-[11px] text-[var(--cb-faint)]">
                                {cult ? `+${cult.amplitude_db} dB amp` : "No VH curve"}
                              </div>
                            </div>
                          </div>

                          {flood.limitations.length > 0 && (
                            <div className="cb-well rounded-[14px] border border-[var(--cb-line)] px-3.5 py-2.5 text-xs">
                              <div className="mb-1 font-semibold text-[var(--cb-text)]">
                                Radar provenance &amp; known limits
                              </div>
                              <ul className="list-disc space-y-0.5 pl-4 text-[11px] leading-relaxed text-[var(--cb-muted)]">
                                {flood.limitations.map((lim, i) => (
                                  <li key={i}>{lim}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </FadeIn>

                {/* PlotMap Card */}
                <FadeIn delay={0.04}>
                  <div
                    id="evidence-map"
                    className={cn(
                      "rounded-[22px] transition-all duration-300",
                      highlightedRef &&
                        (highlightedRef.toLowerCase().includes("plot") ||
                          highlightedRef.toLowerCase().includes("gps")) &&
                        "ring-2 ring-[var(--cb-primary)] ring-offset-2 ring-offset-[var(--cb-bg)]"
                    )}
                  >
                    <PlotMap
                      geomGeojson={claim.geom_geojson}
                      plotCode={claim.plot_code || "Plot"}
                      district={claim.district || "Punjab"}
                      photoPins={photoPins}
                    />
                  </div>
                </FadeIn>

                {/* 90-day VH Cultivation Sparkline */}
                {cult && (
                  <FadeIn delay={0.08}>
                    <div
                      id="evidence-cultivation"
                      className={cn(
                        "rounded-[22px] transition-all duration-300",
                        highlightedRef &&
                          (highlightedRef.toLowerCase().includes("vh") ||
                            highlightedRef.toLowerCase().includes("cult")) &&
                          "ring-2 ring-[var(--cb-primary)] ring-offset-2 ring-offset-[var(--cb-bg)]"
                      )}
                    >
                      <div className="cb-pane p-5 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <span className="grid h-8 w-8 place-items-center rounded-[10px] bg-[var(--cb-primary-soft)] text-[var(--cb-primary-ink)]">
                              <Activity className="h-4 w-4" strokeWidth={1.85} />
                            </span>
                            <div>
                              <h2 className="text-sm font-semibold text-[var(--cb-text)]">
                                Pre-loss VH vegetation (90 days)
                              </h2>
                              <p className="text-[11px] text-[var(--cb-faint)]">
                                Crop phenology signature prior to declared loss date
                              </p>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="cb-well rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize text-[var(--cb-text)]">
                              {cult.status.replaceAll("_", " ")}
                            </span>
                            <span className="rounded-full bg-[var(--cb-primary-soft)] px-2.5 py-0.5 font-mono-code tabular text-[11px] font-semibold text-[var(--cb-primary-ink)]">
                              +{cult.amplitude_db} dB range
                            </span>
                            <span className="cb-well rounded-full px-2.5 py-0.5 font-mono-code tabular text-[11px] font-medium text-[var(--cb-muted)]">
                              {cult.trend_db >= 0 ? "+" : ""}
                              {cult.trend_db} dB trend
                            </span>
                          </div>
                        </div>

                        <CultivationChart series={cult.vh_series} />
                      </div>
                    </div>
                  </FadeIn>
                )}

                {/* Field Photo Forensics Gallery */}
                <FadeIn delay={0.12}>
                  <div className="cb-pane p-5 space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <span className="grid h-8 w-8 place-items-center rounded-[10px] bg-[var(--cb-primary-soft)] text-[var(--cb-primary-ink)]">
                          <Camera className="h-4 w-4" strokeWidth={1.85} />
                        </span>
                        <div>
                          <h2 className="text-sm font-semibold text-[var(--cb-text)]">
                            Field photo forensics
                          </h2>
                          <p className="text-[11px] text-[var(--cb-faint)]">
                            EXIF GPS, cryptographic SHA-256, perceptual hash &amp; VLM check
                          </p>
                        </div>
                      </div>
                      <span className="cb-well rounded-full px-2.5 py-0.5 font-mono-code tabular text-xs font-bold text-[var(--cb-text)]">
                        {dossier.photos?.photos.length ?? 0}
                      </span>
                    </div>

                    {(dossier.photos?.photos.length ?? 0) === 0 ? (
                      <div className="rounded-[16px] border border-dashed border-[var(--cb-line-2)] bg-[var(--cb-well)] p-6 text-center text-xs text-[var(--cb-muted)]">
                        No field photos attached to this claim
                      </div>
                    ) : (
                      <div className="grid gap-3.5 sm:grid-cols-2">
                        {dossier.photos?.photos.map((p) => {
                          const evAsset = evidence.find((e) => e.id === p.evidence_id);
                          const isHighlighted = highlightedRef === p.evidence_id;
                          const distStyle =
                            p.distance_band === "ok"
                              ? { bg: "var(--cb-up-soft)", color: "var(--cb-up)" }
                              : p.distance_band === "warn"
                                ? { bg: "var(--cb-warn-soft)", color: "var(--cb-warn)" }
                                : { bg: "var(--cb-down-soft)", color: "var(--cb-down)" };

                          return (
                            <div
                              key={p.evidence_id}
                              id={`evidence-${p.evidence_id}`}
                              className={cn(
                                "flex flex-col rounded-[16px] border border-[var(--cb-line)] bg-[var(--cb-surface-2)] p-3.5 text-xs space-y-3 transition-all duration-200",
                                isHighlighted &&
                                  "ring-2 ring-[var(--cb-primary)] bg-[var(--cb-glass-3)]"
                              )}
                            >
                              {evAsset && (
                                <div className="relative aspect-[16/10] w-full overflow-hidden rounded-[12px] border border-[var(--cb-line)] bg-[var(--cb-well)]">
                                  <img
                                    src={evAsset.url}
                                    alt={`Field evidence ${p.evidence_id}`}
                                    className="h-full w-full object-cover"
                                  />
                                  <div className="absolute top-2 left-2 flex flex-wrap items-center gap-1.5">
                                    <span className="rounded-full bg-slate-950/75 px-2.5 py-0.5 font-mono-code text-[10px] font-semibold text-white backdrop-blur-sm">
                                      {p.evidence_id}
                                    </span>
                                    {p.dup_scope !== "none" && (
                                      <span className="rounded-full bg-rose-600 px-2.5 py-0.5 font-mono-code text-[10px] font-bold text-white shadow-xs">
                                        Duplicate: {p.dup_scope}
                                      </span>
                                    )}
                                  </div>
                                  {p.vlm && (
                                    <span
                                      className={cn(
                                        "absolute bottom-2 right-2 rounded-full px-2.5 py-0.5 font-mono-code text-[10px] font-semibold backdrop-blur-sm",
                                        p.vlm.water_visible
                                          ? "bg-teal-950/85 text-teal-200 border border-teal-400/30"
                                          : "bg-slate-950/75 text-slate-200 border border-white/15"
                                      )}
                                    >
                                      {p.vlm.water_visible
                                        ? "Water visible"
                                        : "No standing water"}
                                    </span>
                                  )}
                                </div>
                              )}

                              <div className="flex flex-wrap items-center justify-between gap-2">
                                {!evAsset && (
                                  <span className="font-mono-code text-[11px] font-bold text-[var(--cb-text)]">
                                    {p.evidence_id}
                                  </span>
                                )}
                                <span
                                  className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-mono-code tabular text-[11px] font-semibold"
                                  style={{
                                    background: distStyle.bg,
                                    color: distStyle.color,
                                  }}
                                >
                                  <MapPin className="h-3 w-3" strokeWidth={1.85} />
                                  {p.distance_m !== null
                                    ? `${p.distance_m} m (${p.distance_band})`
                                    : "GPS unknown"}
                                </span>

                                {p.duplicate_of && (
                                  <span
                                    className="font-mono-code text-[10px] font-semibold"
                                    style={{ color: "var(--cb-down)" }}
                                  >
                                    Matches {p.duplicate_of.slice(0, 10)}
                                  </span>
                                )}
                              </div>

                              <div className="space-y-1.5 rounded-[12px] border border-[var(--cb-line)] bg-[var(--cb-glass-2)] p-2.5 font-mono-code text-[10px] text-[var(--cb-muted)]">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[var(--cb-faint)]">EXIF GPS</span>
                                  <span className="truncate font-semibold text-[var(--cb-text)]">
                                    {p.gps
                                      ? `${p.gps.lat.toFixed(5)}, ${p.gps.lng.toFixed(5)} (${p.gps.source})`
                                      : "Missing"}
                                  </span>
                                </div>
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[var(--cb-faint)]">EXIF Time</span>
                                  <span className="truncate font-semibold text-[var(--cb-text)]">
                                    {p.taken_at
                                      ? p.taken_at.slice(0, 16).replace("T", " ")
                                      : p.has_exif_metadata
                                        ? "No timestamp"
                                        : "Stripped"}
                                  </span>
                                </div>
                                <div className="flex items-center justify-between gap-2">
                                  <span className="inline-flex items-center gap-1 text-[var(--cb-faint)]">
                                    <Fingerprint className="h-3 w-3" />
                                    SHA-256
                                  </span>
                                  <span
                                    title={evAsset?.sha256 || ""}
                                    className="truncate text-[var(--cb-text)]"
                                  >
                                    {evAsset?.sha256
                                      ? `${evAsset.sha256.slice(0, 18)}…`
                                      : "—"}
                                  </span>
                                </div>
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[var(--cb-faint)]">pHash</span>
                                  <span
                                    title={evAsset?.phash || ""}
                                    className="truncate text-[var(--cb-text)]"
                                  >
                                    {evAsset?.phash ? evAsset.phash : "—"}
                                  </span>
                                </div>
                              </div>

                              {p.vlm && (
                                <div className="space-y-1.5 text-[11px] leading-relaxed text-[var(--cb-muted)]">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="cb-well inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono-code text-[10px] font-medium text-[var(--cb-text)]">
                                      <Sparkles className="h-2.5 w-2.5 text-[var(--cb-primary-ink)]" />
                                      Model-generated
                                    </span>
                                    {p.vlm.quality_flags.map((qf) => (
                                      <span
                                        key={qf}
                                        className="rounded-full px-2 py-0.5 font-mono-code text-[10px] font-semibold"
                                        style={{
                                          background: "var(--cb-warn-soft)",
                                          color: "var(--cb-warn)",
                                        }}
                                      >
                                        {qf}
                                      </span>
                                    ))}
                                  </div>
                                  <p className="text-[var(--cb-text)]">{p.vlm.description}</p>
                                  {p.vlm.text_in_image && (
                                    <div
                                      className="rounded-[10px] px-2.5 py-1.5 font-mono-code text-[11px] font-semibold"
                                      style={{
                                        background: "var(--cb-down-soft)",
                                        color: "var(--cb-down)",
                                      }}
                                    >
                                      Text-in-image quarantined: &ldquo;{p.vlm.text_in_image}&rdquo;
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </FadeIn>
              </div>

              {/* RIGHT COLUMN: Fraud Score & Conflicts, Policy Payout, Evidence Summary, Decision Workbench */}
              <div className="space-y-5 lg:col-span-5">
                {/* Fraud ScoreGauge & Rule Flags + Conflicts */}
                <FadeIn delay={0.03}>
                  <div className="cb-pane p-5 space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <ScoreGauge
                        value={fraudScoreVal}
                        max={100}
                        label="Fraud risk score"
                        tone="auto"
                      />
                      <span
                        className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold"
                        style={
                          fraudScoreVal <= 25
                            ? { background: "var(--cb-up-soft)", color: "var(--cb-up)" }
                            : fraudScoreVal <= 60
                              ? { background: "var(--cb-warn-soft)", color: "var(--cb-warn)" }
                              : { background: "var(--cb-down-soft)", color: "var(--cb-down)" }
                        }
                      >
                        <ShieldAlert className="h-3.5 w-3.5" strokeWidth={1.85} />
                        {fraudTierLabel}
                      </span>
                    </div>

                    {(fraud?.reasons.length ?? 0) === 0 ? (
                      <div
                        className="flex items-center gap-2 rounded-[14px] px-3.5 py-2.5 text-xs font-semibold"
                        style={{
                          background: "var(--cb-up-soft)",
                          color: "var(--cb-up)",
                        }}
                      >
                        <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={1.85} />
                        <span>No fraud rules triggered across photo, GPS, or SAR signals</span>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--cb-faint)]">
                          Triggered rule flags
                        </div>
                        <div className="divide-y divide-[var(--cb-line)] rounded-[14px] border border-[var(--cb-line)] bg-[var(--cb-surface-2)]">
                          {fraud?.reasons.map((r, idx) => (
                            <div key={idx} className="p-3 text-xs space-y-1">
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5">
                                  <span
                                    className="font-mono-code font-bold"
                                    style={{ color: "var(--cb-down)" }}
                                  >
                                    Rule {r.rule_id}
                                  </span>
                                  {r.evidence_ref && (
                                    <button
                                      type="button"
                                      onClick={() => focusEvidenceRef(r.evidence_ref)}
                                      className="rounded-full bg-[var(--cb-primary-soft)] px-2 py-0.5 font-mono-code text-[10px] font-semibold text-[var(--cb-primary-ink)] transition-opacity hover:opacity-80 cursor-pointer"
                                    >
                                      {r.evidence_ref}
                                    </button>
                                  )}
                                </div>
                                <span
                                  className="rounded-full px-2 py-0.5 font-mono-code tabular text-[11px] font-bold"
                                  style={{
                                    background: "var(--cb-down-soft)",
                                    color: "var(--cb-down)",
                                  }}
                                >
                                  +{r.points}
                                </span>
                              </div>
                              <p className="leading-relaxed text-[var(--cb-muted)]">{r.text}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Evidence Conflicts */}
                    <div className="border-t border-[var(--cb-line)] pt-3.5 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-[var(--cb-text)]">
                          Evidence conflicts
                        </span>
                        <span className="cb-well rounded-full px-2.5 py-0.5 font-mono-code tabular text-[11px] font-bold text-[var(--cb-text)]">
                          {dossier.conflicts.length}
                        </span>
                      </div>
                      {dossier.conflicts.length === 0 ? (
                        <div className="text-xs text-[var(--cb-muted)]">
                          No conflicts across satellite, plot, and photo evidence
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {dossier.conflicts.map((c) => (
                            <div
                              key={c.conflict_id}
                              className="rounded-[14px] border border-[var(--cb-line)] border-l-4 p-3 text-xs space-y-1.5"
                              style={{
                                borderLeftColor: "var(--cb-down)",
                                background: "var(--cb-down-soft)",
                              }}
                            >
                              <div className="flex items-center gap-1.5 font-semibold text-[var(--cb-text)]">
                                <AlertTriangle
                                  className="h-3.5 w-3.5 shrink-0"
                                  style={{ color: "var(--cb-down)" }}
                                  strokeWidth={1.85}
                                />
                                <span>
                                  {c.conflict_id} ({c.severity}): {c.title}
                                </span>
                              </div>
                              <p className="leading-relaxed text-[var(--cb-muted)]">
                                {c.detail}
                              </p>
                              {c.evidence_refs.length > 0 && (
                                <div className="flex flex-wrap gap-1">
                                  {c.evidence_refs.map((ref) => (
                                    <button
                                      key={ref}
                                      type="button"
                                      onClick={() => focusEvidenceRef(ref)}
                                      className="rounded-full bg-[var(--cb-glass-3)] px-2 py-0.5 font-mono-code text-[10px] font-semibold text-[var(--cb-primary-ink)] shadow-[inset_0_0_0_1px_var(--cb-line)] hover:opacity-80 cursor-pointer"
                                    >
                                      {ref}
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </FadeIn>

                {/* Policy & Indicative Payout Range Breakdown */}
                <FadeIn delay={0.07}>
                  <div className="cb-pane p-5 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="grid h-8 w-8 place-items-center rounded-[10px] bg-[var(--cb-primary-soft)] text-[var(--cb-primary-ink)]">
                          <Scale className="h-4 w-4" strokeWidth={1.85} />
                        </span>
                        <span className="text-sm font-semibold text-[var(--cb-text)]">
                          Policy &amp; indicative payout range
                        </span>
                      </div>
                      <span
                        className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold"
                        style={
                          policy?.eligible
                            ? { background: "var(--cb-up-soft)", color: "var(--cb-up)" }
                            : { background: "var(--cb-down-soft)", color: "var(--cb-down)" }
                        }
                      >
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          style={{
                            background: policy?.eligible
                              ? "var(--cb-up)"
                              : "var(--cb-down)",
                          }}
                        />
                        {policy?.eligible ? "Eligible" : "Ineligible"}
                      </span>
                    </div>

                    <div className="cb-well rounded-[16px] p-3.5 shadow-[inset_0_0_0_1px_var(--cb-line)]">
                      <div className="text-[11px] font-medium text-[var(--cb-muted)]">
                        Net indicative payout range
                      </div>
                      <div className="mt-1 font-mono-code tabular text-2xl font-bold tracking-tight text-[var(--cb-text)]">
                        {policy?.payout_range.currency || "PKR"}{" "}
                        {(policy?.payout_range.low ?? 0).toLocaleString("en-US")} –{" "}
                        {(policy?.payout_range.high ?? 0).toLocaleString("en-US")}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 text-xs">
                      <div className="rounded-[12px] border border-[var(--cb-line)] bg-[var(--cb-glass-2)] p-2.5">
                        <div className="text-[11px] text-[var(--cb-faint)]">Sum insured</div>
                        <div className="mt-0.5 font-mono-code tabular font-semibold text-[var(--cb-text)]">
                          PKR {(policy?.sum_insured ?? 0).toLocaleString("en-US")}
                        </div>
                      </div>
                      <div className="rounded-[12px] border border-[var(--cb-line)] bg-[var(--cb-glass-2)] p-2.5">
                        <div className="text-[11px] text-[var(--cb-faint)]">Flooded share</div>
                        <div className="mt-0.5 font-mono-code tabular font-semibold text-[var(--cb-primary-ink)]">
                          {flood && !noImagery
                            ? `${flood.flooded_pct.toFixed(1)}% (${flood.flooded_ha.toFixed(2)} ha)`
                            : "N/A"}
                        </div>
                      </div>
                      <div className="rounded-[12px] border border-[var(--cb-line)] bg-[var(--cb-glass-2)] p-2.5">
                        <div className="text-[11px] text-[var(--cb-faint)]">Deductible</div>
                        <div className="mt-0.5 font-mono-code tabular font-semibold text-[var(--cb-text)]">
                          {((policy?.deductible_pct ?? 0) * 100).toFixed(0)}%
                        </div>
                      </div>
                      <div className="rounded-[12px] border border-[var(--cb-line)] bg-[var(--cb-glass-2)] p-2.5">
                        <div className="text-[11px] text-[var(--cb-faint)]">Payout basis</div>
                        <div className="mt-0.5 truncate font-semibold text-[var(--cb-text)]">
                          {policy?.payout_range.basis || "Indicative range"}
                        </div>
                      </div>
                    </div>

                    {(policy?.reasons.length ?? 0) > 0 && (
                      <div className="space-y-1">
                        {policy?.reasons.map((r, i) => (
                          <div
                            key={i}
                            className="text-xs leading-relaxed text-[var(--cb-muted)]"
                          >
                            • {r}
                          </div>
                        ))}
                      </div>
                    )}

                    {(policy?.flags.length ?? 0) > 0 && (
                      <div className="space-y-1.5">
                        {policy?.flags.map((f, i) => (
                          <div
                            key={i}
                            className="rounded-[12px] border border-[var(--cb-line)] border-l-4 px-3 py-2 text-xs font-medium"
                            style={{
                              borderLeftColor: "var(--cb-warn)",
                              background: "var(--cb-warn-soft)",
                              color: "var(--cb-warn)",
                            }}
                          >
                            {f}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </FadeIn>

                {/* Evidence-Cited Summary Card */}
                <FadeIn delay={0.11}>
                  <div className="cb-pane p-5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="grid h-8 w-8 place-items-center rounded-[10px] bg-[var(--cb-primary-soft)] text-[var(--cb-primary-ink)]">
                          <Sparkles className="h-4 w-4" strokeWidth={1.85} />
                        </span>
                        <span className="text-sm font-semibold text-[var(--cb-text)]">
                          Evidence-cited summary
                        </span>
                      </div>
                      <span className="rounded-full bg-[var(--cb-primary-soft)] px-2.5 py-0.5 font-mono-code text-[11px] font-semibold text-[var(--cb-primary-ink)]">
                        INV-5 enforced
                      </span>
                    </div>

                    <div className="divide-y divide-[var(--cb-line)]">
                      {dossier.narrative.map((n, i) => (
                        <div
                          key={i}
                          className="py-3 first:pt-0 last:pb-0 text-xs leading-relaxed text-[var(--cb-text)]"
                        >
                          <p>{n.sentence}</p>
                          <div className="mt-2 flex flex-wrap items-center gap-1.5">
                            {n.model_generated && (
                              <span className="cb-well rounded-full px-2 py-0.5 font-mono-code text-[10px] font-medium text-[var(--cb-muted)]">
                                Model-generated
                              </span>
                            )}
                            {n.evidence_refs.map((ref) => (
                              <button
                                key={ref}
                                type="button"
                                onClick={() => focusEvidenceRef(ref)}
                                title="Jump to cited evidence"
                                className="rounded-full bg-[var(--cb-primary-soft)] px-2.5 py-0.5 font-mono-code text-[10px] font-semibold text-[var(--cb-primary-ink)] transition-opacity hover:opacity-80 cursor-pointer"
                              >
                                {ref}
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </FadeIn>

                {/* Human Adjuster Decision Workbench */}
                <FadeIn delay={0.15}>
                  <div className="cb-pane p-5 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className="grid h-8 w-8 place-items-center rounded-[10px] bg-[var(--cb-pill)] text-[var(--cb-on-pill)]">
                          <FileCheck2 className="h-4 w-4" strokeWidth={1.85} />
                        </span>
                        <div>
                          <h2 className="text-sm font-semibold text-[var(--cb-text)]">
                            Human adjuster decision workbench
                          </h2>
                          <p className="text-[11px] text-[var(--cb-faint)]">
                            Every decision is cryptographically logged and sent in Urdu
                          </p>
                        </div>
                      </div>
                      {isCompleted && (
                        <span
                          className="rounded-full px-2.5 py-0.5 font-mono-code text-[10px] font-bold"
                          style={{
                            background: "var(--cb-up-soft)",
                            color: "var(--cb-up)",
                          }}
                        >
                          FINALIZED
                        </span>
                      )}
                    </div>

                    {isCompleted && (
                      <div
                        className="flex items-start gap-2 rounded-[14px] px-3.5 py-2.5 text-xs font-semibold"
                        style={{
                          background: "var(--cb-up-soft)",
                          color: "var(--cb-up)",
                        }}
                      >
                        <CheckCircle2
                          className="mt-0.5 h-4 w-4 shrink-0"
                          strokeWidth={1.85}
                        />
                        <span>
                          Claim finalized and completed — further decisions, dispatches, and route overrides are locked.
                        </span>
                      </div>
                    )}

                    {decisions.length > 0 && (
                      <div className="space-y-2">
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--cb-faint)]">
                          Recorded decisions
                        </div>
                        {decisions.map((dec) => (
                          <div
                            key={dec.id}
                            className="cb-well rounded-[14px] p-3 text-xs space-y-1 shadow-[inset_0_0_0_1px_var(--cb-line)]"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold capitalize text-[var(--cb-text)]">
                                {dec.decision.replaceAll("_", " ")} · {dec.adjuster_name}
                              </span>
                              <span className="font-mono-code tabular text-[10px] text-[var(--cb-faint)]">
                                {dec.created_at.slice(0, 16).replace("T", " ")}
                              </span>
                            </div>
                            <div className="text-[var(--cb-muted)]">{dec.reason}</div>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <label
                          htmlFor="decision-reason"
                          className="font-semibold text-[var(--cb-text)]"
                        >
                          Written adjuster rationale
                        </label>
                        <span
                          className="font-mono-code tabular font-semibold"
                          style={{
                            color:
                              reason.trim().length >= 10
                                ? "var(--cb-up)"
                                : "var(--cb-faint)",
                          }}
                        >
                          {reason.trim().length}/10 min chars
                        </span>
                      </div>
                      <textarea
                        id="decision-reason"
                        rows={3}
                        value={reason}
                        disabled={submitting || isCompleted}
                        onChange={(e) => setReason(e.target.value)}
                        placeholder="Write decision, info request, or override reason (10+ characters)..."
                        className="cb-input h-auto py-2.5 text-xs disabled:cursor-not-allowed disabled:opacity-50"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        disabled={submitting || isCompleted}
                        onClick={() => submitDecision("approve")}
                        className="cb-btn cb-btn-ink w-full text-xs"
                      >
                        <CheckCircle2 className="h-4 w-4" strokeWidth={1.85} />
                        <span>Approve &amp; notify</span>
                      </button>
                      <button
                        type="button"
                        disabled={submitting || isCompleted}
                        onClick={() => submitDecision("reject")}
                        className="cb-btn w-full text-xs"
                        style={{
                          background: "var(--cb-down-soft)",
                          color: "var(--cb-down)",
                        }}
                      >
                        <XCircle className="h-4 w-4" strokeWidth={1.85} />
                        <span>Reject &amp; notify</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        disabled={submitting || isCompleted}
                        onClick={() => submitOverride("parked")}
                        className="cb-btn cb-btn-sm w-full"
                        style={{
                          background: "var(--cb-warn-soft)",
                          color: "var(--cb-warn)",
                        }}
                      >
                        <HelpCircle className="h-3.5 w-3.5" strokeWidth={1.85} />
                        <span>Request more info</span>
                      </button>

                      <button
                        type="button"
                        disabled={submitting || isCompleted}
                        onClick={submitDispatch}
                        className="cb-btn cb-btn-sm w-full"
                      >
                        <Send
                          className="h-3.5 w-3.5 text-[var(--cb-primary-ink)]"
                          strokeWidth={1.85}
                        />
                        <span>Dispatch field surveyor</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-2 border-t border-[var(--cb-line)] pt-3">
                      <select
                        aria-label="Override claim route"
                        value={overrideRoute}
                        disabled={submitting || isCompleted}
                        onChange={(e) => setOverrideRoute(e.target.value)}
                        className="cb-input h-9 flex-1 font-mono-code text-xs disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <option value="fast_track">fast_track</option>
                        <option value="standard">standard</option>
                        <option value="field_verification">field_verification</option>
                        <option value="parked">parked</option>
                      </select>
                      <button
                        type="button"
                        disabled={submitting || isCompleted}
                        onClick={() => submitOverride()}
                        className="cb-btn cb-btn-sm"
                      >
                        Override route
                      </button>
                    </div>
                  </div>
                </FadeIn>
              </div>
            </div>
          </div>
        )}
      </main>
    </CorbelShell>
  );
}
