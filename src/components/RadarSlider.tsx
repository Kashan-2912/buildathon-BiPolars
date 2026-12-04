"use client";

import { useState } from "react";
import { Layers, MoveHorizontal, Radar, Sparkles } from "lucide-react";

export interface RadarSliderProps {
  preSrc: string;
  postSrc: string;
  maskSrc: string;
  preDates: string[];
  postDates: string[];
  floodedPct: number;
  confidence: string;
  source: string;
  className?: string;
}

export function RadarSlider({
  preSrc,
  postSrc,
  maskSrc,
  preDates,
  postDates,
  floodedPct,
  confidence,
  source,
  className = "",
}: RadarSliderProps) {
  const [sliderPos, setSliderPos] = useState(50);
  const [showMask, setShowMask] = useState(true);

  const rightImg = showMask ? maskSrc : postSrc;

  return (
    <div
      className={`rounded-[18px] bg-[var(--cb-glass-2)] p-3.5 sm:p-4 text-[var(--cb-text)] shadow-[inset_0_0_0_1px_var(--cb-rim),var(--cb-shadow)] backdrop-blur-md ${className}`}
    >
      {/* Top orbital bar */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="grid h-8 w-8 place-items-center rounded-[10px] bg-[var(--cb-primary-soft)] text-[var(--cb-primary-ink)]">
            <Radar className="h-4 w-4" strokeWidth={1.85} />
          </span>
          <div>
            <div className="text-xs sm:text-sm font-semibold text-[var(--cb-text)] leading-tight">
              Sentinel-1 VV pass comparison
            </div>
            <div className="mt-0.5 flex items-center gap-1.5 font-mono-code tabular text-[11px] text-[var(--cb-faint)]">
              <span>{source}</span>
              <span>·</span>
              <span className="font-medium text-[var(--cb-primary-ink)]">
                {confidence} confidence
              </span>
            </div>
          </div>
        </div>

        {/* Crisp Corbel segmented pill toggles */}
        <div className="inline-flex items-center gap-0.5 rounded-full bg-[var(--cb-well)] p-0.5 shadow-[inset_0_0_0_1px_var(--cb-line)]">
          <button
            type="button"
            onClick={() => setShowMask(true)}
            className={`inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-[11px] font-semibold transition-all duration-150 cursor-pointer ${
              showMask
                ? "bg-[var(--cb-pill)] text-[var(--cb-on-pill)] shadow-sm"
                : "text-[var(--cb-muted)] hover:text-[var(--cb-text)]"
            }`}
          >
            <Layers className="h-3 w-3" strokeWidth={1.85} />
            <span>Water mask</span>
          </button>
          <button
            type="button"
            onClick={() => setShowMask(false)}
            className={`inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-[11px] font-semibold transition-all duration-150 cursor-pointer ${
              !showMask
                ? "bg-[var(--cb-pill)] text-[var(--cb-on-pill)] shadow-sm"
                : "text-[var(--cb-muted)] hover:text-[var(--cb-text)]"
            }`}
          >
            <Sparkles className="h-3 w-3" strokeWidth={1.85} />
            <span>Raw post</span>
          </button>
        </div>
      </div>

      {/* Tight unpadded split radar viewport paired with SAR backscatter & pass telemetry */}
      <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-stretch">
        <div className="relative inline-block max-w-full shrink-0 self-center overflow-hidden rounded-[14px] border border-[var(--cb-line-2)] shadow-[var(--cb-shadow-lift)] select-none">
          <img
            src={rightImg}
            alt="Post-flood Sentinel-1 SAR pass"
            className="block h-auto w-auto max-h-[280px] max-w-full"
          />

          <div
            className="absolute inset-0 overflow-hidden"
            style={{ clipPath: `inset(0 ${100 - sliderPos}% 0 0)` }}
          >
            <img
              src={preSrc}
              alt="Pre-flood Sentinel-1 SAR pass"
              className="h-full w-full object-contain"
            />
          </div>

          {/* Compact corner phase labels tucked over image */}
          <div className="pointer-events-none absolute top-2 left-2 z-10 rounded-full border border-white/15 bg-slate-950/75 px-2 py-0.5 font-mono-code text-[9.5px] font-semibold uppercase tracking-wider text-slate-100 backdrop-blur-md">
            Pre
          </div>
          <div className="pointer-events-none absolute top-2 right-2 z-10 rounded-full border border-teal-300/35 bg-slate-950/75 px-2 py-0.5 font-mono-code text-[9.5px] font-semibold uppercase tracking-wider text-teal-200 backdrop-blur-md">
            {showMask ? "Mask" : "Post"}
          </div>

          {/* Vertical divider + tactile glass drag handle */}
          <div
            className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-gradient-to-b from-sky-200/85 via-white to-teal-200/85 shadow-[0_0_12px_rgba(142,195,234,0.65)]"
            style={{ left: `${sliderPos}%` }}
          >
            <div className="absolute top-1/2 -left-4 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border border-white/45 bg-slate-900/75 text-white shadow-[0_4px_16px_rgba(0,0,0,0.45),0_0_0_2px_rgba(255,255,255,0.2)] backdrop-blur-md">
              <MoveHorizontal className="h-4 w-4 text-sky-200" strokeWidth={1.85} />
            </div>
          </div>

          <input
            aria-label="Before and after radar comparison slider"
            type="range"
            min={0}
            max={100}
            value={sliderPos}
            onChange={(e) => setSliderPos(Number(e.target.value))}
            className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
          />
        </div>

        {/* Companion SAR Telemetry & Signal Key Panel */}
        <div className="cb-well flex min-w-0 flex-1 flex-col justify-between gap-3 rounded-[14px] border border-[var(--cb-line)] p-3.5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--cb-faint)]">
                SAR water signal
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--cb-up-soft)] px-2.5 py-0.5 font-mono-code tabular text-[11px] font-bold text-[var(--cb-up)]">
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--cb-up)]" />
                {floodedPct.toFixed(1)}% flooded
              </span>
            </div>

            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--cb-glass)]">
              <div
                className="h-full rounded-full bg-[var(--cb-up)] transition-all duration-300"
                style={{ width: `${Math.min(100, Math.max(4, floodedPct))}%` }}
              />
            </div>
          </div>

          <div className="space-y-2 border-y border-[var(--cb-line)] py-2.5 text-[11px]">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 font-medium text-[var(--cb-text)]">
                <span className="h-2.5 w-2.5 rounded-[3px] bg-sky-500 ring-1 ring-sky-300/60" />
                Cyan flood mask
              </span>
              <span className="text-[var(--cb-faint)]">Detected water</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 font-medium text-[var(--cb-text)]">
                <span className="h-2.5 w-2.5 rounded-[3px] bg-slate-800 ring-1 ring-white/15" />
                Dark VV pixels
              </span>
              <span className="text-[var(--cb-faint)]">Calm open water</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 font-medium text-[var(--cb-text)]">
                <span className="h-2.5 w-2.5 rounded-[3px] bg-amber-400/90 ring-1 ring-amber-200/60" />
                Gold parcel box
              </span>
              <span className="text-[var(--cb-faint)]">Plot boundary</span>
            </div>
          </div>

          <div className="space-y-1.5 text-[11px]">
            <div className="flex items-center justify-between gap-2 font-mono-code tabular">
              <span className="text-[var(--cb-faint)]">Pre pass</span>
              <span className="truncate font-semibold text-[var(--cb-text)]">
                {preDates.join(", ") || "N/A"}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 font-mono-code tabular">
              <span className="text-[var(--cb-faint)]">Post pass</span>
              <span className="truncate font-semibold text-[var(--cb-text)]">
                {postDates.join(", ") || "N/A"}
              </span>
            </div>
            <p className="pt-0.5 text-[10.5px] text-[var(--cb-faint)]">
              Drag the divider across the radar frame to compare pre-flood and{" "}
              {showMask ? "detected flood mask" : "raw post-flood"} passes.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
