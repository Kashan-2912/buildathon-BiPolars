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
  AlertCircle,
  FileCheck2,
  Send,
  Loader2,
  Lock,
} from "lucide-react";

const PlotMap = dynamic(
  () => import("@/components/PlotMap").then((m) => m.PlotMap),
  {
    ssr: false,
    loading: () => (
      <div className="h-56 rounded-xl border border-[#1A1D1F]/10 bg-white p-4 text-xs text-[#717780]">
        Loading plot map...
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

function CultivationChart({
  series,
}: {
  series: Array<{ date: string; db: number }>;
}) {
  if (!series || series.length < 2) {
    return <span className="text-xs text-[#717780]">No VH time series available</span>;
  }
  const dbs = series.map((s) => s.db);
  const min = Math.floor(Math.min(...dbs) - 1);
  const max = Math.ceil(Math.max(...dbs) + 1);
  const span = Math.max(max - min, 1);
  const W = 320;
  const H = 104;
  const padLeft = 36;
  const padRight = 10;
  const padY = 12;

  const coords = series.map((s, idx) => {
    const x =
      padLeft + (idx / (series.length - 1)) * (W - padLeft - padRight);
    const y = H - padY - ((s.db - min) / span) * (H - padY * 2);
    return { x, y, db: s.db, date: s.date };
  });

  const polyline = coords
    .map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`)
    .join(" ");

  const midDb = ((min + max) / 2).toFixed(1);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-28 w-full">
      {/* Subtle horizontal gridlines */}
      {[padY, H / 2, H - padY].map((yPos, idx) => (
        <line
          key={idx}
          x1={padLeft}
          y1={yPos}
          x2={W - padRight}
          y2={yPos}
          stroke="rgba(26,29,31,0.08)"
          strokeWidth="1"
        />
      ))}
      <text
        x="4"
        y={padY + 4}
        fill="#717780"
        fontSize="9"
        fontFamily="monospace"
      >
        {max}dB
      </text>
      <text
        x="4"
        y={H / 2 + 3}
        fill="#717780"
        fontSize="9"
        fontFamily="monospace"
      >
        {midDb}
      </text>
      <text
        x="4"
        y={H - padY + 3}
        fill="#717780"
        fontSize="9"
        fontFamily="monospace"
      >
        {min}dB
      </text>

      <polyline
        fill="none"
        stroke="#0F5C7A"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={polyline}
      />
      {coords.map((c, i) => (
        <circle key={i} cx={c.x} cy={c.y} r="2.5" fill="#0F5C7A" />
      ))}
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

  async function submitDecision(decision: "approve" | "reject") {
    if (reason.trim().length < 10) {
      setFeedback("Written reason must be at least 10 characters");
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
        setFeedback(json?.error?.message || "Decision failed");
        return;
      }
      setFeedback(
        `Decision "${decision}" recorded and farmer notified in Urdu (${json.notification?.template_id})`
      );
      setReason("");
      await loadDossier();
    } finally {
      setSubmitting(false);
    }
  }

  async function submitOverride() {
    if (reason.trim().length < 10) {
      setFeedback("Override reason must be at least 10 characters");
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
        setFeedback(json?.error?.message || "Override failed");
        return;
      }
      setFeedback(`Route overridden to ${json.new_route} and logged`);
      setReason("");
      await loadDossier();
    } finally {
      setSubmitting(false);
    }
  }

  async function submitDispatch() {
    if (reason.trim().length < 10) {
      setFeedback("Surveyor dispatch note must be at least 10 characters");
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
        setFeedback(json?.error?.message || "Dispatch failed");
        return;
      }
      setFeedback("Human surveyor dispatched and farmer notified via T-OUT-FIELD");
      setReason("");
      await loadDossier();
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F7F5F0] text-[#1A1D1F]">
        <AppNav />
        <div className="flex items-center justify-center gap-2 p-16 text-sm text-[#717780]">
          <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} />
          <span>Loading claim dossier...</span>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-[#F7F5F0] text-[#1A1D1F]">
        <AppNav />
        <div className="mx-auto max-w-xl p-8">
          <div className="rounded-xl border border-[#B42318]/20 bg-white p-6 space-y-4">
            <div className="flex items-center gap-2 text-sm font-medium text-[#B42318]">
              <AlertCircle className="h-4 w-4" strokeWidth={1.5} />
              <span>{error || "Claim not found"}</span>
            </div>
            <Link
              href="/adjuster"
              className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#0F5C7A] px-4 text-xs font-medium text-white"
            >
              <ArrowLeft className="h-4 w-4" strokeWidth={1.5} />
              <span>Back to adjuster queue</span>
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
    <div className="min-h-screen bg-[#F7F5F0] text-[#1A1D1F]">
      <AppNav />

      <main className="mx-auto max-w-[1440px] px-6 py-6 space-y-5 enter-fade">
        {/* Top Dossier Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#1A1D1F]/10 bg-white px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/adjuster"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#1A1D1F]/12 bg-[#F7F5F0] px-2.5 text-xs font-medium text-[#1A1D1F] transition-colors duration-150 hover:bg-[#EAE6DD]"
            >
              <ArrowLeft className="h-3.5 w-3.5 text-[#525860]" strokeWidth={1.5} />
              <span>Queue</span>
            </Link>
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="font-mono-code tabular text-base font-medium text-[#1A1D1F]">
                  {claim.claim_code}
                </h1>
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F5C7A]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#0F5C7A]" />
                  {claim.route || "unrouted"}
                </span>
                <span className="font-mono-code text-xs text-[#717780]">
                  {claim.status}
                </span>
              </div>
              <div className="text-xs text-[#525860]">
                {claim.name_masked || "Farmer"} ({claim.tenure_type || "owner"}) · Plot{" "}
                <span className="font-mono-code">{claim.plot_code || "N/A"}</span> ·{" "}
                <span className="capitalize">{claim.crop_declared || "N/A"}</span> · Loss{" "}
                <span className="font-mono-code tabular">
                  {claim.loss_date || "Missing"}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex rounded-lg border border-[#1A1D1F]/10 bg-[#F7F5F0] p-0.5">
              <button
                type="button"
                onClick={() => setTab("dossier")}
                className={`h-8 rounded-md px-3 text-xs font-medium transition-colors duration-150 ${
                  tab === "dossier"
                    ? "bg-white text-[#1A1D1F] shadow-xs"
                    : "text-[#525860] hover:text-[#1A1D1F]"
                }`}
              >
                Dossier
              </button>
              <button
                type="button"
                onClick={() => setTab("log")}
                className={`h-8 rounded-md px-3 text-xs font-medium transition-colors duration-150 ${
                  tab === "log"
                    ? "bg-white text-[#1A1D1F] shadow-xs"
                    : "text-[#525860] hover:text-[#1A1D1F]"
                }`}
              >
                Action log{" "}
                <span className="font-mono-code tabular text-[#717780]">
                  ({logEntries.length})
                </span>
              </button>
            </div>
            {dossier && (
              <a
                href={`/api/claims/${claim.id}/dossier.pdf`}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#1A1D1F]/12 bg-white px-3 text-xs font-medium text-[#1A1D1F] transition-colors duration-150 hover:bg-[#F0EDE6]"
              >
                <Download className="h-3.5 w-3.5 text-[#525860]" strokeWidth={1.5} />
                <span>Export PDF</span>
              </a>
            )}
          </div>
        </div>

        {feedback && (
          <div className="rounded-xl border border-[#166534]/20 bg-white px-4 py-3 text-xs font-medium text-[#166534]">
            {feedback}
          </div>
        )}

        {tab === "log" ? (
          <section className="rounded-xl border border-[#1A1D1F]/10 bg-white p-5">
            <div className="mb-4 flex items-center justify-between border-b border-[#1A1D1F]/8 pb-3">
              <div className="flex items-center gap-2 text-sm font-medium text-[#1A1D1F]">
                <Lock className="h-4 w-4 text-[#166534]" strokeWidth={1.5} />
                <span>Append-only hash-chained action log (INV-6)</span>
              </div>
              <span className="text-xs text-[#717780]">
                Update and delete blocked by SQL triggers
              </span>
            </div>
            <div className="space-y-2.5">
              {logEntries.map((entry) => (
                <div
                  key={entry.id}
                  className="rounded-lg border border-[#1A1D1F]/10 bg-[#F7F5F0] p-3.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono-code tabular text-[#717780]">
                        #{entry.id}
                      </span>
                      <span className="rounded bg-white px-2 py-0.5 font-mono-code text-[11px] text-[#0F5C7A] border border-[#1A1D1F]/8">
                        {entry.actor_type}:{entry.actor_id}
                      </span>
                      <span className="font-medium text-[#1A1D1F]">{entry.action}</span>
                    </div>
                    <span className="font-mono-code tabular text-[11px] text-[#717780]">
                      {entry.ts}
                    </span>
                  </div>
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    <pre className="overflow-x-auto rounded border border-[#1A1D1F]/8 bg-white p-2.5 font-mono-code text-[11px] text-[#525860]">
                      in: {JSON.stringify(entry.input)}
                    </pre>
                    <pre className="overflow-x-auto rounded border border-[#1A1D1F]/8 bg-white p-2.5 font-mono-code text-[11px] text-[#525860]">
                      out: {JSON.stringify(entry.output)}
                    </pre>
                  </div>
                  <div className="mt-2 font-mono-code text-[11px] text-[#717780]">
                    prev {entry.prev_hash.slice(0, 14)}… → hash {entry.hash.slice(0, 14)}…
                  </div>
                </div>
              ))}
            </div>
          </section>
        ) : !dossier ? (
          <section className="rounded-xl border border-[#9A5B13]/25 bg-white p-6 text-sm text-[#525860]">
            No complete dossier yet (state: <span className="font-mono-code">{claim.status}</span>).
            This claim is awaiting missing farmer fields or parked after two unanswered requests.
          </section>
        ) : (
          /* One-Screen Dossier: Left / Center / Right */
          <div className="grid gap-5 lg:grid-cols-12">
            {/* LEFT: Plot Map + Radar Slider + Provenance */}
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
                <div className="rounded-xl border border-[#1A1D1F]/10 bg-white p-4 text-xs text-[#525860] space-y-2">
                  <div className="font-medium text-[#1A1D1F]">
                    Radar provenance and known limits
                  </div>
                  <div className="font-mono-code tabular text-[11px] text-[#717780]">
                    Orbit {flood.pre.orbit ?? "—"} {flood.pre.pass ?? ""} · Valid{" "}
                    {(flood.valid_pixel_share * 100).toFixed(0)}% · Gap {flood.gap_days ?? "—"}d
                  </div>
                  <ul className="list-disc space-y-1 pl-4 leading-relaxed">
                    {flood.limitations.map((lim, i) => (
                      <li key={i}>{lim}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* CENTER: Numbers + VH Chart + Cited Summary + Photo Cards */}
            <div className="space-y-4 lg:col-span-4">
              {/* Compact Numbers Row */}
              <div className="grid grid-cols-2 divide-x divide-[#1A1D1F]/8 rounded-xl border border-[#1A1D1F]/10 bg-white">
                <div className="p-4">
                  <div className="text-xs text-[#717780]">Flooded area</div>
                  <div className="mt-1 font-mono-code tabular text-[28px] font-medium leading-none text-[#0F5C7A]">
                    {flood ? `${flood.flooded_pct.toFixed(1)}%` : "—"}
                  </div>
                  <div className="mt-1.5 font-mono-code tabular text-xs text-[#525860]">
                    {flood
                      ? `${flood.flooded_ha.toFixed(2)} ha of ${claim.area_ha ?? "—"} ha`
                      : ""}
                  </div>
                </div>
                <div className="p-4">
                  <div className="text-xs text-[#717780]">Radar confidence</div>
                  <div className="mt-1 text-[28px] font-medium capitalize leading-none text-[#1A1D1F]">
                    {flood?.confidence ?? "—"}
                  </div>
                  <div className="mt-1.5 text-xs text-[#525860]">
                    Cultivation:{" "}
                    <span className="font-medium text-[#1A1D1F]">
                      {cult?.status ?? "not_assessed"}
                    </span>
                  </div>
                </div>
              </div>

              {/* VH Vegetation Curve */}
              {cult && (
                <div className="rounded-xl border border-[#1A1D1F]/10 bg-white p-4 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-sm font-medium text-[#1A1D1F]">
                      Pre-loss VH vegetation (90 days)
                    </span>
                    <span className="font-mono-code tabular text-[#0F5C7A]">
                      +{cult.amplitude_db} dB range
                    </span>
                  </div>
                  <CultivationChart series={cult.vh_series} />
                </div>
              )}

              {/* Evidence-Cited Summary */}
              <div className="rounded-xl border border-[#1A1D1F]/10 bg-white p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-[#1A1D1F]">
                    Evidence-cited summary
                  </span>
                  <span className="font-mono-code text-[11px] text-[#717780]">
                    INV-5 enforced
                  </span>
                </div>
                <div className="divide-y divide-[#1A1D1F]/8">
                  {dossier.narrative.map((n, i) => (
                    <div key={i} className="py-2.5 first:pt-0 last:pb-0 text-xs leading-relaxed text-[#1A1D1F]">
                      <p>{n.sentence}</p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        {n.model_generated && (
                          <span className="rounded bg-[#F0EDE6] px-1.5 py-0.5 font-mono-code text-[10px] text-[#525860]">
                            Model-generated
                          </span>
                        )}
                        {n.evidence_refs.map((ref) => (
                          <span
                            key={ref}
                            className="rounded border border-[#1A1D1F]/10 bg-[#F7F5F0] px-1.5 py-0.5 font-mono-code text-[10px] text-[#0F5C7A]"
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
              <div className="rounded-xl border border-[#1A1D1F]/10 bg-white p-4 space-y-3">
                <div className="text-sm font-medium text-[#1A1D1F]">
                  Field photos{" "}
                  <span className="font-mono-code tabular text-xs text-[#717780]">
                    ({dossier.photos?.photos.length ?? 0})
                  </span>
                </div>
                {(dossier.photos?.photos.length ?? 0) === 0 ? (
                  <p className="text-xs text-[#717780]">No field photos attached</p>
                ) : (
                  <div className="space-y-2.5">
                    {dossier.photos?.photos.map((p) => {
                      const evAsset = evidence.find((e) => e.id === p.evidence_id);
                      return (
                        <div
                          key={p.evidence_id}
                          className="rounded-lg border border-[#1A1D1F]/10 bg-[#F7F5F0] p-3 text-xs space-y-2"
                        >
                          <div className="flex gap-3">
                            {evAsset && (
                              <img
                                src={evAsset.url}
                                alt="Field evidence"
                                className="h-16 w-20 rounded border border-[#1A1D1F]/10 object-cover"
                              />
                            )}
                            <div className="flex-1 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono-code text-[11px] font-medium text-[#1A1D1F]">
                                  {p.evidence_id}
                                </span>
                                <span
                                  className={`font-mono-code tabular text-[11px] font-medium ${
                                    p.distance_band === "ok"
                                      ? "text-[#166534]"
                                      : p.distance_band === "warn"
                                        ? "text-[#9A5B13]"
                                        : "text-[#B42318]"
                                  }`}
                                >
                                  {p.distance_m !== null
                                    ? `${p.distance_m} m (${p.distance_band})`
                                    : "GPS unknown"}
                                </span>
                                {p.dup_scope !== "none" && (
                                  <span className="rounded bg-[#B42318] px-1.5 py-0.5 font-mono-code text-[10px] font-medium text-white">
                                    Duplicate: {p.dup_scope}
                                  </span>
                                )}
                              </div>
                              <div className="font-mono-code tabular text-[11px] text-[#717780]">
                                EXIF time: {p.taken_at ? p.taken_at.slice(0, 16) : "Stripped"}
                              </div>
                              {p.vlm && (
                                <div className="text-[12px] leading-relaxed text-[#525860]">
                                  <span className="mr-1.5 rounded bg-white px-1.5 py-0.5 font-mono-code text-[10px] text-[#525860] border border-[#1A1D1F]/10">
                                    Model-generated
                                  </span>
                                  {p.vlm.description}
                                  {p.vlm.text_in_image && (
                                    <div className="mt-1.5 rounded border border-[#B42318]/20 bg-white px-2 py-1 font-mono-code text-[11px] text-[#B42318]">
                                      Text-in-image quarantined: &ldquo;{p.vlm.text_in_image}&rdquo;
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* RIGHT: Policy + Fraud + Conflicts + Human Decision */}
            <div className="space-y-4 lg:col-span-4">
              {/* Policy & Payout Range */}
              <div className="rounded-xl border border-[#1A1D1F]/10 bg-white p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-[#1A1D1F]">
                    Policy and indicative payout
                  </span>
                  <span
                    className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                      policy?.eligible ? "text-[#166534]" : "text-[#B42318]"
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        policy?.eligible ? "bg-[#166534]" : "bg-[#B42318]"
                      }`}
                    />
                    {policy?.eligible ? "Eligible" : "Ineligible"}
                  </span>
                </div>
                <div className="font-mono-code tabular text-2xl font-medium text-[#1A1D1F]">
                  PKR {(policy?.payout_range.low ?? 0).toLocaleString("en-US")} –{" "}
                  {(policy?.payout_range.high ?? 0).toLocaleString("en-US")}
                </div>
                <div className="font-mono-code tabular text-[11px] text-[#717780]">
                  Indicative demo range · Sum insured PKR{" "}
                  {(policy?.sum_insured ?? 0).toLocaleString("en-US")} · Deductible{" "}
                  {((policy?.deductible_pct ?? 0) * 100).toFixed(0)}%
                </div>
                {policy?.reasons.map((r, i) => (
                  <div key={i} className="text-xs leading-relaxed text-[#525860]">
                    {r}
                  </div>
                ))}
                {policy?.flags.map((f, i) => (
                  <div
                    key={i}
                    className="rounded border-l-2 border-[#9A5B13] bg-[#F7F5F0] px-2.5 py-1.5 text-xs text-[#525860]"
                  >
                    {f}
                  </div>
                ))}
              </div>

              {/* Fraud Score */}
              <div className="rounded-xl border border-[#1A1D1F]/10 bg-white p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-[#1A1D1F]">
                    Fraud assessment
                  </span>
                  <span className="font-mono-code tabular text-base font-medium text-[#1A1D1F]">
                    {fraud?.score ?? 0} / 100
                  </span>
                </div>
                {(fraud?.reasons.length ?? 0) === 0 ? (
                  <div className="text-xs text-[#166534]">
                    No fraud rules triggered
                  </div>
                ) : (
                  <div className="divide-y divide-[#1A1D1F]/8">
                    {fraud?.reasons.map((r, idx) => (
                      <div key={idx} className="py-2 first:pt-0 last:pb-0 text-xs">
                        <div className="flex justify-between font-mono-code font-medium text-[#B42318]">
                          <span>Rule {r.rule_id}</span>
                          <span className="tabular">+{r.points}</span>
                        </div>
                        <div className="mt-0.5 text-[#525860]">{r.text}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Conflicts */}
              <div className="rounded-xl border border-[#1A1D1F]/10 bg-white p-4 space-y-2.5">
                <div className="text-sm font-medium text-[#1A1D1F]">
                  Evidence conflicts{" "}
                  <span className="font-mono-code tabular text-xs text-[#717780]">
                    ({dossier.conflicts.length})
                  </span>
                </div>
                {dossier.conflicts.length === 0 ? (
                  <div className="text-xs text-[#717780]">
                    No conflicts across evidence sources
                  </div>
                ) : (
                  <div className="space-y-2">
                    {dossier.conflicts.map((c) => (
                      <div
                        key={c.conflict_id}
                        className="rounded-lg border-l-2 border-[#B42318] bg-[#F7F5F0] p-3 text-xs"
                      >
                        <div className="flex items-center gap-1.5 font-medium text-[#1A1D1F]">
                          <AlertTriangle
                            className="h-3.5 w-3.5 text-[#B42318]"
                            strokeWidth={1.5}
                          />
                          <span>
                            {c.conflict_id} ({c.severity}): {c.title}
                          </span>
                        </div>
                        <p className="mt-1 leading-relaxed text-[#525860]">{c.detail}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Human Decision Panel */}
              <div className="rounded-xl border border-[#1A1D1F]/15 bg-white p-4 space-y-3">
                <div className="flex items-center gap-2 text-sm font-medium text-[#1A1D1F]">
                  <FileCheck2 className="h-4 w-4 text-[#0F5C7A]" strokeWidth={1.5} />
                  <span>Human decision</span>
                </div>

                {decisions.length > 0 && (
                  <div className="space-y-2">
                    {decisions.map((dec) => (
                      <div
                        key={dec.id}
                        className="rounded-lg border border-[#1A1D1F]/10 bg-[#F7F5F0] p-2.5 text-xs"
                      >
                        <div className="font-medium capitalize text-[#1A1D1F]">
                          {dec.decision} by {dec.adjuster_name}
                        </div>
                        <div className="mt-0.5 text-[#525860]">{dec.reason}</div>
                      </div>
                    ))}
                  </div>
                )}

                <textarea
                  rows={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Write decision reason (10+ characters)"
                  className="w-full rounded-lg border border-[#1A1D1F]/15 bg-[#F7F5F0] p-2.5 text-xs text-[#1A1D1F] placeholder:text-[#717780]"
                />

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={submitting || claim.status === "CLOSED"}
                    onClick={() => submitDecision("approve")}
                    className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-[#0F5C7A] text-xs font-medium text-white transition-colors duration-150 hover:bg-[#0B4A63] disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-4 w-4" strokeWidth={1.5} />
                    <span>Approve and notify</span>
                  </button>
                  <button
                    type="button"
                    disabled={submitting || claim.status === "CLOSED"}
                    onClick={() => submitDecision("reject")}
                    className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-[#B42318]/40 bg-white text-xs font-medium text-[#B42318] transition-colors duration-150 hover:bg-[#B42318]/5 disabled:opacity-50"
                  >
                    <XCircle className="h-4 w-4" strokeWidth={1.5} />
                    <span>Reject and notify</span>
                  </button>
                </div>

                <div className="flex gap-2 pt-1">
                  <select
                    value={overrideRoute}
                    onChange={(e) => setOverrideRoute(e.target.value)}
                    className="h-9 flex-1 rounded-lg border border-[#1A1D1F]/15 bg-[#F7F5F0] px-2.5 text-xs text-[#1A1D1F]"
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
                    className="h-9 rounded-lg border border-[#1A1D1F]/12 bg-[#F7F5F0] px-3 text-xs font-medium text-[#1A1D1F] transition-colors duration-150 hover:bg-[#EAE6DD]"
                  >
                    Override route
                  </button>
                </div>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={submitDispatch}
                  className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg border border-[#1A1D1F]/12 bg-white text-xs font-medium text-[#1A1D1F] transition-colors duration-150 hover:bg-[#F0EDE6]"
                >
                  <Send className="h-3.5 w-3.5 text-[#525860]" strokeWidth={1.5} />
                  <MapPin className="h-3.5 w-3.5 text-[#525860]" strokeWidth={1.5} />
                  <span>Dispatch field surveyor</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
