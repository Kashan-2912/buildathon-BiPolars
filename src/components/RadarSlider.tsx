"use client";

import { useState } from "react";
import { Layers } from "lucide-react";

interface RadarSliderProps {
  preSrc: string;
  postSrc: string;
  maskSrc: string;
  preDates: string[];
  postDates: string[];
  floodedPct: number;
  confidence: string;
  source: string;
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
}: RadarSliderProps) {
  const [sliderPos, setSliderPos] = useState(50);
  const [showMask, setShowMask] = useState(true);

  const rightImg = showMask ? maskSrc : postSrc;

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
            Sentinel-1 VV Before / After
          </span>
          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-mono-code text-slate-600">
            {source} · {confidence}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setShowMask((v) => !v)}
          className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold transition ${
            showMask
              ? "border-[#0072B2] bg-[#0072B2]/10 text-[#0072B2]"
              : "border-slate-200 bg-slate-50 text-slate-600"
          }`}
        >
          <Layers className="h-3 w-3" />
          {showMask ? "Mask Overlay ON" : "Raw Post SAR"}
        </button>
      </div>

      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-lg bg-slate-900 select-none">
        {/* Base (Right / Post or Mask) */}
        <img
          src={rightImg}
          alt="Post-flood Sentinel-1 SAR"
          className="h-full w-full object-cover"
        />

        {/* Overlay (Left / Pre-flood) clipped by sliderPos */}
        <div
          className="absolute inset-0 overflow-hidden"
          style={{ clipPath: `inset(0 ${100 - sliderPos}% 0 0)` }}
        >
          <img
            src={preSrc}
            alt="Pre-flood Sentinel-1 SAR"
            className="h-full w-full object-cover"
          />
        </div>

        {/* Vertical divider */}
        <div
          className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-amber-400 shadow-[0_0_8px_rgba(0,0,0,0.6)]"
          style={{ left: `${sliderPos}%` }}
        >
          <div className="absolute top-1/2 -left-3 -translate-y-1/2 rounded-full border-2 border-white bg-amber-500 px-1.5 py-0.5 text-[9px] font-bold text-slate-950 shadow">
            ↔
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

      <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
        <span>Pre: {preDates.join(", ") || "N/A"}</span>
        <span className="font-semibold text-[#0072B2]">
          Flooded: {floodedPct.toFixed(1)}%
        </span>
        <span>Post: {postDates.join(", ") || "N/A"}</span>
      </div>
    </div>
  );
}
