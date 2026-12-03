"use client";

import { useState } from "react";
import { Layers, MoveHorizontal } from "lucide-react";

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
    <div className="rounded-xl border border-[#1A1D1F]/10 bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-[#1A1D1F]">
            Sentinel-1 VV pass comparison
          </span>
          <span className="font-mono-code tabular text-xs text-[#717780]">
            {source} · {confidence}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setShowMask((v) => !v)}
          className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors duration-150 ${
            showMask
              ? "border-[#0F5C7A]/30 bg-[#0F5C7A]/8 text-[#0F5C7A]"
              : "border-[#1A1D1F]/12 bg-[#F7F5F0] text-[#525860] hover:text-[#1A1D1F]"
          }`}
        >
          <Layers className="h-3.5 w-3.5" strokeWidth={1.5} />
          <span>{showMask ? "Water mask on" : "Raw post pass"}</span>
        </button>
      </div>

      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-lg bg-[#12161A] select-none">
        <img
          src={rightImg}
          alt="Post-flood Sentinel-1 SAR pass"
          className="h-full w-full object-cover"
        />

        <div
          className="absolute inset-0 overflow-hidden"
          style={{ clipPath: `inset(0 ${100 - sliderPos}% 0 0)` }}
        >
          <img
            src={preSrc}
            alt="Pre-flood Sentinel-1 SAR pass"
            className="h-full w-full object-cover"
          />
        </div>

        <div
          className="pointer-events-none absolute top-0 bottom-0 w-px bg-white/90"
          style={{ left: `${sliderPos}%` }}
        >
          <div className="absolute top-1/2 -left-3.5 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full border border-[#1A1D1F]/15 bg-white text-[#1A1D1F] shadow-sm">
            <MoveHorizontal className="h-3.5 w-3.5" strokeWidth={1.5} />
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

      <div className="mt-3 flex items-center justify-between text-xs text-[#525860]">
        <span className="font-mono-code tabular">
          Pre {preDates.join(", ") || "N/A"}
        </span>
        <span className="font-mono-code tabular font-medium text-[#0F5C7A]">
          {floodedPct.toFixed(1)}% flooded
        </span>
        <span className="font-mono-code tabular">
          Post {postDates.join(", ") || "N/A"}
        </span>
      </div>
    </div>
  );
}
