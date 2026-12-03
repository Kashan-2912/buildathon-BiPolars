"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useParams } from "next/navigation";
import { AppNav } from "@/components/AppNav";
import { RadarSlider } from "@/components/RadarSlider";
import {
  ArrowLeft,
  Download,
  CheckCircle2,
  XCircle,
  MapPin,
  AlertTriangle,
  ShieldAlert,
  Sparkles,
  FileCheck2,
  Send,
  Loader2,
  Lock,
} from "lucide-react";

const PlotMap = dynamic(
  () => import("@/components/PlotMap").then((m) => m.PlotMap),
  { ssr: false, loading: () => <div className="h-56 rounded-xl bg-slate-100 p-4 text-xs text-slate-500">Loading map...</div> }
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
      reasons: Array<{ rule_id: string; points: number; evidence_ref: string; text: string }>;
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

function CultivationSparkline({
  series,
}: {
  series: Array<{ date: string; db: number }>;
}) {
  if (!series || series.length < 2) {
    return <span className="text-[11px] text-slate-400">No VH series</span>;
  }
  const dbs = series.map((s) => s.db);
  const min = Math.min(...dbs) - 0.5;
  const max = Math.max(...dbs) + 0.5;
  const span = Math.max(max - min, 1);
  const W = 220;
  const H = 56;
  const points = series
    .map((s, idx) => {
      const x = 8 + (idx / (series.length - 1)) * (W - 16);
      const y = H - 8 - ((s.db - min) / span) * (H - 16);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-14 w-full rounded bg-slate-50">
      <polyline
        fill="none"
        stroke="#009E73"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points}
      />
    </svg>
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
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadDossier = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [dosRes, logRes] = await Promise.all([
        fetch(`/api/claims/${claimId}/dossier`),
        fetch(`/api/claims/${claimId}/log`),
      ]);
      if (dosRes.status === 403) {
        setError("Adjuster authentication required. Sign in at /adjuster first.");
        return;
      }
      if (!dosRes.ok) {
        const j = await dosRes.json();
        setError(j?.error?.message || "Failed to load dossier.");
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

  async function submitDecision(decision: "approve" | "reject") {
    if (reason.trim().length < 10) {
      setFeedback("Written reason must be at least 10 characters.");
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
        setFeedback(json?.error?.message || "Decision failed.");
        return;
      }
      setFeedback(
        `Decision "${decision.toUpperCase()}" recorded and farmer notified in Urdu (${json.notification?.template_id}).`
      );
      setReason("");
      await loadDossier();
    } finally {
      setSubmitting(false);
    }
  }

  async function submitOverride() {
    if (reason.trim().length < 10) {
      setFeedback("Override reason must be at least 10 characters.");
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/claims/${claimId}/override`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ new_route: overrideRoute, reason }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback(json?.error?.message || "Override failed.");
        return;
      }
      setFeedback(`Route overridden to "${json.new_route}" and logged.`);
      setReason("");
      await loadDossier();
    } finally {
      setSubmitting(false);
    }
  }

  async function submitDispatch() {
    if (reason.trim().length < 10) {
      setFeedback("Surveyor dispatch note must be at least 10 characters.");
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
        setFeedback(json?.error?.message || "Dispatch failed.");
        return;
      }
      setFeedback("Human surveyor dispatched and farmer notified via T-OUT-FIELD.");
      setReason("");
      await loadDossier();
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50">
        <AppNav />
        <div className="flex items-center justify-center gap-2 p-16 text-sm text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin" />
          Loading claim dossier...
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-slate-50">
        <AppNav />
        <div className="mx-auto max-w-xl p-8">
          <div className="rounded-2xl border border-red-200 bg-white p-6 space-y-4">
            <div className="flex items-center gap-2 text-[#D55E00] font-bold">
              <ShieldAlert className="h-5 w-5" />
              {error || "Claim not found"}
            </div>
            <Link
              href="/adjuster"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0072B2] px-4 py-2 text-xs font-bold text-white"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Adjuster Queue
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const { claim, dossier, evidence, decisions } = data;
  const flood = dossier?.flood_mask;
  const cult = dossier?.cultivation_check;
  const policy = dossier?.policy_rules;
  const fraud = dossier?.fraud_score;

  return (
    <div className="min-h-screen bg-slate-50">
      <AppNav />

      <main className="mx-auto max-w-7xl px-4 py-5 space-y-4">
        {/* Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/adjuster"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Queue
            </Link>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-mono-code text-base font-bold text-slate-900">
                  {claim.claim_code}
                </h1>
                <span className="rounded-full bg-[#0072B2]/10 px-2.5 py-0.5 text-xs font-bold text-[#0072B2]">
                  {claim.route || "unrouted"}
                </span>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-mono-code text-slate-700">
                  {claim.status}
                </span>
              </div>
              <div className="text-xs text-slate-500">
                {claim.name_masked || "Farmer"} ({claim.tenure_type || "owner"}) · Plot{" "}
                {claim.plot_code || "N/A"} · Crop {claim.crop_declared || "N/A"} · Loss{" "}
                {claim.loss_date || "Missing"}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTab("dossier")}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                tab === "dossier"
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100 text-slate-700"
              }`}
            >
              One-Screen Dossier
            </button>
            <button
              type="button"
              onClick={() => setTab("log")}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                tab === "log"
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100 text-slate-700"
              }`}
            >
              Action Log ({logEntries.length})
            </button>
            {dossier && (
              <a
                href={`/api/claims/${claim.id}/dossier.pdf`}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#009E73] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#008561]"
              >
                <Download className="h-3.5 w-3.5" />
                PDF
              </a>
            )}
          </div>
        </div>

        {feedback && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-900">
            {feedback}
          </div>
        )}

        {tab === "log" ? (
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <Lock className="h-4 w-4 text-[#009E73]" />
                Append-Only Hash-Chained Action Log (INV-6)
              </div>
              <span className="text-xs text-slate-500">
                UPDATE &amp; DELETE blocked by SQLite trigger
              </span>
            </div>
            <div className="space-y-2">
              {logEntries.map((entry) => (
                <div
                  key={entry.id}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono-code font-bold text-slate-500">
                        #{entry.id}
                      </span>
                      <span className="rounded bg-[#0072B2]/10 px-1.5 py-0.5 font-mono-code text-[10px] font-bold text-[#0072B2]">
                        {entry.actor_type}:{entry.actor_id}
                      </span>
                      <span className="font-bold text-slate-900">{entry.action}</span>
                    </div>
                    <span className="font-mono-code text-[10px] text-slate-400">
                      {entry.ts}
                    </span>
                  </div>
                  <div className="mt-1.5 grid gap-2 sm:grid-cols-2">
                    <pre className="overflow-x-auto rounded bg-white p-2 text-[10px] text-slate-600">
                      in: {JSON.stringify(entry.input)}
                    </pre>
                    <pre className="overflow-x-auto rounded bg-white p-2 text-[10px] text-slate-600">
                      out: {JSON.stringify(entry.output)}
                    </pre>
                  </div>
                  <div className="mt-1 font-mono-code text-[10px] text-slate-400">
                    prev: {entry.prev_hash.slice(0, 14)}… → hash: {entry.hash.slice(0, 14)}…
                  </div>
                </div>
              ))}
            </div>
          </section>
        ) : !dossier ? (
          <section className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">
            No complete dossier yet (status: <strong>{claim.status}</strong>). This claim
            is awaiting missing farmer fields or parked after 2 unanswered requests.
          </section>
        ) : (
          /* ONE-SCREEN DOSSIER: Left / Center / Right */
          <div className="grid gap-4 lg:grid-cols-12">
            {/* LEFT COLUMN: Plot Map + Radar Slider + Known Limits */}
            <div className="space-y-4 lg:col-span-4">
              <PlotMap
                geomGeojson={claim.geom_geojson}
                plotCode={claim.plot_code || "Plot"}
                district={claim.district || "Punjab"}
                photoPins={photoPins}
              />

              {flood && (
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
              )}

              {flood && (
                <div className="rounded-xl border border-slate-200 bg-white p-3 text-[11px] text-slate-600 shadow-sm">
                  <div className="font-bold uppercase tracking-wider text-slate-700">
                    Radar Provenance &amp; Known Limits
                  </div>
                  <div className="mt-1 font-mono-code text-[10px] text-slate-500">
                    Orbit {flood.pre.orbit ?? "—"} {flood.pre.pass ?? ""} · Valid share:{" "}
                    {(flood.valid_pixel_share * 100).toFixed(0)}% · Gap: {flood.gap_days ?? "—"}d
                  </div>
                  <ul className="mt-2 list-disc space-y-1 pl-4">
                    {flood.limitations.map((lim, i) => (
                      <li key={i}>{lim}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* CENTER COLUMN: Deterministic Numbers + Cited Narrative + Evidence Cards */}
            <div className="space-y-4 lg:col-span-4">
              {/* Numbers Strip */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                  <div className="text-[10px] font-bold uppercase text-slate-400">
                    Flooded Area
                  </div>
                  <div className="mt-1 font-mono-code text-xl font-bold text-[#0072B2]">
                    {flood ? `${flood.flooded_pct.toFixed(1)}%` : "—"}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {flood ? `${flood.flooded_ha.toFixed(2)} ha of ${claim.area_ha ?? "—"} ha` : ""}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                  <div className="text-[10px] font-bold uppercase text-slate-400">
                    Confidence
                  </div>
                  <div className="mt-1 text-xl font-bold uppercase text-[#009E73]">
                    {flood?.confidence ?? "—"}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Cultivation: <strong>{cult?.status ?? "not_assessed"}</strong>
                  </div>
                </div>
              </div>

              {/* VH Vegetation Curve */}
              {cult && (
                <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                  <div className="mb-1 flex items-center justify-between text-xs font-bold text-slate-700">
                    <span>90-Day Pre-Loss VH Crop Signal</span>
                    <span className="font-mono-code text-[11px] text-[#009E73]">
                      Δ {cult.amplitude_db} dB
                    </span>
                  </div>
                  <CultivationSparkline series={cult.vh_series} />
                </div>
              )}

              {/* Cited Narrative Summary */}
              <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    Evidence-Cited Summary (INV-5)
                  </span>
                  <span className="inline-flex items-center gap-1 rounded bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold text-[#0072B2]">
                    <Sparkles className="h-3 w-3" />
                    100% Cited
                  </span>
                </div>
                <div className="space-y-2">
                  {dossier.narrative.map((n, i) => (
                    <div
                      key={i}
                      className="rounded-lg border border-slate-100 bg-slate-50 p-2.5 text-xs text-slate-800"
                    >
                      <p>{n.sentence}</p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1">
                        {n.model_generated && (
                          <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold text-amber-900">
                            AI-GENERATED
                          </span>
                        )}
                        {n.evidence_refs.map((ref) => (
                          <span
                            key={ref}
                            className="rounded bg-white px-1.5 py-0.5 font-mono-code text-[10px] text-[#0072B2] border border-slate-200"
                          >
                            {ref}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Photo Evidence Cards */}
              <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm space-y-2.5">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  Field Photo Evidence ({dossier.photos?.photos.length ?? 0})
                </div>
                {(dossier.photos?.photos.length ?? 0) === 0 ? (
                  <p className="text-xs text-slate-500">No field photos attached.</p>
                ) : (
                  dossier.photos?.photos.map((p) => {
                    const evAsset = evidence.find((e) => e.id === p.evidence_id);
                    return (
                      <div
                        key={p.evidence_id}
                        className="rounded-lg border border-slate-200 p-2.5 text-xs space-y-1.5"
                      >
                        <div className="flex gap-2.5">
                          {evAsset && (
                            <img
                              src={evAsset.url}
                              alt="Field evidence"
                              className="h-16 w-20 rounded object-cover border border-slate-200"
                            />
                          )}
                          <div className="flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-mono-code text-[10px] font-bold text-slate-600">
                                {p.evidence_id}
                              </span>
                              <span
                                className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                  p.distance_band === "ok"
                                    ? "bg-[#009E73]/15 text-[#009E73]"
                                    : p.distance_band === "warn"
                                      ? "bg-[#E69F00]/20 text-amber-900"
                                      : "bg-[#D55E00]/15 text-[#D55E00]"
                                }`}
                              >
                                {p.distance_m !== null
                                  ? `${p.distance_m} m (${p.distance_band})`
                                  : "GPS unknown"}
                              </span>
                              {p.dup_scope !== "none" && (
                                <span className="rounded bg-[#D55E00] px-1.5 py-0.5 text-[10px] font-bold text-white">
                                  DUP: {p.dup_scope}
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              EXIF time: {p.taken_at ? p.taken_at.slice(0, 16) : "Stripped"}
                            </div>
                            {p.vlm && (
                              <div className="text-[11px] text-slate-700">
                                <span className="mr-1 rounded bg-amber-100 px-1 py-0.5 text-[9px] font-bold text-amber-900">
                                  AI-GENERATED
                                </span>
                                {p.vlm.description}
                                {p.vlm.text_in_image && (
                                  <div className="mt-1 rounded bg-red-50 px-1.5 py-0.5 text-[10px] font-semibold text-[#D55E00]">
                                    Text-in-image quarantined: &ldquo;{p.vlm.text_in_image}&rdquo;
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* RIGHT COLUMN: Policy + Fraud + Conflicts + Human Decision Panel */}
            <div className="space-y-4 lg:col-span-4">
              {/* Policy & Payout Range */}
              <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    Policy &amp; Indicative Payout
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      policy?.eligible
                        ? "bg-[#009E73]/15 text-[#009E73]"
                        : "bg-[#D55E00]/15 text-[#D55E00]"
                    }`}
                  >
                    {policy?.eligible ? "ELIGIBLE" : "INELIGIBLE"}
                  </span>
                </div>
                <div className="font-mono-code text-lg font-bold text-slate-900">
                  PKR {(policy?.payout_range.low ?? 0).toLocaleString("en-US")} –{" "}
                  {(policy?.payout_range.high ?? 0).toLocaleString("en-US")}
                </div>
                <div className="text-[10px] text-slate-500">
                  Indicative demo range only (non-actuarial). Sum insured: PKR{" "}
                  {(policy?.sum_insured ?? 0).toLocaleString("en-US")} · Deductible:{" "}
                  {((policy?.deductible_pct ?? 0) * 100).toFixed(0)}%
                </div>
                {policy?.reasons.map((r, i) => (
                  <div key={i} className="text-[11px] text-slate-600">
                    • {r}
                  </div>
                ))}
                {policy?.flags.map((f, i) => (
                  <div
                    key={i}
                    className="rounded bg-amber-50 px-2 py-1 text-[11px] font-medium text-amber-900"
                  >
                    {f}
                  </div>
                ))}
              </div>

              {/* Fraud Score */}
              <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    Deterministic Fraud Score
                  </span>
                  <span className="font-mono-code text-base font-bold text-slate-900">
                    {fraud?.score ?? 0} / 100
                  </span>
                </div>
                {(fraud?.reasons.length ?? 0) === 0 ? (
                  <div className="text-xs text-[#009E73] font-medium">
                    0 fraud rules triggered.
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {fraud?.reasons.map((r, idx) => (
                      <div
                        key={idx}
                        className="rounded-lg border border-red-100 bg-red-50/60 p-2 text-[11px]"
                      >
                        <div className="flex justify-between font-bold text-[#D55E00]">
                          <span>Rule {r.rule_id}</span>
                          <span>+{r.points} pts</span>
                        </div>
                        <div className="mt-0.5 text-slate-700">{r.text}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Highlighted Conflicts */}
              <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm space-y-2">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  Conflicts ({dossier.conflicts.length})
                </div>
                {dossier.conflicts.length === 0 ? (
                  <div className="text-xs text-slate-500">
                    No conflicts across evidence sources.
                  </div>
                ) : (
                  dossier.conflicts.map((c) => (
                    <div
                      key={c.conflict_id}
                      className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs"
                    >
                      <div className="flex items-center gap-1.5 font-bold text-amber-950">
                        <AlertTriangle className="h-3.5 w-3.5 text-[#D55E00]" />
                        {c.conflict_id} ({c.severity}): {c.title}
                      </div>
                      <p className="mt-1 text-[11px] text-amber-900">{c.detail}</p>
                    </div>
                  ))
                )}
              </div>

              {/* Human Decision Panel */}
              <div className="rounded-xl border-2 border-[#0072B2]/30 bg-white p-4 shadow-sm space-y-3">
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#0072B2]">
                  <FileCheck2 className="h-4 w-4" />
                  Human Adjuster Decision Panel (INV-1 / INV-2)
                </div>

                {decisions.length > 0 && (
                  <div className="space-y-1.5">
                    {decisions.map((dec) => (
                      <div
                        key={dec.id}
                        className="rounded-lg border border-slate-200 bg-slate-50 p-2 text-[11px]"
                      >
                        <div className="font-bold uppercase text-slate-800">
                          {dec.decision} by {dec.adjuster_name}
                        </div>
                        <div className="text-slate-600">&ldquo;{dec.reason}&rdquo;</div>
                      </div>
                    ))}
                  </div>
                )}

                <textarea
                  rows={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Enter mandatory written decision / override / dispatch reason (min 10 chars)..."
                  className="w-full rounded-xl border border-slate-300 p-2.5 text-xs focus:border-[#0072B2] focus:outline-none"
                />

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={submitting || claim.status === "CLOSED"}
                    onClick={() => submitDecision("approve")}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#009E73] py-2 text-xs font-bold text-white hover:bg-[#008561] disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Approve &amp; Notify
                  </button>
                  <button
                    type="button"
                    disabled={submitting || claim.status === "CLOSED"}
                    onClick={() => submitDecision("reject")}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#D55E00] py-2 text-xs font-bold text-white hover:bg-[#b84f00] disabled:opacity-50"
                  >
                    <XCircle className="h-4 w-4" />
                    Reject &amp; Notify
                  </button>
                </div>

                <div className="flex gap-2 pt-1">
                  <select
                    value={overrideRoute}
                    onChange={(e) => setOverrideRoute(e.target.value)}
                    className="flex-1 rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                  >
                    <option value="fast_track">fast_track</option>
                    <option value="standard">standard</option>
                    <option value="field_verification">field_verification</option>
                    <option value="parked">parked</option>
                  </select>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={submitOverride}
                    className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-100"
                  >
                    Override Route
                  </button>
                </div>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={submitDispatch}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#0072B2] bg-[#0072B2]/5 py-2 text-xs font-bold text-[#0072B2] hover:bg-[#0072B2]/10"
                >
                  <Send className="h-3.5 w-3.5" />
                  <MapPin className="h-3.5 w-3.5" />
                  Dispatch Human Field Surveyor
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
