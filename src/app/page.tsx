"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { MotionConfig } from "motion/react";
import {
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  MessageSquareHeart,
  MoveHorizontal,
  Satellite,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { TimelineAnimation } from "@/components/ui/timeline-animation";
import { useMediaQuery } from "@/hooks/use-media-query";
import MotionDrawer from "@/components/ui/motion-drawer";

const HOW_IT_WORKS = [
  {
    step: "01",
    title: "Share what happened",
    desc: "Speak in Urdu, send a short message, or add farm photos right from your phone.",
    icon: MessageSquareHeart,
  },
  {
    step: "02",
    title: "We check farm pictures",
    desc: "Space photos show green crops before the rain and flood water after the storm.",
    icon: Satellite,
  },
  {
    step: "03",
    title: "Staff approve payment",
    desc: "A real person checks the report and sends the update straight back in Urdu.",
    icon: UserCheck,
  },
] as const;

export default function HomePage() {
  const timelineRef = useRef<HTMLDivElement>(null);
  const isMobile = useMediaQuery("(max-width: 768px)");

  const [sliderPos, setSliderPos] = useState(52);
  const [claimsCount, setClaimsCount] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/health")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && typeof d?.claims_count === "number") {
          setClaimsCount(d.claims_count);
        }
      })
      .catch(() => {
        // Optional live counter on landing page
      });
    return () => {
      active = false;
    };
  }, []);

  const beforeImg = "/demo/flood-before.svg";
  const afterImg = "/demo/flood-after.svg";

  return (
    <MotionConfig reducedMotion="user">
      <div
        ref={timelineRef}
        className="relative flex min-h-screen flex-col items-center overflow-hidden bg-[#f7f9fc] text-[#1e293b]"
      >
        {/* Subtle atmospheric blue texture layer */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0 opacity-60"
          style={{
            backgroundImage:
              "radial-gradient(circle at 82% 16%, rgba(147, 197, 253, 0.36), transparent 44%), radial-gradient(circle at 18% 72%, rgba(191, 219, 254, 0.32), transparent 48%), linear-gradient(to right, rgba(148, 163, 184, 0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(148, 163, 184, 0.06) 1px, transparent 1px)",
            backgroundSize: "100% 100%, 100% 100%, 56px 56px, 56px 56px",
          }}
        />

        {/* Audited top-left blurred diagonal blue SVG rays from hero-financial */}
        <svg
          width="358"
          height="483"
          viewBox="0 0 358 483"
          className="pointer-events-none absolute top-0 left-0 z-[1]"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <g filter="url(#filter0_f_hf_landing)">
            <rect
              x="-86.9961"
              y="-33.114"
              width="72"
              height="541"
              rx="36"
              transform="rotate(-30.8182 -86.9961 -33.114)"
              fill="url(#paint0_linear_hf_landing)"
            />
          </g>
          <g filter="url(#filter1_f_hf_landing)">
            <rect
              x="-17"
              y="-135.113"
              width="50.0937"
              height="541"
              rx="25.0469"
              transform="rotate(-30.8182 -17 -135.113)"
              fill="url(#paint1_linear_hf_landing)"
            />
          </g>
          <defs>
            <filter
              id="filter0_f_hf_landing"
              x="-137.641"
              y="-120.646"
              width="440.285"
              height="602.787"
              filterUnits="userSpaceOnUse"
              colorInterpolationFilters="sRGB"
            >
              <feFlood floodOpacity="0" result="BackgroundImageFix" />
              <feBlend
                mode="normal"
                in="SourceGraphic"
                in2="BackgroundImageFix"
                result="shape"
              />
              <feGaussianBlur
                stdDeviation="32"
                result="effect1_foregroundBlur_hf"
              />
            </filter>
            <filter
              id="filter1_f_hf_landing"
              x="-71.707"
              y="-215.486"
              width="429.598"
              height="599.69"
              filterUnits="userSpaceOnUse"
              colorInterpolationFilters="sRGB"
            >
              <feFlood floodOpacity="0" result="BackgroundImageFix" />
              <feBlend
                mode="normal"
                in="SourceGraphic"
                in2="BackgroundImageFix"
                result="shape"
              />
              <feGaussianBlur
                stdDeviation="32"
                result="effect1_foregroundBlur_hf2"
              />
            </filter>
            <linearGradient
              id="paint0_linear_hf_landing"
              x1="-50.9961"
              y1="-33.114"
              x2="-50.9961"
              y2="507.886"
              gradientUnits="userSpaceOnUse"
            >
              <stop stopColor="#91bbfb" />
              <stop offset="1" stopColor="#E6F1FF" />
            </linearGradient>
            <linearGradient
              id="paint1_linear_hf_landing"
              x1="8.04686"
              y1="-135.113"
              x2="8.04686"
              y2="405.887"
              gradientUnits="userSpaceOnUse"
            >
              <stop stopColor="#8dbafd" />
              <stop offset="1" stopColor="#c1d9f8" />
            </linearGradient>
          </defs>
        </svg>

        {/* Soft Blue Corner & Horizon Glow */}
        <TimelineAnimation
          timelineRef={timelineRef}
          animationNum={1}
          className="pointer-events-none absolute top-0 left-0 h-[620px] w-full bg-gradient-to-b from-blue-50 via-blue-100/80 to-transparent"
        />

        {/* Mobile Header with MotionDrawer */}
        {isMobile && (
          <div className="relative z-20 flex w-full items-center justify-between gap-4 px-5 pt-4">
            <MotionDrawer
              direction="left"
              width={290}
              backgroundColor="#ffffff"
              clsBtnClassName="bg-neutral-900 text-white rounded-full"
              contentClassName="bg-white border-r border-neutral-200 text-slate-900"
              btnClassName="bg-white text-slate-900 relative w-fit p-2.5 left-0 top-0 rounded-full shadow-xs border border-neutral-200"
            >
              <nav className="space-y-3 text-sm font-semibold text-slate-700">
                <div className="mb-4 flex items-center gap-2.5 text-slate-900">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-900 text-white">
                    <Satellite className="h-4 w-4" strokeWidth={1.85} />
                  </span>
                  <span className="text-base font-bold tracking-tight">
                    Flood Claim Agent
                  </span>
                </div>
                <Link
                  href="/"
                  className="block rounded-lg p-2.5 hover:bg-blue-50 hover:text-blue-700"
                >
                  Home
                </Link>
                <Link
                  href="/farmer"
                  className="block rounded-lg p-2.5 hover:bg-blue-50 hover:text-blue-700"
                >
                  Farmer Portal
                </Link>
                <Link
                  href="/adjuster"
                  className="block rounded-lg p-2.5 hover:bg-blue-50 hover:text-blue-700"
                >
                  Staff Review
                </Link>
                <Link
                  href="/governance"
                  className="block rounded-lg p-2.5 hover:bg-blue-50 hover:text-blue-700"
                >
                  Trust &amp; Safety
                </Link>
              </nav>
            </MotionDrawer>

            <Link
              href="/farmer"
              className="relative z-10 flex items-center gap-1 rounded-xl bg-neutral-900 px-3.5 py-2.5 text-sm font-bold text-white shadow-[inset_2px_2px_5px_0px_rgba(0,0,0,0.5),inset_-2px_-2px_6px_1px_rgba(80,78,78,0.5)] transition hover:bg-black"
            >
              <span>File Claim</span>
              <ChevronRight size={18} />
            </Link>
          </div>
        )}

        {/* Desktop Glass Pill Header */}
        {!isMobile && (
          <header className="relative z-20 mx-auto mt-4 w-full max-w-7xl px-4">
            <TimelineAnimation
              animationNum={0}
              timelineRef={timelineRef}
              className="flex items-center justify-between rounded-xl border border-white bg-white/80 p-2 pl-3.5 shadow-sm backdrop-blur-xl"
            >
              <Link href="/" className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white shadow-sm">
                  <Satellite className="h-4.5 w-4.5" strokeWidth={1.85} />
                </span>
                <span className="text-xl font-bold tracking-tight text-slate-900">
                  Flood Claim Agent
                </span>
              </Link>

              <nav className="hidden items-center gap-8 text-sm font-semibold text-neutral-500 md:flex">
                <Link href="/" className="text-slate-900 transition hover:text-[#3b82f6]">
                  Home
                </Link>
                <Link
                  href="/farmer"
                  className="transition hover:text-[#3b82f6]"
                >
                  Farmer Portal
                </Link>
                <Link
                  href="/adjuster"
                  className="transition hover:text-[#3b82f6]"
                >
                  Staff Review
                </Link>
                <Link
                  href="/governance"
                  className="transition hover:text-[#3b82f6]"
                >
                  Trust &amp; Safety
                </Link>
              </nav>

              <Link
                href="/adjuster"
                className="flex items-center gap-1 rounded-xl bg-neutral-900 px-4 py-2.5 text-sm font-bold text-white shadow-[inset_2px_2px_5px_0px_rgba(0,0,0,0.5),inset_-2px_-2px_6px_1px_rgba(80,78,78,0.5)] transition hover:bg-black"
              >
                <span>Staff Login</span>
                <ChevronRight size={18} />
              </Link>
            </TimelineAnimation>
          </header>
        )}

        {/* Hero Section */}
        <section className="relative z-10 mx-auto flex max-w-6xl flex-col items-center gap-6 px-4 pt-14 pb-10 text-center sm:pt-20">
          <TimelineAnimation
            animationNum={1}
            timelineRef={timelineRef}
            className="inline-flex w-fit items-center gap-2 rounded-full border-2 border-white bg-white px-2 py-1 text-black shadow-lg shadow-blue-500/20"
          >
            <span className="rounded-full bg-gradient-to-br from-blue-500 to-blue-300 px-2.5 py-0.5 text-xs font-medium uppercase tracking-widest text-white">
              Live
            </span>
            <span className="pr-1.5 text-xs font-semibold text-slate-700 sm:text-sm">
              Simple flood claim help for farmers
            </span>
          </TimelineAnimation>

          <TimelineAnimation
            as="h1"
            animationNum={2}
            timelineRef={timelineRef}
            className="max-w-5xl text-5xl font-medium leading-[1.06] tracking-tight text-neutral-900 sm:text-6xl md:text-7xl"
          >
            Fast flood checks{" "}
            <span className="text-blue-600">from space.</span>
          </TimelineAnimation>

          <TimelineAnimation
            as="p"
            animationNum={3}
            timelineRef={timelineRef}
            className="mx-auto max-w-2xl px-2 text-base font-medium leading-relaxed text-neutral-500 sm:text-xl"
          >
            Farmers report flooded crops in Urdu by voice or chat. We check
            before-and-after farm pictures from space so claims get approved much
            faster.
          </TimelineAnimation>

          <div className="flex flex-wrap justify-center gap-3.5 pt-1">
            <TimelineAnimation animationNum={4} timelineRef={timelineRef}>
              <Link
                href="/farmer"
                className="inline-flex items-center gap-2 rounded-xl border border-blue-400 bg-gradient-to-br from-blue-600 via-blue-500 to-blue-400 px-6 py-3 text-base font-semibold text-white shadow-md shadow-blue-500/20 transition hover:brightness-105 sm:text-lg"
              >
                <span>Report Flood Damage</span>
                <ArrowRight className="h-4 w-4" strokeWidth={2.2} />
              </Link>
            </TimelineAnimation>

            <TimelineAnimation animationNum={5} timelineRef={timelineRef}>
              <Link
                href="/adjuster"
                className="inline-flex items-center gap-2 rounded-xl border border-neutral-300 bg-gradient-to-br from-neutral-50 via-neutral-100 to-neutral-200 px-6 py-3 text-base font-semibold text-slate-900 shadow-sm transition hover:bg-neutral-200 sm:text-lg"
              >
                <span>Review Claims (Staff)</span>
              </Link>
            </TimelineAnimation>
          </div>
        </section>

        {/* Signature Financial Glow Interactive Flood Comparison Frame */}
        <section className="relative z-10 mx-auto w-full max-w-6xl px-4 pb-16">
          <TimelineAnimation
            animationNum={6}
            timelineRef={timelineRef}
            className="rounded-2xl border border-white bg-white/65 p-3 shadow-[0_28px_80px_-20px_rgba(59,130,246,0.22)] backdrop-blur-lg sm:p-5"
          >
            <div className="rounded-xl border border-slate-200/80 bg-white/90 p-3.5 shadow-sm sm:p-5">
              {/* Simple Header Bar Above Slider */}
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700 ring-1 ring-blue-200/80">
                    <span className="h-2 w-2 rounded-full bg-blue-500" />
                    Example Farm · Rice Field
                  </span>
                  <span className="text-xs font-semibold text-slate-500 sm:text-sm">
                    Drag the slider left or right to compare before and after the flood
                  </span>
                </div>

                {/* Simple Comparison Preset Buttons */}
                <div className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100/90 p-1 text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => setSliderPos(92)}
                    className={`rounded-full px-3 py-1 transition ${
                      sliderPos >= 75
                        ? "bg-white text-slate-900 shadow-xs"
                        : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    Before
                  </button>
                  <button
                    type="button"
                    onClick={() => setSliderPos(50)}
                    className={`rounded-full px-3 py-1 transition ${
                      sliderPos > 25 && sliderPos < 75
                        ? "bg-white text-slate-900 shadow-xs"
                        : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    Split
                  </button>
                  <button
                    type="button"
                    onClick={() => setSliderPos(8)}
                    className={`rounded-full px-3 py-1 transition ${
                      sliderPos <= 25
                        ? "bg-white text-slate-900 shadow-xs"
                        : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    After
                  </button>
                </div>
              </div>

              {/* Interactive Before & After Flood Comparison Slider */}
              <div className="relative aspect-[16/9] w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-900 select-none">
                {/* Right Side: After Flood */}
                <img
                  src={afterImg}
                  alt="Sample farm parcel after monsoon flooding"
                  className="block h-full w-full object-cover"
                />

                {/* Left Side (Clipped): Before Flood */}
                <div
                  className="absolute inset-0 overflow-hidden"
                  style={{ clipPath: `inset(0 ${100 - sliderPos}% 0 0)` }}
                >
                  <img
                    src={beforeImg}
                    alt="Sample farm parcel healthy crops before monsoon flood"
                    className="block h-full w-full object-cover"
                  />
                </div>

                {/* Readable Floating Labels */}
                <div className="pointer-events-none absolute top-3 left-3 z-10 inline-flex items-center gap-1.5 rounded-full border border-white/35 bg-slate-900/75 px-3 py-1 text-xs font-semibold text-white backdrop-blur-md">
                  <span className="h-2 w-2 rounded-full bg-emerald-400" />
                  <span>Before Flood (Aug 14)</span>
                </div>

                <div className="pointer-events-none absolute top-3 right-3 z-10 inline-flex items-center gap-1.5 rounded-full border border-blue-300/40 bg-slate-900/80 px-3 py-1 text-xs font-semibold text-blue-100 backdrop-blur-md">
                  <span className="h-2 w-2 rounded-full bg-sky-400" />
                  <span>After Flood (Aug 20 · Underwater)</span>
                </div>

                {/* Vertical Divider + Circular Tactile Handle */}
                <div
                  className="pointer-events-none absolute top-0 bottom-0 z-10 w-0.5 bg-white shadow-[0_0_14px_rgba(255,255,255,0.9)]"
                  style={{ left: `${sliderPos}%` }}
                >
                  <div className="absolute top-1/2 -left-5 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white bg-slate-900/85 text-white shadow-lg backdrop-blur-md">
                    <MoveHorizontal className="h-4.5 w-4.5 text-blue-200" />
                  </div>
                </div>

                <input
                  type="range"
                  min={0}
                  max={100}
                  value={sliderPos}
                  onChange={(e) => setSliderPos(Number(e.target.value))}
                  aria-label="Drag slider to compare farm field before and after flooding"
                  className="absolute inset-0 z-20 h-full w-full cursor-ew-resize opacity-0"
                />
              </div>

              {/* Quick Preset Bar + 3 Friendly Takeaways */}
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-slate-200/80 bg-[#f7f9fc] p-3.5">
                  <div className="text-xs font-semibold text-slate-500">
                    Water on Farm
                  </div>
                  <div className="mt-1 text-lg font-bold tracking-tight text-slate-900">
                    Mostly underwater
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Healthy green crop seen before the storm
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200/80 bg-[#f7f9fc] p-3.5">
                  <div className="text-xs font-semibold text-slate-500">
                    Review Time
                  </div>
                  <div className="mt-1 text-lg font-bold tracking-tight text-slate-900">
                    Just a few minutes
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Much faster than waiting weeks for paperwork
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200/80 bg-[#f7f9fc] p-3.5">
                  <div className="text-xs font-semibold text-slate-500">
                    Who Decides
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 text-lg font-bold tracking-tight text-slate-900">
                    <CheckCircle2 className="h-4.5 w-4.5 text-blue-600" />
                    <span>A Real Person</span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    The system gathers proof — staff approve payment
                  </p>
                </div>
              </div>
            </div>
          </TimelineAnimation>

          {/* 3 Easy Steps Section */}
          <div className="mt-12 space-y-5">
            <div className="text-center">
              <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                How it works in 3 easy steps
              </h2>
              <p className="mt-1.5 text-sm font-medium text-slate-500 sm:text-base">
                Simple for farmers to use, clear for review teams.
              </p>
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              {HOW_IT_WORKS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.step}
                    className="flex flex-col justify-between gap-4 rounded-2xl border border-white bg-white/80 p-6 shadow-sm shadow-blue-500/5 backdrop-blur-xl"
                  >
                    <div className="flex items-center justify-between">
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600 ring-1 ring-blue-100">
                        <Icon className="h-5 w-5" strokeWidth={1.85} />
                      </span>
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-500">
                        Step {item.step}
                      </span>
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-slate-900">
                        {item.title}
                      </h3>
                      <p className="mt-1 text-sm leading-relaxed text-slate-500">
                        {item.desc}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Clean Bottom Trust Callout */}
          <div className="mt-8 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white bg-white/85 p-6 shadow-sm shadow-blue-500/10 backdrop-blur-xl">
            <div className="flex items-start gap-3.5">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 ring-1 ring-blue-100">
                <ShieldCheck className="h-5 w-5" strokeWidth={1.85} />
              </span>
              <div>
                <h3 className="text-base font-bold text-slate-900 sm:text-lg">
                  Fair, private, and checked by real people
                </h3>
                <p className="mt-0.5 text-sm text-slate-500">
                  Farmer names and phone numbers stay private, records stay safe
                  {claimsCount !== null
                    ? `, and ${claimsCount} claims are tracked right now.`
                    : "."}
                </p>
              </div>
            </div>

            <Link
              href="/governance"
              className="flex items-center gap-1.5 rounded-xl bg-neutral-900 px-4 py-2.5 text-sm font-bold text-white shadow-[inset_2px_2px_5px_0px_rgba(0,0,0,0.5),inset_-2px_-2px_6px_1px_rgba(80,78,78,0.5)] transition hover:bg-black"
            >
              <span>How We Keep It Safe</span>
              <ArrowRight className="h-4 w-4" strokeWidth={2} />
            </Link>
          </div>
        </section>
      </div>
    </MotionConfig>
  );
}
