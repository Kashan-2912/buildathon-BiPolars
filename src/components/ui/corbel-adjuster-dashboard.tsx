"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";
import Link from "next/link";
import {
  AnimatePresence,
  MotionConfig,
  animate,
  motion,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
  useTransform,
} from "motion/react";
import {
  ArrowRight,
  ArrowUp,
  Check,
  ClipboardList,
  Clock,
  Compass,
  DatabaseZap,
  Download,
  ExternalLink,
  Info,
  LayoutGrid,
  LogOut,
  MapPin,
  Moon,
  Palette,
  Radar,
  RefreshCw,
  Satellite,
  Search,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  X,
} from "lucide-react";
import {
  useCorbelTheme,
  type CorbelPalette,
  type CorbelTheme,
} from "@/components/CorbelThemeProvider";

export interface CorbelAdjusterClaim {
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

export interface CorbelAdjusterDashboardProps {
  user: { id: string; name: string; role: "adjuster" | "admin"; email: string };
  queue: {
    counts: {
      fast_track: number;
      standard: number;
      field_verification: number;
      parked: number;
    };
    total: number;
    claims: CorbelAdjusterClaim[];
  } | null;
  loadingQueue: boolean;
  flags: { agent_enabled: boolean; demo_mode: string; agent_mode: string };
  chainStatus: { valid: boolean; total_entries: number } | null;
  actionMsg: string | null;
  onToggleStopSwitch: () => void;
  onToggleMode: (patch: { demo_mode?: string; agent_mode?: string }) => void;
  onVerifyChain: () => void;
  onReseed: () => void;
  onRefresh: () => void;
  onLogout: () => void;
}

type ViewId = "dashboard" | "queue" | "controls" | "appearance";
type ScopeId = "all" | "pending" | "finalized";
type RouteFilter =
  | "all"
  | "fast_track"
  | "standard"
  | "field_verification"
  | "parked";

const EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];
const IN_OUT: [number, number, number, number] = [0.65, 0, 0.35, 1];
const BACK: [number, number, number, number] = [0.22, 1, 0.36, 1];
const CALM: [number, number, number, number] = [0.22, 1, 0.36, 1];

const ROUTE_LABEL: Record<CorbelAdjusterClaim["route"], string> = {
  fast_track: "Fast-track",
  standard: "Standard review",
  field_verification: "Field verification",
  parked: "Parked",
};

const ROUTE_DOT: Record<CorbelAdjusterClaim["route"], string> = {
  fast_track: "var(--cb-up)",
  standard: "var(--cb-primary)",
  field_verification: "var(--cb-down)",
  parked: "var(--cb-warn)",
};

const PALETTE_OPTS: { id: CorbelPalette; label: string; sw: string[] }[] = [
  { id: "ocean", label: "Ocean", sw: ["#173f5f", "#9fcbef", "#9fdce0", "#8fc6d6"] },
  { id: "sage", label: "Sage", sw: ["#234a3a", "#bfe0c4", "#ece2a8", "#e9c9a7"] },
  { id: "pastel", label: "Pastel", sw: ["#a9d2f1", "#a7e1ca", "#f1e08f", "#f6b4a3"] },
  { id: "mono", label: "Mono", sw: ["#121212", "#ffffff", "#e2e2de", "#a6a6a1"] },
];

const num = (n: number) => Math.round(n).toLocaleString("en-US");
const pctLabel = (n: number, d = 1) => `${n.toFixed(d)}%`;
const fillY = (v: number, max: number) =>
  (1 - Math.min(1, Math.max(0, v) / Math.max(1, max))) * 100;

const initialsOf = (name: string) =>
  name
    .replace(/&/g, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join("") || "ST";

function hueOf(seed: string): number {
  let h = 0;
  for (let i = 0; i < seed.length; i++) {
    h = (h * 31 + seed.charCodeAt(i)) % 360;
  }
  return h;
}

function isFinalizedClaim(c: CorbelAdjusterClaim) {
  return c.status === "CLOSED" || c.status === "DECIDED";
}

function relDate(iso: string | null | undefined) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function Avatar({
  name,
  hue,
  size = 36,
}: {
  name: string;
  hue?: number;
  size?: number;
}) {
  return (
    <span
      className="cb-av"
      style={
        {
          ["--h" as string]: String(hue ?? hueOf(name)),
          width: size,
          height: size,
          fontSize: size <= 28 ? 11 : 12,
        } as CSSProperties
      }
      aria-hidden="true"
    >
      {initialsOf(name)}
    </span>
  );
}

function Count({
  value,
  format,
  duration = 1.1,
  delay = 0,
  className,
}: {
  value: number;
  format: (n: number) => string;
  duration?: number;
  delay?: number;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const mv = useMotionValue(0);
  const text = useTransform(mv, (v) => format(v));
  useEffect(() => {
    if (reduce) {
      mv.set(value);
      return;
    }
    const c = animate(mv, value, { duration, delay, ease: [0.33, 1, 0.68, 1] });
    return () => c.stop();
  }, [value, duration, delay, reduce, mv]);
  return <motion.span className={className}>{text}</motion.span>;
}

function InfoDot({ text }: { text: string }) {
  return (
    <span
      className="cb-faint inline-grid place-items-center rounded-full"
      tabIndex={0}
      role="note"
      aria-label={text}
      title={text}
    >
      <Info size={14} aria-hidden="true" />
    </span>
  );
}

function Segmented<T extends string>({
  items,
  value,
  onChange,
  label,
  small = false,
  tabs = false,
  counts,
}: {
  items: { id: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  small?: boolean;
  tabs?: boolean;
  counts?: Partial<Record<T, number>>;
}) {
  const i = Math.max(
    0,
    items.findIndex((x) => x.id === value)
  );
  const onKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const n = (i + (e.key === "ArrowRight" ? 1 : items.length - 1)) % items.length;
    const next = items[n];
    if (!next) return;
    onChange(next.id);
    const btn = e.currentTarget.querySelectorAll("button")[n];
    btn?.focus();
  };
  return (
    <div
      role={tabs ? "tablist" : "group"}
      aria-label={label}
      onKeyDown={onKey}
      className="cb-well relative inline-grid auto-cols-fr grid-flow-col rounded-full p-[3px]"
    >
      <span
        className="pointer-events-none absolute inset-y-[3px] left-[3px]"
        style={{ width: `calc((100% - 6px) / ${Math.max(1, items.length)})` }}
        aria-hidden="true"
      >
        <motion.span
          className="block h-full rounded-full bg-[var(--cb-glass-3)] shadow-[0_2px_8px_rgba(20,40,56,.1)] [.cb[data-theme=dark]_&]:bg-white/15"
          initial={false}
          animate={{ x: `${i * 100}%` }}
          transition={{ duration: 0.5, ease: EXPO }}
        />
      </span>
      {items.map((it) => {
        const on = it.id === value;
        const n = counts?.[it.id];
        return (
          <button
            key={it.id}
            type="button"
            role={tabs ? "tab" : undefined}
            aria-selected={tabs ? on : undefined}
            aria-pressed={tabs ? undefined : on}
            tabIndex={tabs && !on ? -1 : 0}
            onClick={() => onChange(it.id)}
            className={`relative z-[1] inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full font-semibold transition-colors ${
              small ? "h-7 px-[11px] text-xs" : "h-8 px-3.5 text-[12.5px]"
            } ${on ? "" : "cb-muted hover:text-[var(--cb-text)]"}`}
          >
            {it.label}
            {n !== undefined && (
              <span
                className={`min-w-5 rounded-full px-1.5 text-center text-[11px] font-semibold leading-[18px] transition-colors ${
                  on
                    ? "bg-[var(--cb-primary-soft)] text-[var(--cb-primary-ink)]"
                    : "cb-well cb-faint"
                }`}
              >
                {n}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

interface PillItem<T extends string> {
  id: T;
  label: string;
  count?: number;
}

function PillTabs<T extends string>({
  items,
  value,
  onSelect,
  label,
}: {
  items: PillItem<T>[];
  value: T;
  onSelect: (v: T) => void;
  label: string;
}) {
  const track = useRef<HTMLDivElement>(null);
  const l = useMotionValue(0);
  const r = useMotionValue(0);
  const t = useMotionValue(0);
  const b = useMotionValue(0);
  const op = useMotionValue(0);
  const clip = useTransform(
    [l, r, t, b],
    ([a, c, d, e]) => `inset(${d}px ${c}px ${e}px ${a}px round 999px)`
  );
  const prev = useRef<[number, number] | null>(null);
  const reduce = useReducedMotion();

  const place = useCallback(
    (animated: boolean) => {
      const box = track.current;
      if (!box) return;
      const el = box.querySelector<HTMLElement>(`[data-tab="${value}"]`);
      if (!el || !el.offsetWidth) {
        animate(op, 0, { duration: 0.2 });
        prev.current = null;
        return;
      }
      const W = box.scrollWidth;
      const H = box.offsetHeight;
      const L0 = el.offsetLeft;
      const R0 = W - (el.offsetLeft + el.offsetWidth);
      t.set(el.offsetTop);
      b.set(H - (el.offsetTop + el.offsetHeight));
      const p = prev.current;
      prev.current = [L0, R0];
      if (!animated || reduce || !p) {
        l.set(L0);
        r.set(R0);
        animate(op, 1, { duration: p || !animated ? 0 : 0.25 });
        return;
      }
      animate(op, 1, { duration: 0.2 });
      const right = L0 > p[0];
      animate(l, L0, {
        duration: right ? 0.55 : 0.36,
        ease: right ? IN_OUT : [0.22, 1, 0.36, 1],
      });
      animate(r, R0, {
        duration: right ? 0.36 : 0.55,
        ease: right ? [0.22, 1, 0.36, 1] : IN_OUT,
      });
    },
    [value, reduce, l, r, t, b, op]
  );

  useLayoutEffect(() => {
    place(true);
  }, [place]);

  useEffect(() => {
    const box = track.current;
    if (!box) return;
    const ro = new ResizeObserver(() => place(false));
    ro.observe(box);
    return () => ro.disconnect();
  }, [place]);

  const labelRow = (copy: boolean) =>
    items.map((it) => {
      const on = it.id === value;
      const inner = (
        <>
          {it.label}
          {it.count !== undefined ? (
            <span
              className={`min-w-5 rounded-full px-1.5 text-center text-[11px] font-bold leading-4 ${
                copy
                  ? "bg-white/20 [.cb[data-theme=dark]_&]:bg-black/15"
                  : "cb-well"
              }`}
            >
              {it.count}
            </span>
          ) : null}
        </>
      );
      const cls =
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-4 py-2.5 text-[13.5px] font-semibold";
      return copy ? (
        <span key={it.id} className={cls}>
          {inner}
        </span>
      ) : (
        <button
          key={it.id}
          type="button"
          data-tab={it.id}
          aria-current={on ? "page" : undefined}
          onClick={() => onSelect(it.id)}
          className={`${cls} relative z-[1] transition-colors ${
            on ? "" : "hover:bg-[var(--cb-well)]"
          }`}
        >
          {inner}
        </button>
      );
    });

  return (
    <nav
      aria-label={label}
      className="cb-noscroll min-w-0 max-w-full overflow-x-auto rounded-full bg-[var(--cb-glass)] shadow-[inset_0_0_0_1px_var(--cb-rim)]"
    >
      <div ref={track} className="relative flex w-max gap-0.5 p-1">
        {labelRow(false)}
        <motion.span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[2] flex gap-0.5 bg-[var(--cb-pill)] p-1 text-[var(--cb-on-pill)]"
          style={{ clipPath: clip, opacity: op }}
        >
          {labelRow(true)}
        </motion.span>
      </div>
    </nav>
  );
}

function RiseTitle({ text }: { text: string }) {
  const words = text.split(" ");
  let n = 0;
  return (
    <h1
      aria-label={text}
      className="whitespace-nowrap text-[28px] font-semibold leading-[1.04] tracking-[-0.025em] lg:text-[clamp(28px,2.4vw,38px)]"
    >
      {words.map((w, wi) => (
        <span key={`${text}-${wi}`} aria-hidden="true">
          <span className="-mb-[.08em] inline-block overflow-hidden pb-[.08em] align-top">
            {[...w].map((c, ci) => {
              const d = n++ * 0.02;
              return (
                <motion.span
                  key={ci}
                  className="inline-block"
                  initial={{ y: "110%" }}
                  animate={{ y: 0 }}
                  transition={{ duration: 0.75, ease: EXPO, delay: d }}
                >
                  {c}
                </motion.span>
              );
            })}
          </span>
          {wi < words.length - 1 ? " " : null}
        </span>
      ))}
    </h1>
  );
}

function Odometer({ value }: { value: number }) {
  const s = num(value);
  return (
    <span
      className="inline-flex h-[1.3em] overflow-hidden leading-[1.3]"
      aria-hidden="true"
    >
      {[...s].map((ch, i) =>
        /\d/.test(ch) ? (
          <span
            key={s.length - i}
            className="inline-block h-[1.3em] w-[.6em] overflow-hidden text-center"
          >
            <motion.span
              className="flex flex-col"
              initial={false}
              animate={{ y: `${-Number(ch) * 1.3}em` }}
              transition={{ duration: 0.9, ease: EXPO }}
            >
              {"0123456789".split("").map((d) => (
                <span key={d} className="h-[1.3em]">
                  {d}
                </span>
              ))}
            </motion.span>
          </span>
        ) : (
          <span key={`s${s.length - i}`}>{ch}</span>
        )
      )}
    </span>
  );
}

function Land({
  i = 0,
  className = "",
  children,
  label,
}: {
  i?: number;
  className?: string;
  children: ReactNode;
  label?: string;
}) {
  return (
    <motion.section
      aria-label={label}
      className={className}
      initial={{ opacity: 0, y: 24, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.85, ease: EXPO, delay: 0.05 + i * 0.07 }}
    >
      {children}
    </motion.section>
  );
}

function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      if (e) setSize({ w: e.contentRect.width, h: e.contentRect.height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size] as const;
}

function KpiTile({
  i,
  tone,
  label,
  tip,
  value,
  format,
  badge,
  badgeTone = "up",
  more,
  onMore,
  children,
}: {
  i: number;
  tone: "sky" | "mint" | "lemon" | "coral";
  label: string;
  tip: string;
  value: number;
  format: (n: number) => string;
  badge: string;
  badgeTone?: "up" | "down" | "warn";
  more: string;
  onMore: () => void;
  children: ReactNode;
}) {
  return (
    <motion.article
      className={`cb-tile cb-${tone} grid min-w-0 gap-3 px-5 pb-4 pt-[18px] max-sm:gap-2 max-sm:p-3.5`}
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, ease: BACK, delay: 0.22 + i * 0.07 }}
      whileHover={{ y: -3, transition: { duration: 0.4, ease: BACK } }}
    >
      <h2 className="cb-muted flex items-center gap-1.5 text-[12.5px] font-semibold">
        {label} <InfoDot text={tip} />
      </h2>
      <div className="flex items-end justify-between gap-3">
        <div className="grid min-w-0 gap-2">
          <p className="whitespace-nowrap text-[26px] font-semibold leading-[1.1] tracking-[-0.025em] max-sm:text-[22px]">
            <Count value={value} format={format} duration={1.1} delay={0.35} />
          </p>
          <p className="cb-faint flex flex-wrap items-center gap-1.5 text-[12.5px]">
            <span
              className={`cb-delta ${
                badgeTone === "down"
                  ? "is-down"
                  : badgeTone === "warn"
                    ? "is-warn"
                    : ""
              }`}
            >
              {badge}
            </span>
          </p>
        </div>
        <div
          className="flex h-11 w-[84px] flex-none items-end justify-end max-sm:hidden"
          aria-hidden="true"
        >
          {children}
        </div>
      </div>
      <button
        type="button"
        onClick={onMore}
        className="cb-muted inline-flex w-full items-center gap-1.5 border-t border-dashed border-[var(--cb-line-2)] pt-2.5 text-left text-[12.5px] font-semibold underline decoration-[var(--cb-line-2)] underline-offset-[3px] hover:decoration-current max-sm:text-xs"
      >
        {more}
      </button>
    </motion.article>
  );
}

function MiniBars({ values, delay }: { values: number[]; delay: number }) {
  const safe = values.length ? values : [0, 0, 0, 0];
  const max = Math.max(1, ...safe);
  return (
    <span className="flex h-[42px] items-stretch gap-[5px]">
      {safe.map((v, i) => (
        <span
          key={i}
          className="cb-well relative w-[13px] overflow-hidden rounded-[5px]"
        >
          <motion.span
            className="absolute inset-0 rounded-[5px]"
            style={{
              background:
                i === safe.length - 1 ? "var(--cb-primary)" : "var(--cb-c2)",
            }}
            initial={{ y: "100%" }}
            animate={{ y: `${fillY(v * 0.92, max)}%` }}
            transition={{ duration: 0.9, ease: EXPO, delay: delay + i * 0.08 }}
          />
        </span>
      ))}
    </span>
  );
}

function Spark({ values, delay }: { values: number[]; delay: number }) {
  const id = useId().replace(/:/g, "");
  const pts =
    values.length >= 2
      ? values.slice(-8)
      : values.length === 1
        ? [values[0] * 0.85, values[0]]
        : [20, 35, 50, 62, 70];
  const lo = Math.min(...pts) * 0.85;
  const hi = Math.max(...pts, lo + 1);
  const xy = pts.map(
    (v, i) =>
      [
        4 + i * (76 / Math.max(1, pts.length - 1)),
        34 - ((v - lo) / (hi - lo)) * 28,
      ] as const
  );
  const line = xy
    .map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`)
    .join(" ");
  const end = xy[xy.length - 1] ?? [80, 20];
  return (
    <svg viewBox="0 0 84 40" className="h-10 w-[84px] overflow-visible">
      <defs>
        <linearGradient id={`${id}g`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" style={{ stopColor: "var(--cb-c1)", stopOpacity: 0.28 }} />
          <stop offset="1" style={{ stopColor: "var(--cb-c1)", stopOpacity: 0 }} />
        </linearGradient>
      </defs>
      <motion.path
        d={`${line} L80 40 L4 40 Z`}
        fill={`url(#${id}g)`}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.7, delay: delay + 0.45 }}
      />
      <motion.path
        d={line}
        fill="none"
        stroke="var(--cb-c1)"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 1.15, ease: IN_OUT, delay }}
      />
      <motion.circle
        cx={end[0]}
        cy={end[1]}
        r={3.2}
        fill="var(--cb-surface)"
        stroke="var(--cb-c1)"
        strokeWidth={2.2}
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        transition={{ duration: 0.45, ease: BACK, delay: delay + 0.95 }}
      />
    </svg>
  );
}

function MiniRing({ share, delay }: { share: number; delay: number }) {
  const safeShare = Math.max(0, Math.min(1, share));
  return (
    <span className="relative h-[46px] w-[46px]">
      <svg viewBox="0 0 44 44" className="h-full w-full -rotate-90">
        <circle
          cx="22"
          cy="22"
          r="17"
          fill="none"
          strokeWidth={5}
          stroke="var(--cb-well)"
        />
        <motion.circle
          cx="22"
          cy="22"
          r="17"
          fill="none"
          strokeWidth={5}
          stroke="var(--cb-c3)"
          strokeLinecap="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: safeShare }}
          transition={{ duration: 1.2, ease: IN_OUT, delay }}
        />
      </svg>
      <b className="absolute inset-0 grid place-items-center text-[11px] font-semibold">
        <Count
          value={safeShare * 100}
          format={(n) => `${Math.round(n)}%`}
          duration={1.2}
          delay={delay}
        />
      </b>
    </span>
  );
}

function Equaliser({ values, delay }: { values: number[]; delay: number }) {
  const bars =
    values.length > 0
      ? values.slice(-10)
      : [0.2, 0.3, 0.15, 0.45, 0.25, 0.35, 0.2, 0.4];
  return (
    <span className="flex h-[42px] items-stretch gap-[3px]">
      {bars.map((v, i) => (
        <span
          key={i}
          className="cb-well relative w-[5px] overflow-hidden rounded-[3px]"
        >
          <motion.span
            className="absolute inset-0 rounded-[3px]"
            style={{
              background:
                i === bars.length - 1 ? "var(--cb-primary)" : "var(--cb-c2)",
            }}
            initial={{ y: "100%" }}
            animate={{ y: `${fillY(Math.max(0.12, v), 1)}%` }}
            transition={{ duration: 0.85, ease: EXPO, delay: delay + i * 0.04 }}
          />
        </span>
      ))}
    </span>
  );
}

const TICKS = 31;
const GAUGE_ARC = "M30 125 A90 90 0 0 1 210 125";
const TICK_LINES = Array.from({ length: TICKS }, (_, i) => {
  const a = Math.PI - (i / (TICKS - 1)) * Math.PI;
  const r1 = 104;
  const r2 = i % 5 === 0 ? 113 : 109;
  return {
    x1: 120 + r1 * Math.cos(a),
    y1: 125 - r1 * Math.sin(a),
    x2: 120 + r2 * Math.cos(a),
    y2: 125 - r2 * Math.sin(a),
  };
});

function ReadinessGauge({
  score,
  deltaLabel,
  deltaUp,
}: {
  score: number;
  deltaLabel: string;
  deltaUp: boolean;
}) {
  const id = useId().replace(/:/g, "");
  const reduce = useReducedMotion();
  const clamped = Math.max(0, Math.min(100, score));
  const v = useMotionValue(0);
  const first = useRef(true);
  useEffect(() => {
    if (reduce) {
      v.set(clamped);
      return;
    }
    const c = animate(v, clamped, {
      duration: 1.5,
      delay: first.current ? 0.35 : 0,
      ease: IN_OUT,
    });
    first.current = false;
    return () => c.stop();
  }, [clamped, reduce, v]);

  const len = useTransform(v, (x) => x / 100);
  const kx = useTransform(
    v,
    (x) => 120 + 90 * Math.cos(Math.PI - (x / 100) * Math.PI)
  );
  const ky = useTransform(
    v,
    (x) => 125 - 90 * Math.sin(Math.PI - (x / 100) * Math.PI)
  );
  const txt = useTransform(v, (x) => String(Math.round(x)));
  const [lit, setLit] = useState(-1);
  useMotionValueEvent(v, "change", (x) => {
    const n = x > 0.5 ? Math.round((x / 100) * (TICKS - 1)) : -1;
    setLit((p) => (p === n ? p : n));
  });

  return (
    <div className="relative mx-auto mt-0.5 w-full max-w-[290px]">
      <svg
        viewBox="0 0 240 136"
        className="block h-auto w-full overflow-visible"
        role="img"
        aria-label={`Verification readiness ${clamped} of 100`}
      >
        <defs>
          <linearGradient id={`${id}g`} x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" style={{ stopColor: "var(--cb-c2)" }} />
            <stop offset=".55" style={{ stopColor: "var(--cb-c1)" }} />
            <stop offset="1" style={{ stopColor: "var(--cb-c4)" }} />
          </linearGradient>
        </defs>
        <g>
          {TICK_LINES.map((t, i) => (
            <line
              key={i}
              x1={t.x1}
              y1={t.y1}
              x2={t.x2}
              y2={t.y2}
              stroke="var(--cb-primary)"
              strokeWidth={2}
              strokeLinecap="round"
              style={{
                opacity: i <= lit ? 0.85 : 0.14,
                transition: "opacity .25s",
              }}
            />
          ))}
        </g>
        <path
          d={GAUGE_ARC}
          fill="none"
          stroke="var(--cb-well)"
          strokeWidth={16}
          strokeLinecap="round"
        />
        <motion.path
          d={GAUGE_ARC}
          fill="none"
          stroke={`url(#${id}g)`}
          strokeWidth={16}
          strokeLinecap="round"
          style={{ pathLength: len }}
        />
        <motion.circle
          r={10}
          cx={kx}
          cy={ky}
          fill="var(--cb-surface)"
          stroke="var(--cb-primary)"
          strokeWidth={3}
        />
        <motion.circle r={4} cx={kx} cy={ky} fill="var(--cb-primary)" />
      </svg>
      <div className="absolute inset-x-0 bottom-0 grid justify-items-center gap-0.5">
        <p className="flex items-center gap-1.5">
          <motion.b className="text-[34px] font-semibold leading-none tracking-[-0.035em]">
            {txt}
          </motion.b>
          <span className={`cb-delta ${deltaUp ? "" : "is-down"}`}>
            {deltaLabel}
          </span>
        </p>
        <small className="cb-faint text-xs">of 100 readiness</small>
      </div>
    </div>
  );
}

function FloodFraudBarChart({ claims }: { claims: CorbelAdjusterClaim[] }) {
  const [metric, setMetric] = useState<"flood" | "fraud">("flood");
  const list = useMemo(() => claims.slice(0, 12), [claims]);
  const [pinned, setPinned] = useState(0);
  const [shown, setShown] = useState(0);
  const [capKey, setCapKey] = useState(0);
  const [entered, setEntered] = useState(false);
  const [plotRef, plot] = useSize<HTMLDivElement>();
  const colsRef = useRef<HTMLDivElement>(null);
  const btns = useRef<(HTMLButtonElement | null)[]>([]);
  const reduce = useReducedMotion();

  useEffect(() => {
    const t = window.setTimeout(() => setEntered(true), reduce ? 0 : 1200);
    return () => window.clearTimeout(t);
  }, [reduce]);

  useEffect(() => {
    if (list.length === 0) return;
    setPinned((p) => Math.min(p, list.length - 1));
    setShown((s) => Math.min(s, list.length - 1));
  }, [list.length]);

  const count = Math.max(1, list.length);
  const values = list.map((c) =>
    metric === "flood" ? (c.flooded_pct ?? 0) : (c.fraud_score ?? 0)
  );
  const avg =
    values.length > 0
      ? values.reduce((a, b) => a + b, 0) / values.length
      : 0;
  const safeShown = Math.min(shown, Math.max(0, list.length - 1));
  const activeClaim = list[safeShown];
  const v = values[safeShown] ?? 0;
  const H = plot.h || 238;
  const barTop = (H * fillY(v, 100)) / 100;
  const tipY = Math.max(-10, barTop - 102);

  const nearest = (x: number) => {
    const box = colsRef.current?.getBoundingClientRect();
    if (!box || !box.width || list.length === 0) return safeShown;
    return Math.max(
      0,
      Math.min(
        list.length - 1,
        Math.floor(((x - box.left) / box.width) * list.length)
      )
    );
  };

  const onKey = (i: number) => (e: ReactKeyboardEvent<HTMLButtonElement>) => {
    const n =
      e.key === "ArrowRight"
        ? i + 1
        : e.key === "ArrowLeft"
          ? i - 1
          : e.key === "Home"
            ? 0
            : e.key === "End"
              ? list.length - 1
              : -1;
    if (n < 0 || n >= list.length) return;
    e.preventDefault();
    setPinned(n);
    setShown(n);
    btns.current[n]?.focus();
  };

  const glide = entered
    ? { duration: 0.5, ease: EXPO }
    : { duration: 0.65, ease: EXPO, delay: 1.0 };

  return (
    <>
      <header className="mb-3.5 flex min-h-8 flex-wrap items-center gap-x-2.5 gap-y-1">
        <h2 className="flex items-center gap-1.5 text-[15px] font-semibold">
          Flood vs Fraud telemetry{" "}
          <InfoDot text="Recent claims compared by Sentinel-1 flooded share and automated fraud risk score." />
        </h2>
        <span className="cb-faint text-[12.5px] max-sm:order-3 max-sm:w-full">
          {list.length} recent claims · avg {avg.toFixed(1)}%
        </span>
        <div className="ml-auto">
          <Segmented
            small
            label="Chart metric"
            items={[
              { id: "flood", label: "Flooded %" },
              { id: "fraud", label: "Fraud score" },
            ]}
            value={metric}
            onChange={(m) => setMetric(m as "flood" | "fraud")}
          />
        </div>
      </header>

      {list.length === 0 ? (
        <div className="cb-muted grid min-h-[240px] place-items-center text-center text-sm">
          No claims available in this view yet.
        </div>
      ) : (
        <div className="relative pb-7">
          <div ref={plotRef} className="relative h-[238px] max-sm:h-[210px]">
            <div
              className="absolute inset-0 flex flex-col justify-between"
              aria-hidden="true"
            >
              {[100, 75, 50, 25, 0].map((tick) => (
                <div key={tick} className="relative h-0 pl-11 max-sm:pl-[38px]">
                  <motion.i
                    className="block origin-left border-t border-dashed border-[var(--cb-line-2)]"
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: 1 }}
                    transition={{ duration: 0.9, ease: EXPO, delay: 0.35 }}
                  />
                  <span className="cb-faint absolute -top-2 left-0 w-9 text-right text-[11px] max-sm:w-8">
                    {tick}%
                  </span>
                </div>
              ))}
            </div>

            <motion.div
              className="pointer-events-none absolute left-11 right-0 top-0 z-[2] h-0 border-t-[1.5px] border-dashed border-[var(--cb-c4)] max-sm:left-[38px]"
              initial={{ opacity: 0, y: H }}
              animate={{ opacity: 1, y: H * (1 - avg / 100) }}
              transition={{
                duration: 0.9,
                ease: EXPO,
                delay: entered ? 0.1 : 0.9,
              }}
              aria-hidden="true"
            >
              <span className="absolute -top-[21px] right-0 rounded-md bg-[var(--cb-sea-soft)] px-[7px] py-px text-[11px] font-semibold text-[var(--cb-sea)]">
                avg {avg.toFixed(0)}%
              </span>
            </motion.div>

            <div
              ref={colsRef}
              role="group"
              aria-label="Recent claims bar comparison. Use left and right arrow keys to inspect."
              className="absolute inset-y-0 left-11 right-0 grid max-sm:left-[38px]"
              style={{
                gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))`,
              }}
              onPointerMove={(e) => {
                if (e.pointerType === "mouse") {
                  const i = nearest(e.clientX);
                  if (i !== shown) setShown(i);
                }
              }}
              onPointerLeave={(e) => {
                if (e.pointerType === "mouse") setShown(pinned);
              }}
              onClick={(e) => {
                const i = nearest(e.clientX);
                setPinned(i);
                setShown(i);
                setCapKey((k) => k + 1);
              }}
            >
              <motion.div
                className="pointer-events-none absolute inset-y-0 left-0 z-[1] flex justify-center"
                style={{ width: `calc(100% / ${count})` }}
                initial={{ x: "0%", opacity: 0 }}
                animate={{ x: `${safeShown * 100}%`, opacity: 1 }}
                transition={{
                  x: glide,
                  opacity: { duration: 0.3, delay: entered ? 0 : 0.95 },
                }}
                aria-hidden="true"
              >
                <span className="relative h-full w-[min(30px,66%)] overflow-hidden rounded-full">
                  <motion.span
                    className="cb-lens absolute inset-0 rounded-full"
                    initial={{ y: "100%" }}
                    animate={{ y: `${fillY(v, 100)}%` }}
                    transition={
                      entered
                        ? { duration: 0.55, ease: EXPO }
                        : { duration: 0.75, ease: EXPO, delay: 0.95 }
                    }
                  >
                    <motion.span
                      key={capKey}
                      className="absolute left-1/2 top-[7px] -ml-[5px] h-2.5 w-2.5 rounded-full bg-white shadow-[0_0_0_4px_rgba(255,255,255,.3)]"
                      initial={{ scale: capKey ? 1.8 : 1 }}
                      animate={{ scale: 1 }}
                      transition={{ duration: 0.55, ease: BACK }}
                    />
                  </motion.span>
                </span>
              </motion.div>

              {list.map((c, i) => (
                <button
                  key={c.id}
                  ref={(el) => {
                    btns.current[i] = el;
                  }}
                  type="button"
                  tabIndex={i === pinned ? 0 : -1}
                  aria-label={`${c.claim_code} (${c.farmer_masked}): ${
                    c.flooded_pct !== null
                      ? `${c.flooded_pct.toFixed(1)}% flooded`
                      : "Pending radar"
                  }, fraud score ${c.fraud_score ?? 0}`}
                  onFocus={() => setShown(i)}
                  onBlur={() => setShown(pinned)}
                  onKeyDown={onKey(i)}
                  className="group relative flex h-full justify-center rounded-[10px] focus-visible:outline-offset-[-2px]"
                >
                  <span className="relative h-full w-[min(30px,66%)] overflow-hidden rounded-full">
                    <motion.span
                      className="cb-hatch absolute inset-0 rounded-full"
                      initial={{ y: "100%" }}
                      animate={{ y: `${fillY(values[i] ?? 0, 100)}%` }}
                      transition={{
                        duration: entered ? 0.65 : 0.95,
                        ease: EXPO,
                        delay: (entered ? 0.04 : 0.4) + i * 0.035,
                      }}
                    />
                  </span>
                  <span
                    className={`absolute -bottom-[25px] max-w-full truncate px-0.5 text-[10.5px] transition-colors ${
                      i === safeShown ? "font-semibold" : "cb-faint"
                    }`}
                  >
                    {c.claim_code.replace(/^CLM-/, "")}
                  </span>
                </button>
              ))}

              {activeClaim && (
                <motion.div
                  className="pointer-events-none absolute left-0 top-0 z-[3]"
                  style={{ width: `calc(100% / ${count})` }}
                  initial={{ x: "0%", y: tipY, opacity: 0, scale: 0.9 }}
                  animate={{
                    x: `${safeShown * 100}%`,
                    y: tipY,
                    opacity: 1,
                    scale: 1,
                  }}
                  transition={{
                    x: glide,
                    y: glide,
                    opacity: { duration: 0.35, delay: entered ? 0 : 1.15 },
                    scale: { duration: 0.45, ease: BACK, delay: entered ? 0 : 1.15 },
                  }}
                  aria-hidden="true"
                >
                  <motion.div
                    className="cb-tip absolute left-1/2 top-0 min-w-[186px] rounded-xl px-3 py-2.5 text-xs"
                    initial={false}
                    animate={{
                      x: `-${10 + (safeShown / Math.max(1, count - 1)) * 80}%`,
                    }}
                    transition={glide}
                  >
                    <p className="mb-1.5 flex items-center justify-between gap-2 font-semibold">
                      <span className="truncate">{activeClaim.farmer_masked}</span>
                      <span className="opacity-70">{activeClaim.claim_code}</span>
                    </p>
                    <dl className="m-0 grid gap-1">
                      <div className="flex justify-between gap-4">
                        <dt className="opacity-70">Plot</dt>
                        <dd className="m-0 font-semibold">{activeClaim.plot_code}</dd>
                      </div>
                      <div className="flex justify-between gap-4">
                        <dt className="opacity-70">Flooded</dt>
                        <dd className="m-0 font-semibold">
                          {activeClaim.flooded_pct !== null
                            ? `${activeClaim.flooded_pct.toFixed(1)}%`
                            : "—"}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-4">
                        <dt className="opacity-70">Fraud score</dt>
                        <dd className="m-0 font-semibold">
                          {activeClaim.fraud_score !== null
                            ? `${activeClaim.fraud_score}/100`
                            : "—"}
                        </dd>
                      </div>
                    </dl>
                  </motion.div>
                </motion.div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

const GAP = 1.4;
function RouteDonut({
  counts,
  total,
  onFilterRoute,
}: {
  counts: NonNullable<CorbelAdjusterDashboardProps["queue"]>["counts"];
  total: number;
  onFilterRoute: (r: RouteFilter) => void;
}) {
  const [focus, setFocus] = useState(-1);
  const parts: { id: Exclude<RouteFilter, "all">; label: string; value: number }[] =
    useMemo(
      () => [
        { id: "fast_track", label: "Fast-track", value: counts.fast_track },
        { id: "standard", label: "Standard", value: counts.standard },
        {
          id: "field_verification",
          label: "Field verif.",
          value: counts.field_verification,
        },
        { id: "parked", label: "Parked", value: counts.parked },
      ],
      [counts]
    );

  const sum = Math.max(
    1,
    parts.reduce((s, p) => s + p.value, 0)
  );
  let acc = 0;
  const segs = parts.map((p) => {
    const len = (p.value / sum) * 100;
    const s = { start: acc, len };
    acc += len;
    return s;
  });
  const big = parts.reduce(
    (b, p, j) => (p.value > (parts[b]?.value ?? 0) ? j : b),
    0
  );
  const k = focus < 0 ? big : focus;
  const activePart = parts[k];

  return (
    <>
      <header className="mb-3.5 flex min-h-8 items-center">
        <h2 className="flex items-center gap-1.5 text-[15px] font-semibold">
          Route breakdown{" "}
          <InfoDot text="Distribution of claims across automated triage routes. Click a route to filter." />
        </h2>
      </header>
      <div className="grid grid-cols-[minmax(0,1fr)_164px] items-center gap-[18px] max-sm:grid-cols-1">
        <div className="min-w-0">
          <p className="text-[26px] font-semibold leading-[1.1] tracking-[-0.025em]">
            <Count value={total} format={num} duration={1.1} />
          </p>
          <p className="cb-faint mt-1 text-[12.5px]">claims routed</p>
          <ul className="m-0 mt-3.5 grid list-none gap-0.5 p-0">
            {parts.map((part, i) => (
              <li key={part.id}>
                <button
                  type="button"
                  aria-pressed={focus === i}
                  onPointerEnter={() => setFocus(i)}
                  onPointerLeave={() => setFocus(-1)}
                  onFocus={() => setFocus(i)}
                  onBlur={() => setFocus(-1)}
                  onClick={() => onFilterRoute(part.id)}
                  className={`-ml-2 flex w-full items-center gap-[9px] rounded-[9px] px-2 py-1.5 transition-[background-color,opacity] duration-200 hover:bg-[var(--cb-well)] ${
                    focus >= 0 && focus !== i ? "opacity-40" : ""
                  }`}
                >
                  <i
                    className="h-2.5 w-2.5 flex-none rounded-[3px]"
                    style={{ background: `var(--cb-c${i + 1})` }}
                  />
                  <span className="cb-muted flex-1 text-left text-[12.5px]">
                    {part.label}
                  </span>
                  <b className="text-[12.5px] font-semibold">{part.value}</b>
                </button>
              </li>
            ))}
          </ul>
        </div>
        <div className="relative aspect-square w-[164px] max-sm:row-start-1 max-sm:w-40 max-sm:justify-self-center">
          <svg
            viewBox="0 0 160 160"
            className="block h-full w-full overflow-visible"
            role="img"
            aria-label="Claims by triage route"
          >
            <circle
              cx="80"
              cy="80"
              r="62"
              fill="none"
              stroke="var(--cb-well)"
              strokeWidth={20}
            />
            {segs.map((s, i) =>
              s.len <= 0 ? null : (
                <motion.circle
                  key={parts[i]?.id ?? i}
                  cx="80"
                  cy="80"
                  r="62"
                  fill="none"
                  strokeWidth={20}
                  stroke={`var(--cb-c${i + 1})`}
                  className="cursor-pointer"
                  onPointerEnter={() => setFocus(i)}
                  onPointerLeave={() => setFocus(-1)}
                  onClick={() => {
                    const p = parts[i];
                    if (p) onFilterRoute(p.id);
                  }}
                  initial={{ pathLength: 0, rotate: -90 }}
                  animate={{
                    pathLength: Math.max(0.01, s.len - GAP) / 100,
                    rotate: -90 + (s.start + GAP / 2) * 3.6,
                    opacity: focus < 0 || focus === i ? 1 : 0.32,
                    scale: focus === i ? 1.06 : 1,
                  }}
                  transition={{
                    pathLength: { duration: 0.9, ease: IN_OUT, delay: 0.25 + i * 0.12 },
                    rotate: { duration: 0.9, ease: IN_OUT, delay: 0.25 + i * 0.12 },
                    default: { duration: 0.4, ease: BACK },
                  }}
                  style={{ originX: "50%", originY: "50%" }}
                />
              )
            )}
          </svg>
          <div className="pointer-events-none absolute inset-0 grid place-content-center text-center">
            <b className="text-[24px] font-semibold leading-[1.1] tracking-[-0.03em]">
              {total > 0 && activePart
                ? `${Math.round((activePart.value / sum) * 100)}%`
                : "0%"}
            </b>
            <small className="cb-faint text-xs">{activePart?.label}</small>
          </div>
        </div>
      </div>
    </>
  );
}

function StatusDot({
  route,
  status,
}: {
  route: CorbelAdjusterClaim["route"];
  status: string;
}) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-[12.5px] font-medium">
      <span
        className="h-2 w-2 rounded-full"
        style={{ background: ROUTE_DOT[route] }}
        aria-hidden="true"
      />
      <span>{ROUTE_LABEL[route]}</span>
      <span className="cb-faint text-[11px]">· {status}</span>
    </span>
  );
}

function Switch({
  on,
  onChange,
  label,
}: {
  on: boolean;
  onChange: (v: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={`relative inline-flex h-7 w-12 flex-none items-center rounded-full p-[3px] transition-colors duration-300 ${
        on ? "bg-[var(--cb-pill)]" : "bg-[var(--cb-line-2)]"
      }`}
    >
      <motion.span
        aria-hidden="true"
        className={`block h-[22px] w-[22px] rounded-full shadow-[0_1px_3px_rgba(0,0,0,.2)] ${
          on ? "bg-[var(--cb-on-pill)]" : "bg-white"
        }`}
        initial={false}
        animate={{ x: on ? 20 : 0 }}
        transition={{ duration: 0.4, ease: CALM }}
      />
    </button>
  );
}

function SetCard({
  i,
  title,
  sub,
  children,
  action,
}: {
  i: number;
  title: string;
  sub: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <motion.section
      aria-label={title}
      className="cb-pane grid gap-[18px] p-4 sm:px-[22px] sm:py-5"
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.65, ease: CALM, delay: 0.05 + i * 0.06 }}
    >
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[17px] font-semibold tracking-[-0.01em]">
            {title}
          </h2>
          <p className="cb-faint mt-0.5 text-[13px]">{sub}</p>
        </div>
        {action}
      </header>
      {children}
    </motion.section>
  );
}

function Row({
  title,
  desc,
  children,
  id,
}: {
  title: string;
  desc: string;
  children: ReactNode;
  id?: string;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
      <span className="grid min-w-0 flex-1 basis-[220px] gap-px">
        <b id={id} className="font-semibold">
          {title}
        </b>
        <small className="cb-faint text-[12.5px]">{desc}</small>
      </span>
      {children}
    </div>
  );
}

function PalettePicker({
  value,
  onChange,
}: {
  value: CorbelPalette;
  onChange: (p: CorbelPalette) => void;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKey = (i: number) => (e: ReactKeyboardEvent<HTMLButtonElement>) => {
    const d =
      e.key === "ArrowRight" || e.key === "ArrowDown"
        ? 1
        : e.key === "ArrowLeft" || e.key === "ArrowUp"
          ? -1
          : 0;
    if (!d) return;
    e.preventDefault();
    const n = (i + d + PALETTE_OPTS.length) % PALETTE_OPTS.length;
    const opt = PALETTE_OPTS[n];
    if (!opt) return;
    onChange(opt.id);
    refs.current[n]?.focus();
  };

  return (
    <div
      role="radiogroup"
      aria-labelledby="cb-adj-pal"
      className="grid w-full grid-cols-2 gap-2 sm:w-auto sm:grid-cols-4"
    >
      {PALETTE_OPTS.map((p, i) => {
        const on = p.id === value;
        return (
          <button
            key={p.id}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(p.id)}
            onKeyDown={onKey(i)}
            className={`relative flex items-center gap-2.5 rounded-[14px] p-2 pr-3.5 text-[13px] font-semibold transition-[background-color,box-shadow] duration-300 ${
              on
                ? "bg-[var(--cb-glass-3)] shadow-[inset_0_0_0_1.5px_var(--cb-text)]"
                : "bg-[var(--cb-glass-2)] shadow-[inset_0_0_0_1px_var(--cb-line-2)] hover:bg-[var(--cb-glass-3)]"
            }`}
          >
            <span
              aria-hidden="true"
              className="grid h-8 w-8 flex-none grid-cols-2 overflow-hidden rounded-[10px] shadow-[inset_0_0_0_1px_rgba(0,0,0,.08)]"
            >
              {p.sw.map((c) => (
                <i key={c} style={{ background: c }} />
              ))}
            </span>
            {p.label}
            <AnimatePresence initial={false}>
              {on && (
                <motion.span
                  aria-hidden="true"
                  className="ml-auto grid h-[18px] w-[18px] place-items-center rounded-full bg-[var(--cb-pill)] text-[var(--cb-on-pill)]"
                  initial={{ opacity: 0, scale: 0.7 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.7 }}
                  transition={{ duration: 0.35, ease: CALM }}
                >
                  <Check size={11} strokeWidth={3} />
                </motion.span>
              )}
            </AnimatePresence>
          </button>
        );
      })}
    </div>
  );
}

function ClaimSheet({
  claim,
  onClose,
}: {
  claim: CorbelAdjusterClaim | null;
  onClose: () => void;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const [held, setHeld] = useState<CorbelAdjusterClaim | null>(claim);
  useEffect(() => {
    if (claim) setHeld(claim);
  }, [claim]);
  useEffect(() => {
    if (!claim) return;
    const t = window.setTimeout(() => closeRef.current?.focus(), 60);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("keydown", onKey);
    };
  }, [claim, onClose]);

  const c = claim ?? held;

  return (
    <AnimatePresence>
      {claim && c && (
        <div className="fixed inset-0 z-[70]">
          <motion.div
            className="absolute inset-0 bg-[rgba(14,24,32,.28)] backdrop-blur-[6px] [.cb[data-theme=dark]_&]:bg-black/60"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            onClick={onClose}
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={`Claim ${c.claim_code}`}
            className="cb-float absolute bottom-3 right-3 top-3 flex w-[min(460px,calc(100vw-24px))] flex-col overflow-hidden rounded-[28px] max-sm:inset-0 max-sm:w-full max-sm:rounded-none"
            initial={{ x: "105%" }}
            animate={{ x: 0 }}
            exit={{ x: "105%" }}
            transition={{ duration: 0.5, ease: EXPO }}
          >
            <div className="flex items-center gap-2.5 border-b border-[var(--cb-line)] px-[22px] py-5">
              <div className="min-w-0">
                <h2 className="text-[20px] font-bold tracking-[-0.02em]">
                  Claim {c.claim_code}
                </h2>
                <p className="cb-faint text-xs">{c.farmer_masked}</p>
              </div>
              <button
                ref={closeRef}
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="cb-muted ml-auto grid h-9 w-9 place-items-center rounded-full transition-colors hover:bg-[var(--cb-well)] hover:text-[var(--cb-text)]"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            <div className="cb-scroll grid flex-1 content-start gap-4 overflow-y-auto p-[22px]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <StatusDot route={c.route} status={c.status} />
                <span className="cb-faint text-xs">
                  Created {relDate(c.created_at)}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="cb-well rounded-[16px] p-3.5">
                  <p className="cb-faint text-xs font-semibold">
                    Sentinel-1 Flooded
                  </p>
                  <p className="mt-1 text-[22px] font-semibold">
                    {c.flooded_pct !== null
                      ? `${c.flooded_pct.toFixed(1)}%`
                      : "Pending"}
                  </p>
                </div>
                <div className="cb-well rounded-[16px] p-3.5">
                  <p className="cb-faint text-xs font-semibold">Fraud Score</p>
                  <p className="mt-1 text-[22px] font-semibold">
                    {c.fraud_score !== null ? `${c.fraud_score} / 100` : "—"}
                  </p>
                </div>
              </div>

              <dl className="m-0 grid gap-2 rounded-[18px] bg-[var(--cb-glass-2)] p-4 text-[13.5px] shadow-[inset_0_0_0_1px_var(--cb-line)]">
                <div className="flex justify-between gap-3">
                  <dt className="cb-muted">Farmer</dt>
                  <dd className="m-0 font-semibold">{c.farmer_masked}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="cb-muted">Plot &amp; District</dt>
                  <dd className="m-0 font-semibold">
                    {c.plot_code} · {c.district}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="cb-muted">Crop</dt>
                  <dd className="m-0 font-semibold capitalize">{c.crop}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="cb-muted">Reported Loss Date</dt>
                  <dd className="m-0 font-semibold">
                    {c.loss_date || "Not set"}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="cb-muted">Evidence Conflicts</dt>
                  <dd className="m-0 font-semibold">
                    {c.conflicts_count > 0
                      ? `${c.conflicts_count} detected`
                      : "None"}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-[var(--cb-line)] px-[22px] py-3.5">
              <button
                type="button"
                className="cb-btn cb-btn-ghost cb-btn-sm"
                onClick={onClose}
              >
                Close
              </button>
              <Link
                href={`/adjuster/claims/${c.id}`}
                className="cb-btn cb-btn-ink"
              >
                <span>Open full dossier</span>
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

export function CorbelAdjusterDashboard({
  user,
  queue,
  loadingQueue,
  flags,
  chainStatus,
  actionMsg,
  onToggleStopSwitch,
  onToggleMode,
  onVerifyChain,
  onReseed,
  onRefresh,
  onLogout,
}: CorbelAdjusterDashboardProps) {
  const { theme, palette, setTheme, toggleTheme, setPalette } = useCorbelTheme();
  const mainRef = useRef<HTMLElement>(null);
  const [view, setView] = useState<ViewId>("dashboard");
  const [scope, setScope] = useState<ScopeId>("all");
  const [routeFilter, setRouteFilter] = useState<RouteFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedClaim, setSelectedClaim] =
    useState<CorbelAdjusterClaim | null>(null);
  const [dismissedBanner, setDismissedBanner] = useState(false);
  const [exported, setExported] = useState(false);
  const [toasts, setToasts] = useState<{ id: number; text: string }[]>([]);

  const toast = useCallback((text: string) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-2), { id, text }]);
    window.setTimeout(
      () => setToasts((t) => t.filter((x) => x.id !== id)),
      3000
    );
  }, []);

  useEffect(() => {
    if (actionMsg) {
      setDismissedBanner(false);
      toast(actionMsg);
    }
  }, [actionMsg, toast]);

  useEffect(() => {
    const param = new URLSearchParams(window.location.search).get("view");
    if (
      param === "dashboard" ||
      param === "queue" ||
      param === "controls" ||
      param === "appearance"
    ) {
      setView(param);
    }
  }, []);

  const go = useCallback((v: ViewId) => {
    setView(v);
    mainRef.current?.scrollTo({ top: 0 });
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (v === "dashboard") {
        url.searchParams.delete("view");
      } else {
        url.searchParams.set("view", v);
      }
      window.history.replaceState({}, "", url.pathname + url.search);
    }
  }, []);

  const allClaims = queue?.claims ?? [];
  const counts = queue?.counts ?? {
    fast_track: 0,
    standard: 0,
    field_verification: 0,
    parked: 0,
  };
  const totalClaims = queue?.total ?? allClaims.length;

  const scopedClaims = useMemo(() => {
    if (scope === "pending") {
      return allClaims.filter((c) => !isFinalizedClaim(c));
    }
    if (scope === "finalized") {
      return allClaims.filter((c) => isFinalizedClaim(c));
    }
    return allClaims;
  }, [allClaims, scope]);

  const radarScored = scopedClaims.filter(
    (c) => typeof c.flooded_pct === "number"
  );
  const avgFlood =
    radarScored.length > 0
      ? radarScored.reduce((s, c) => s + (c.flooded_pct ?? 0), 0) /
        radarScored.length
      : 0;

  const fraudScored = scopedClaims.filter(
    (c) => typeof c.fraud_score === "number"
  );
  const avgFraud =
    fraudScored.length > 0
      ? fraudScored.reduce((s, c) => s + (c.fraud_score ?? 0), 0) /
        fraudScored.length
      : 0;

  const fastCountScoped = scopedClaims.filter(
    (c) => c.route === "fast_track"
  ).length;
  const fastRatePct =
    scopedClaims.length > 0
      ? (fastCountScoped / scopedClaims.length) * 100
      : 0;

  const conflictClaims = scopedClaims.filter((c) => c.conflicts_count > 0).length;
  const lowConflictRatio =
    scopedClaims.length > 0
      ? (scopedClaims.length - conflictClaims) / scopedClaims.length
      : 1;
  const chainValidScore = chainStatus ? (chainStatus.valid ? 45 : 10) : 35;
  const readinessScore = Math.round(
    chainValidScore +
      lowConflictRatio * 40 +
      (flags.agent_enabled ? 15 : 5)
  );

  const filteredQueueClaims = useMemo(() => {
    const needle = searchQuery.trim().toLowerCase().replace(/^#/, "");
    return allClaims.filter((c) => {
      if (routeFilter !== "all" && c.route !== routeFilter) return false;
      if (!needle) return true;
      return `${c.claim_code} ${c.farmer_masked} ${c.plot_code} ${c.district} ${c.crop} ${c.status}`
        .toLowerCase()
        .includes(needle);
    });
  }, [allClaims, routeFilter, searchQuery]);

  const exportCsv = () => {
    const rows: (string | number)[][] = [
      [
        "Claim Code",
        "Farmer",
        "Plot",
        "District",
        "Crop",
        "Loss Date",
        "Flooded %",
        "Fraud Score",
        "Conflicts",
        "Route",
        "Status",
      ],
      ...scopedClaims.map((c) => [
        c.claim_code,
        c.farmer_masked,
        c.plot_code,
        c.district,
        c.crop,
        c.loss_date ?? "",
        c.flooded_pct !== null ? c.flooded_pct.toFixed(1) : "",
        c.fraud_score !== null ? c.fraud_score : "",
        c.conflicts_count,
        c.route,
        c.status,
      ]),
    ];
    const csv = rows
      .map((row) =>
        row
          .map((cell) =>
            /[",\n]/.test(String(cell))
              ? `"${String(cell).replace(/"/g, '""')}"`
              : String(cell)
          )
          .join(",")
      )
      .join("\n");
    try {
      const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `flood-claims-${scope}.csv`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      /* ignore sandboxed download restrictions */
    }
    setExported(true);
    window.setTimeout(() => setExported(false), 1600);
    toast(`Exported flood-claims-${scope}.csv`);
  };

  const viewTitle: Record<ViewId, string> = {
    dashboard: "Adjuster Console",
    queue: "Claims Queue",
    controls: "System Controls",
    appearance: "Appearance",
  };

  const chainEntries = chainStatus?.total_entries ?? 0;

  return (
    <MotionConfig reducedMotion="user">
      <div
        data-theme={theme}
        data-palette={palette}
        className="cb relative isolate min-h-screen w-full min-w-0 overflow-x-clip lg:h-[100dvh] lg:overflow-hidden"
      >
        <div
          className="cb-mesh pointer-events-none fixed inset-0 -z-10 overflow-hidden lg:absolute"
          aria-hidden="true"
        >
          <i />
          <i />
          <i />
        </div>

        <div className="relative mx-auto flex w-full max-w-[100rem] flex-col lg:h-full">
          {/* Floating Pill Dock */}
          <div className="fixed inset-x-0 bottom-[max(12px,env(safe-area-inset-bottom))] z-40 flex justify-center lg:absolute lg:inset-x-auto lg:bottom-0 lg:left-5 lg:top-0 lg:items-center">
            <motion.nav
              aria-label="Adjuster tools dock"
              className="relative flex gap-1 rounded-full bg-[var(--cb-dock)] p-1.5 text-[var(--cb-on-dock)] shadow-[0_20px_40px_-18px_rgba(10,20,30,.5)] lg:flex-col lg:p-2 [.cb[data-theme=dark]_&]:shadow-[inset_0_0_0_1px_var(--cb-line),0_20px_40px_-18px_rgba(0,0,0,.6)] [.cb[data-theme=dark]_&]:backdrop-blur-[18px]"
              initial={{ opacity: 0, scale: 0.92 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.65, ease: EXPO, delay: 0.08 }}
            >
              <button
                type="button"
                onClick={() => go("dashboard")}
                aria-current={view === "dashboard" ? "page" : undefined}
                aria-label="Dashboard"
                className="cb-dock-btn"
              >
                <LayoutGrid size={18} aria-hidden="true" />
                <span className="cb-tipr">Dashboard</span>
              </button>

              <button
                type="button"
                onClick={() => go("queue")}
                aria-current={view === "queue" ? "page" : undefined}
                aria-label={`Claims queue, ${totalClaims} claims`}
                className="cb-dock-btn"
              >
                <ClipboardList size={18} aria-hidden="true" />
                {totalClaims > 0 && (
                  <span className="absolute right-px top-0.5 h-[18px] min-w-[18px] rounded-full bg-[var(--cb-coral)] px-[5px] text-center text-[10px] font-bold leading-[18px] text-[#14202a] [.cb[data-palette=mono][data-theme=dark]_&]:bg-[var(--cb-pill)] [.cb[data-palette=mono][data-theme=dark]_&]:text-[var(--cb-on-pill)]">
                    {totalClaims}
                  </span>
                )}
                <span className="cb-tipr">Claims queue</span>
              </button>

              <button
                type="button"
                onClick={() => go("controls")}
                aria-current={view === "controls" ? "page" : undefined}
                aria-label="System controls"
                className="cb-dock-btn"
              >
                <SlidersHorizontal size={18} aria-hidden="true" />
                <span className="cb-tipr">Controls</span>
              </button>

              <button
                type="button"
                onClick={() => go("appearance")}
                aria-current={view === "appearance" ? "page" : undefined}
                aria-label="Appearance"
                className="cb-dock-btn"
              >
                <Palette size={18} aria-hidden="true" />
                <span className="cb-tipr">Appearance</span>
              </button>

              <span
                className="mx-1 my-2.5 w-px bg-white/15 lg:mx-2.5 lg:my-1 lg:h-px lg:w-auto"
                aria-hidden="true"
              />

              <Link
                href="/governance"
                aria-label="Governance console"
                className="cb-dock-btn"
              >
                <ShieldCheck size={18} aria-hidden="true" />
                <span className="cb-tipr">Governance</span>
              </Link>

              <Link
                href="/"
                aria-label="Overview page"
                className="cb-dock-btn max-sm:hidden"
              >
                <Compass size={18} aria-hidden="true" />
                <span className="cb-tipr">Overview</span>
              </Link>

              <button
                type="button"
                onClick={(e) => toggleTheme(e.currentTarget)}
                aria-label={
                  theme === "dark"
                    ? "Switch to light theme"
                    : "Switch to dark theme"
                }
                className="cb-dock-btn"
              >
                {theme === "dark" ? (
                  <Sun size={18} aria-hidden="true" />
                ) : (
                  <Moon size={18} aria-hidden="true" />
                )}
                <span className="cb-tipr">Theme</span>
              </button>
            </motion.nav>
          </div>

          {/* Top Bar */}
          <motion.header
            className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 pb-3 pt-4 sm:px-6 lg:grid-cols-[auto_1fr_auto] lg:gap-4 lg:pb-4 lg:pl-[104px] lg:pr-7 lg:pt-5"
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, ease: EXPO }}
          >
            <button
              type="button"
              onClick={() => go("dashboard")}
              className="inline-flex min-w-0 items-center gap-2.5 rounded-[14px] text-left"
            >
              <span className="grid h-10 w-10 flex-none place-items-center rounded-[13px] bg-[var(--cb-pill)] text-[var(--cb-on-pill)]">
                <Satellite className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="grid min-w-0 leading-[1.2]">
                <b className="truncate text-[16px] font-bold tracking-[-0.02em]">
                  Flood Claim Agent
                </b>
                <small className="cb-muted whitespace-nowrap text-xs max-xl:hidden">
                  Adjuster Console · {user.role}
                </small>
              </span>
            </button>

            <div className="hidden min-w-0 justify-self-center lg:block">
              <PillTabs<ViewId>
                label="Adjuster views"
                value={view}
                onSelect={go}
                items={[
                  { id: "dashboard", label: "Dashboard" },
                  { id: "queue", label: "Claims queue", count: totalClaims },
                  { id: "controls", label: "Controls" },
                  { id: "appearance", label: "Appearance" },
                ]}
              />
            </div>

            <div className="flex items-center gap-2 justify-self-end">
              <Link
                href="/"
                className="cb-btn cb-btn-sm max-md:hidden"
                title="Public overview"
              >
                <Compass size={14} aria-hidden="true" />
                <span>Overview</span>
              </Link>
              <Link
                href="/governance"
                className="cb-btn cb-btn-sm max-sm:hidden"
                title="Trust & Governance Console"
              >
                <ShieldCheck size={14} aria-hidden="true" />
                <span>Governance</span>
              </Link>
              <button
                type="button"
                onClick={onRefresh}
                disabled={loadingQueue}
                className="cb-btn cb-btn-sm"
                aria-label="Refresh claims queue"
                title="Refresh queue"
              >
                <RefreshCw
                  size={14}
                  className={loadingQueue ? "animate-spin" : ""}
                  aria-hidden="true"
                />
                <span className="max-xl:hidden">Refresh</span>
              </button>

              <span
                className="hidden items-center gap-2 rounded-full bg-[var(--cb-glass-2)] py-1 pl-1 pr-3 shadow-[inset_0_0_0_1px_var(--cb-rim)] sm:inline-flex"
                title={`${user.name} (${user.email})`}
              >
                <Avatar name={user.name} size={28} />
                <span className="max-w-[110px] truncate text-xs font-semibold">
                  {user.name}
                </span>
              </span>

              <button
                type="button"
                onClick={onLogout}
                className="cb-btn cb-btn-sm cb-btn-ghost"
                title="Sign out"
              >
                <LogOut size={14} aria-hidden="true" />
                <span className="max-md:hidden">Sign out</span>
              </button>
            </div>
          </motion.header>

          {/* Main Scrollable Content */}
          <main
            ref={mainRef}
            className="cb-scroll min-w-0 flex-1 px-4 pb-[110px] sm:px-6 lg:overflow-y-auto lg:pb-10 lg:pl-[104px] lg:pr-7"
          >
            {/* Title Row + Live Audit Chain Odometer */}
            <div className="mb-4 flex min-h-12 flex-wrap items-center gap-x-6 gap-y-3">
              <RiseTitle key={view} text={viewTitle[view]} />

              <div className="ml-auto flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onVerifyChain}
                  className={`inline-flex h-[34px] items-center gap-2 rounded-full pl-3 pr-3.5 text-[13px] font-semibold transition-transform active:scale-[0.98] ${
                    chainStatus?.valid === false
                      ? "bg-[var(--cb-down-soft)] text-[var(--cb-down)]"
                      : "bg-[var(--cb-mint)] text-[#14202a] [.cb[data-palette=mono][data-theme=dark]_&]:bg-[var(--cb-glass-2)] [.cb[data-palette=mono][data-theme=dark]_&]:text-[var(--cb-text)]"
                  }`}
                  title="Click to verify SHA-256 audit log chain"
                >
                  <span
                    className="cb-ping relative h-[7px] w-[7px] rounded-full bg-current"
                    aria-hidden="true"
                  />
                  <Odometer value={chainEntries} />
                  <span className="font-medium">entries</span>
                  {chainStatus && (
                    <span className="rounded-full bg-black/10 px-1.5 py-0.5 text-[10px] uppercase">
                      {chainStatus.valid ? "verified" : "mismatch"}
                    </span>
                  )}
                </button>
              </div>
            </div>

            {/* Action Feedback Banner */}
            {actionMsg && !dismissedBanner && (
              <div className="cb-pane mb-4 flex items-center justify-between gap-3 px-4 py-2.5 text-[13px]">
                <span className="flex items-center gap-2 font-medium">
                  <Check
                    size={15}
                    className="text-[var(--cb-up)]"
                    aria-hidden="true"
                  />
                  {actionMsg}
                </span>
                <button
                  type="button"
                  onClick={() => setDismissedBanner(true)}
                  className="cb-muted rounded-full p-1 hover:bg-[var(--cb-well)]"
                  aria-label="Dismiss notification"
                >
                  <X size={14} aria-hidden="true" />
                </button>
              </div>
            )}

            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={view}
                exit={{ opacity: 0, y: -8, transition: { duration: 0.18 } }}
              >
                {view === "dashboard" && (
                  <div className="flex flex-col gap-4">
                    {/* Scope Controls */}
                    <motion.div
                      className="flex flex-wrap items-center justify-between gap-2.5"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.55, delay: 0.1 }}
                    >
                      <Segmented<ScopeId>
                        tabs
                        label="Claim scope"
                        items={[
                          { id: "all", label: "All claims" },
                          { id: "pending", label: "Pending human" },
                          { id: "finalized", label: "Finalized" },
                        ]}
                        value={scope}
                        onChange={setScope}
                      />

                      <p className="cb-faint flex items-center gap-1.5 text-[12.5px] max-md:hidden">
                        <Clock size={15} aria-hidden="true" />
                        <span>
                          {flags.agent_enabled ? "AI Engine Active" : "AI Engine Paused"} ·{" "}
                          {flags.demo_mode} radar · {flags.agent_mode}
                        </span>
                      </p>

                      <div className="flex gap-2 max-sm:w-full">
                        <button
                          type="button"
                          className="cb-btn max-sm:flex-1"
                          onClick={() => go("queue")}
                        >
                          <ClipboardList size={15} aria-hidden="true" />
                          <span>Open queue</span>
                        </button>
                        <button
                          type="button"
                          className="cb-btn cb-btn-ink max-sm:flex-1"
                          onClick={exportCsv}
                        >
                          <motion.span
                            key={String(exported)}
                            initial={{ scale: 0.72 }}
                            animate={{ scale: 1 }}
                            transition={{ duration: 0.45, ease: BACK }}
                            className="inline-flex"
                          >
                            {exported ? (
                              <Check size={15} aria-hidden="true" />
                            ) : (
                              <Download size={15} aria-hidden="true" />
                            )}
                          </motion.span>
                          <span>Export CSV</span>
                        </button>
                      </div>
                    </motion.div>

                    <div className="@container">
                      <div className="grid grid-cols-12 gap-4 max-sm:gap-3">
                        {/* 4 KPI Tiles */}
                        <section
                          aria-label="Key queue metrics"
                          className="col-span-12 grid grid-cols-2 gap-4 max-sm:gap-2.5 @[760px]:grid-cols-4"
                        >
                          <KpiTile
                            i={0}
                            tone="sky"
                            label="Active queue claims"
                            tip="Claims in the selected scope ready for triage or adjuster decision."
                            value={scopedClaims.length}
                            format={num}
                            badge={`${counts.fast_track} fast-track`}
                            more="See queue"
                            onMore={() => {
                              setRouteFilter("all");
                              go("queue");
                            }}
                          >
                            <MiniBars
                              values={[
                                counts.fast_track,
                                counts.standard,
                                counts.field_verification,
                                counts.parked,
                              ]}
                              delay={0.35}
                            />
                          </KpiTile>

                          <KpiTile
                            i={1}
                            tone="mint"
                            label="Avg flood share"
                            tip="Mean Sentinel-1 flooded plot area across analyzed claims."
                            value={avgFlood}
                            format={(n) => pctLabel(n, 1)}
                            badge={`${radarScored.length} radar passes`}
                            more="Inspect radar"
                            onMore={() => go("queue")}
                          >
                            <Spark
                              values={radarScored.map((c) => c.flooded_pct ?? 0)}
                              delay={0.35}
                            />
                          </KpiTile>

                          <KpiTile
                            i={2}
                            tone="lemon"
                            label="Fast-track rate"
                            tip="Share of claims meeting low-fraud, high-confidence fast-track criteria."
                            value={fastRatePct}
                            format={(n) => pctLabel(n, 0)}
                            badge={`${fastCountScoped} of ${scopedClaims.length}`}
                            more="Filter fast-track"
                            onMore={() => {
                              setRouteFilter("fast_track");
                              go("queue");
                            }}
                          >
                            <MiniRing
                              share={fastRatePct / 100}
                              delay={0.35}
                            />
                          </KpiTile>

                          <KpiTile
                            i={3}
                            tone="coral"
                            label="Avg fraud risk"
                            tip="Mean automated fraud/EXIF/duplicate risk score (0-100)."
                            value={avgFraud}
                            format={(n) => `${Math.round(n)} / 100`}
                            badge={`${conflictClaims} with conflicts`}
                            badgeTone={conflictClaims > 0 ? "warn" : "up"}
                            more="Review conflicts"
                            onMore={() => {
                              setRouteFilter("field_verification");
                              go("queue");
                            }}
                          >
                            <Equaliser
                              values={fraudScored.map(
                                (c) => (c.fraud_score ?? 0) / 100
                              )}
                              delay={0.35}
                            />
                          </KpiTile>
                        </section>

                        {/* Verification Readiness Gauge */}
                        <Land
                          i={1}
                          className="cb-ocean col-span-12 flex flex-col p-5 max-sm:p-4 @[700px]:grid @[700px]:grid-cols-2 @[700px]:items-center @[700px]:gap-x-6 @[1100px]:col-span-4 @[1100px]:flex"
                          label="Verification readiness"
                        >
                          <header className="mb-3.5 flex min-h-8 items-center @[700px]:col-span-2">
                            <h2 className="flex items-center gap-1.5 text-[15px] font-semibold">
                              Verification readiness{" "}
                              <InfoDot text="Composite score from SHA-256 chain integrity, low evidence conflicts, and active AI engine status." />
                            </h2>
                          </header>
                          <ReadinessGauge
                            score={readinessScore}
                            deltaLabel={
                              chainStatus?.valid === false
                                ? "Chain alert"
                                : "SHA-256 intact"
                            }
                            deltaUp={chainStatus?.valid !== false}
                          />
                          <div className="flex flex-col @[1100px]:contents">
                            <div className="mt-4 grid gap-1">
                              <h3 className="text-sm font-semibold">
                                {conflictClaims === 0
                                  ? "All evidence chains consistent"
                                  : `${conflictClaims} claim${conflictClaims === 1 ? "" : "s"} flagged for conflicts`}
                              </h3>
                              <p className="cb-muted text-[12.5px]">
                                {chainEntries} immutable audit entries ·{" "}
                                {flags.agent_enabled
                                  ? "AI intake & radar orchestration enabled."
                                  : "Global stop switch paused."}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => go("queue")}
                              className="mt-auto inline-flex items-center gap-1.5 self-start pt-3.5 text-[12.5px] font-semibold underline decoration-[var(--cb-line-2)] underline-offset-[3px] hover:decoration-current"
                            >
                              <span>Review queue</span>
                              <ArrowRight size={14} aria-hidden="true" />
                            </button>
                          </div>
                        </Land>

                        {/* Bar Chart with Travelling Lens */}
                        <Land
                          i={2}
                          className="cb-pane col-span-12 p-5 max-sm:p-4 @[1100px]:col-span-8"
                          label="Flood vs fraud bar chart"
                        >
                          <FloodFraudBarChart claims={scopedClaims} />
                        </Land>

                        {/* Route Breakdown Donut */}
                        <Land
                          i={3}
                          className="cb-pane col-span-12 p-5 max-sm:p-4 @[1100px]:col-span-5"
                          label="Route breakdown"
                        >
                          <RouteDonut
                            counts={counts}
                            total={totalClaims}
                            onFilterRoute={(r) => {
                              setRouteFilter(r);
                              go("queue");
                            }}
                          />
                        </Land>

                        {/* Recent Queue Card */}
                        <Land
                          i={4}
                          className="cb-pane col-span-12 flex flex-col p-5 max-sm:p-4 @[1100px]:col-span-7"
                          label="Recent claims"
                        >
                          <header className="mb-3 flex items-center justify-between gap-2">
                            <h2 className="text-[15px] font-semibold">
                              Recent claims
                            </h2>
                            <button
                              type="button"
                              onClick={() => go("queue")}
                              className="cb-muted inline-flex items-center gap-1 text-[12.5px] font-semibold hover:underline"
                            >
                              <span>All {totalClaims} claims</span>
                              <ArrowRight size={13} aria-hidden="true" />
                            </button>
                          </header>

                          {scopedClaims.length === 0 ? (
                            <div className="cb-muted grid flex-1 place-items-center py-8 text-sm">
                              No claims in this scope.
                            </div>
                          ) : (
                            <div className="grid gap-1.5">
                              {scopedClaims.slice(0, 5).map((c) => (
                                <div
                                  key={c.id}
                                  onClick={() => setSelectedClaim(c)}
                                  role="button"
                                  tabIndex={0}
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter" || e.key === " ") {
                                      e.preventDefault();
                                      setSelectedClaim(c);
                                    }
                                  }}
                                  className="cb-row flex cursor-pointer items-center gap-3 rounded-[14px] px-3 py-2.5"
                                >
                                  <Avatar name={c.farmer_masked} size={34} />
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-2">
                                      <b className="truncate text-[13.5px] font-semibold">
                                        {c.farmer_masked}
                                      </b>
                                      <span className="cb-well rounded-full px-2 py-0.5 text-[11px] font-semibold">
                                        {c.claim_code}
                                      </span>
                                    </div>
                                    <p className="cb-faint truncate text-xs">
                                      {c.plot_code} · {c.district} · {c.crop}
                                    </p>
                                  </div>
                                  <div className="text-right max-sm:hidden">
                                    <p className="text-[13px] font-semibold">
                                      {c.flooded_pct !== null
                                        ? `${c.flooded_pct.toFixed(1)}%`
                                        : "—"}
                                    </p>
                                    <p className="cb-faint text-[11px]">
                                      Fraud {c.fraud_score ?? "—"}
                                    </p>
                                  </div>
                                  <Link
                                    href={`/adjuster/claims/${c.id}`}
                                    onClick={(e) => e.stopPropagation()}
                                    className="cb-btn cb-btn-sm"
                                  >
                                    <span>Open</span>
                                    <ExternalLink size={12} aria-hidden="true" />
                                  </Link>
                                </div>
                              ))}
                            </div>
                          )}
                        </Land>
                      </div>
                    </div>
                  </div>
                )}

                {view === "queue" && (
                  <div className="flex flex-col gap-4">
                    {/* 4 Compact KPI Tiles */}
                    <section
                      aria-label="Queue route summary"
                      className="grid grid-cols-2 gap-4 max-sm:gap-2.5 xl:grid-cols-4"
                    >
                      {[
                        {
                          label: "Total claims",
                          value: totalClaims,
                          meta: "All ingested flood claims",
                          sky: true,
                        },
                        {
                          label: "Fast-track",
                          value: counts.fast_track,
                          meta: "High orbital match · 0 conflicts",
                          sky: false,
                        },
                        {
                          label: "Field verification",
                          value: counts.field_verification,
                          meta: "Surveyor / conflict check",
                          sky: false,
                        },
                        {
                          label: "Parked",
                          value: counts.parked,
                          meta: "Awaiting farmer info or lease",
                          sky: false,
                        },
                      ].map((s, i) => (
                        <motion.div
                          key={s.label}
                          className={`${
                            s.sky ? "cb-tile cb-sky" : "cb-pane"
                          } grid min-w-0 content-start gap-1.5 rounded-[22px] px-5 py-[18px] max-sm:p-4`}
                          initial={{ opacity: 0, y: 20, scale: 0.985 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          transition={{
                            duration: 0.75,
                            ease: EXPO,
                            delay: 0.06 + i * 0.06,
                          }}
                        >
                          <p className="cb-muted text-[12.5px] font-semibold">
                            {s.label}
                          </p>
                          <p className="text-[26px] font-semibold leading-[1.1] tracking-[-0.025em] max-sm:text-[22px]">
                            <Count value={s.value} format={num} duration={0.9} />
                          </p>
                          <p className="cb-faint truncate text-[12.5px]">
                            {s.meta}
                          </p>
                        </motion.div>
                      ))}
                    </section>

                    {/* Route Filter + Search */}
                    <div className="flex flex-wrap items-center gap-3">
                      <div className="cb-noscroll -m-[3px] overflow-x-auto p-[3px]">
                        <div className="min-w-max">
                          <Segmented<RouteFilter>
                            tabs
                            label="Route filter"
                            items={[
                              { id: "all", label: "All" },
                              { id: "fast_track", label: "Fast-track" },
                              { id: "standard", label: "Standard review" },
                              {
                                id: "field_verification",
                                label: "Field verification",
                              },
                              { id: "parked", label: "Parked" },
                            ]}
                            value={routeFilter}
                            onChange={setRouteFilter}
                            counts={{
                              all: totalClaims,
                              fast_track: counts.fast_track,
                              standard: counts.standard,
                              field_verification: counts.field_verification,
                              parked: counts.parked,
                            }}
                          />
                        </div>
                      </div>

                      <label className="relative ml-auto min-w-0 flex-[1_1_240px] sm:max-w-[340px]">
                        <span className="sr-only">Search claims</span>
                        <Search
                          size={16}
                          className="cb-faint pointer-events-none absolute left-[13px] top-1/2 -translate-y-1/2"
                          aria-hidden="true"
                        />
                        <input
                          className="cb-input rounded-full pl-9"
                          placeholder="Search claim, farmer, plot or crop"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                        />
                      </label>
                    </div>

                    {/* Queue Table */}
                    <Land i={2} className="cb-pane overflow-hidden" label="Claims table">
                      <div className="cb-scroll overflow-x-auto">
                        <table className="w-full border-collapse text-[13.5px]">
                          <thead>
                            <tr className="cb-muted bg-[var(--cb-surface-2)] text-left text-xs">
                              <th
                                scope="col"
                                className="whitespace-nowrap border-b border-[var(--cb-line)] py-2.5 pl-5 pr-3.5 font-semibold max-sm:pl-4"
                              >
                                Claim
                              </th>
                              <th
                                scope="col"
                                className="whitespace-nowrap border-b border-[var(--cb-line)] px-3.5 py-2.5 font-semibold"
                              >
                                Farmer
                              </th>
                              <th
                                scope="col"
                                className="whitespace-nowrap border-b border-[var(--cb-line)] px-3.5 py-2.5 font-semibold max-md:hidden"
                              >
                                Plot &amp; District
                              </th>
                              <th
                                scope="col"
                                className="whitespace-nowrap border-b border-[var(--cb-line)] px-3.5 py-2.5 font-semibold max-lg:hidden"
                              >
                                Crop
                              </th>
                              <th
                                scope="col"
                                className="whitespace-nowrap border-b border-[var(--cb-line)] px-3.5 py-2.5 text-right font-semibold"
                              >
                                Flooded %
                              </th>
                              <th
                                scope="col"
                                className="whitespace-nowrap border-b border-[var(--cb-line)] px-3.5 py-2.5 text-right font-semibold max-sm:hidden"
                              >
                                Fraud
                              </th>
                              <th
                                scope="col"
                                className="whitespace-nowrap border-b border-[var(--cb-line)] px-3.5 py-2.5 text-right font-semibold max-lg:hidden"
                              >
                                Conflicts
                              </th>
                              <th
                                scope="col"
                                className="whitespace-nowrap border-b border-[var(--cb-line)] px-3.5 py-2.5 font-semibold max-md:hidden"
                              >
                                Route / Status
                              </th>
                              <th
                                scope="col"
                                className="whitespace-nowrap border-b border-[var(--cb-line)] py-2.5 pl-3.5 pr-5 text-right font-semibold max-sm:pr-4"
                              >
                                Dossier
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {filteredQueueClaims.map((c, idx) => (
                              <motion.tr
                                key={c.id}
                                tabIndex={0}
                                onClick={() => setSelectedClaim(c)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter" || e.key === " ") {
                                    e.preventDefault();
                                    setSelectedClaim(c);
                                  }
                                }}
                                className="cb-row cursor-pointer border-b border-[var(--cb-line)] last:border-b-0 focus-visible:outline-offset-[-2px]"
                                initial={{ opacity: 0, y: 8 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{
                                  duration: 0.4,
                                  ease: BACK,
                                  delay: Math.min(idx, 10) * 0.03,
                                }}
                              >
                                <td className="h-[54px] whitespace-nowrap py-1.5 pl-5 pr-3.5 font-semibold max-sm:pl-4">
                                  {c.claim_code}
                                </td>
                                <td className="whitespace-nowrap px-3.5 py-1.5">
                                  <span className="flex items-center gap-2.5 leading-[1.3]">
                                    <Avatar name={c.farmer_masked} size={28} />
                                    <span className="min-w-0">
                                      <b className="block font-semibold">
                                        {c.farmer_masked}
                                      </b>
                                      <small className="cb-faint block text-xs md:hidden">
                                        {c.plot_code} · {c.district}
                                      </small>
                                    </span>
                                  </span>
                                </td>
                                <td className="cb-muted whitespace-nowrap px-3.5 py-1.5 max-md:hidden">
                                  <span className="inline-flex items-center gap-1.5">
                                    <MapPin size={13} aria-hidden="true" />
                                    {c.plot_code} · {c.district}
                                  </span>
                                </td>
                                <td className="whitespace-nowrap px-3.5 py-1.5 capitalize max-lg:hidden">
                                  {c.crop}
                                </td>
                                <td className="whitespace-nowrap px-3.5 py-1.5 text-right font-semibold">
                                  {c.flooded_pct !== null
                                    ? `${c.flooded_pct.toFixed(1)}%`
                                    : "—"}
                                </td>
                                <td className="whitespace-nowrap px-3.5 py-1.5 text-right font-semibold max-sm:hidden">
                                  {c.fraud_score !== null
                                    ? `${c.fraud_score}/100`
                                    : "—"}
                                </td>
                                <td className="whitespace-nowrap px-3.5 py-1.5 text-right max-lg:hidden">
                                  {c.conflicts_count > 0 ? (
                                    <span className="cb-delta is-warn">
                                      {c.conflicts_count}
                                    </span>
                                  ) : (
                                    <span className="cb-faint">0</span>
                                  )}
                                </td>
                                <td className="whitespace-nowrap px-3.5 py-1.5 max-md:hidden">
                                  <StatusDot route={c.route} status={c.status} />
                                </td>
                                <td className="whitespace-nowrap py-1.5 pl-3.5 pr-5 text-right max-sm:pr-4">
                                  <Link
                                    href={`/adjuster/claims/${c.id}`}
                                    onClick={(e) => e.stopPropagation()}
                                    className="cb-btn cb-btn-sm cb-btn-ink"
                                  >
                                    <span>Open dossier</span>
                                    <ArrowRight size={13} aria-hidden="true" />
                                  </Link>
                                </td>
                              </motion.tr>
                            ))}
                          </tbody>
                        </table>

                        {filteredQueueClaims.length === 0 && (
                          <div className="cb-muted grid place-items-center gap-1.5 px-4 py-14 text-center">
                            <b className="font-semibold text-[var(--cb-text)]">
                              {loadingQueue
                                ? "Loading claims queue..."
                                : "No claims match this filter"}
                            </b>
                            <span>
                              {loadingQueue
                                ? "Fetching orbital telemetry and queue records."
                                : "Try switching routes or clearing your search."}
                            </span>
                          </div>
                        )}
                      </div>
                    </Land>
                  </div>
                )}

                {view === "controls" && (
                  <div className="grid gap-4 pb-2">
                    <SetCard
                      i={0}
                      title="Global AI Stop Switch & Modes"
                      sub="Real-time governance controls for intake orchestration and Sentinel-1 radar mode."
                    >
                      <ul className="m-0 grid list-none p-0">
                        <li className="border-b border-[var(--cb-line)] pb-3.5">
                          <Row
                            title="Global AI Stop Switch"
                            desc={
                              flags.agent_enabled
                                ? "AI claim tools and automated dossier pipelines are active."
                                : "All automated AI tools are currently paused."
                            }
                          >
                            <div className="flex items-center gap-3">
                              <span
                                className={`cb-delta ${
                                  flags.agent_enabled ? "" : "is-down"
                                }`}
                              >
                                {flags.agent_enabled ? "Enabled" : "Paused"}
                              </span>
                              <Switch
                                on={flags.agent_enabled}
                                label="Toggle global AI stop switch"
                                onChange={() => onToggleStopSwitch()}
                              />
                            </div>
                          </Row>
                        </li>

                        <li className="border-b border-[var(--cb-line)] py-3.5">
                          <Row
                            title="Sentinel-1 Radar Pipeline"
                            desc="Switch between live Earth Engine queries and precomputed cached SAR scenes."
                          >
                            <Segmented
                              small
                              label="Radar mode"
                              items={[
                                { id: "cached", label: "Cached" },
                                { id: "live", label: "Live" },
                              ]}
                              value={
                                flags.demo_mode === "live" ? "live" : "cached"
                              }
                              onChange={(v) => onToggleMode({ demo_mode: v })}
                            />
                          </Row>
                        </li>

                        <li className="pt-3.5">
                          <Row
                            title="Agent Reasoning Mode"
                            desc="Use LLM extraction & synthesis or deterministic fallback rules."
                          >
                            <Segmented
                              small
                              label="Agent mode"
                              items={[
                                { id: "llm", label: "LLM" },
                                {
                                  id: "deterministic",
                                  label: "Deterministic",
                                },
                              ]}
                              value={
                                flags.agent_mode === "deterministic"
                                  ? "deterministic"
                                  : "llm"
                              }
                              onChange={(v) => onToggleMode({ agent_mode: v })}
                            />
                          </Row>
                        </li>
                      </ul>
                    </SetCard>

                    <SetCard
                      i={1}
                      title="Cryptographic Audit Chain & Operations"
                      sub="Verify SHA-256 append-only decision logs or manage demo data."
                    >
                      <ul className="m-0 grid list-none p-0">
                        <li className="border-b border-[var(--cb-line)] pb-3.5">
                          <Row
                            title="SHA-256 Audit Hash Chain"
                            desc={
                              chainStatus
                                ? `${chainStatus.total_entries} entries · ${
                                    chainStatus.valid
                                      ? "Every entry verified intact."
                                      : "Hash mismatch detected."
                                  }`
                                : "Click verify to validate every log entry hash."
                            }
                          >
                            <button
                              type="button"
                              onClick={onVerifyChain}
                              className="cb-btn cb-btn-ink cb-btn-sm"
                            >
                              {chainStatus?.valid === false ? (
                                <ShieldAlert size={14} aria-hidden="true" />
                              ) : (
                                <ShieldCheck size={14} aria-hidden="true" />
                              )}
                              <span>Verify chain</span>
                            </button>
                          </Row>
                        </li>

                        {user.role === "admin" && (
                          <li className="border-b border-[var(--cb-line)] py-3.5">
                            <Row
                              title="Admin Demo Reseed"
                              desc="Reset and reseed baseline Muzaffargarh plots, radar scenes, and sample claims."
                            >
                              <button
                                type="button"
                                onClick={onReseed}
                                className="cb-btn cb-btn-sm"
                              >
                                <DatabaseZap size={14} aria-hidden="true" />
                                <span>Reseed dataset</span>
                              </button>
                            </Row>
                          </li>
                        )}

                        <li className="pt-3.5">
                          <Row
                            title="Portal Navigation"
                            desc="Jump directly to the Governance security console or public Overview."
                          >
                            <div className="flex flex-wrap gap-2">
                              <Link
                                href="/governance"
                                className="cb-btn cb-btn-sm"
                              >
                                <ShieldCheck size={14} aria-hidden="true" />
                                <span>Governance console</span>
                              </Link>
                              <Link href="/" className="cb-btn cb-btn-sm">
                                <Radar size={14} aria-hidden="true" />
                                <span>Public overview</span>
                              </Link>
                            </div>
                          </Row>
                        </li>
                      </ul>
                    </SetCard>
                  </div>
                )}

                {view === "appearance" && (
                  <div className="grid gap-4 pb-2">
                    <SetCard
                      i={0}
                      title="Appearance"
                      sub="Applies immediately to your Adjuster Console session."
                    >
                      <Row
                        title="Theme"
                        desc="Airy daylight glass by default, or dark obsidian glass for evening reviews."
                      >
                        <Segmented<CorbelTheme>
                          items={[
                            { id: "light", label: "Light" },
                            { id: "dark", label: "Dark" },
                          ]}
                          value={theme}
                          label="Theme"
                          onChange={(t) =>
                            setTheme(
                              t,
                              document.activeElement instanceof HTMLElement
                                ? document.activeElement
                                : null
                            )
                          }
                        />
                      </Row>

                      <div className="border-t border-[var(--cb-line)] pt-4">
                        <Row
                          id="cb-adj-pal"
                          title="Colour palette"
                          desc="Ocean by default. Status indicators preserve semantic contrast across all palettes."
                        >
                          <PalettePicker value={palette} onChange={setPalette} />
                        </Row>
                      </div>
                    </SetCard>
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          </main>
        </div>

        <ClaimSheet
          claim={selectedClaim}
          onClose={() => setSelectedClaim(null)}
        />

        {/* Toast Stack */}
        <div
          className="pointer-events-none fixed inset-x-3 bottom-[92px] z-[90] grid justify-items-center gap-2 lg:bottom-[18px]"
          role="status"
          aria-live="polite"
        >
          <AnimatePresence>
            {toasts.map((t) => (
              <motion.div
                key={t.id}
                layout
                className="pointer-events-auto flex max-w-[min(420px,calc(100vw-36px))] items-center gap-2.5 rounded-full bg-[var(--cb-pill)] py-2.5 pl-2.5 pr-4 text-[13.5px] font-semibold text-[var(--cb-on-pill)] shadow-[var(--cb-shadow-pop)]"
                initial={{ opacity: 0, y: 16, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.98, transition: { duration: 0.2 } }}
                transition={{ duration: 0.45, ease: BACK }}
              >
                <span className="grid h-[26px] w-[26px] flex-none place-items-center rounded-full bg-[var(--cb-mint)] text-[#14202a] shadow-[inset_0_0_0_1px_rgba(0,0,0,.08)] [.cb[data-palette=mono][data-theme=dark]_&]:bg-black/10 [.cb[data-palette=mono][data-theme=dark]_&]:text-[#111111]">
                  <Check size={14} strokeWidth={2.4} aria-hidden="true" />
                </span>
                <span className="truncate">{t.text}</span>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      </div>
    </MotionConfig>
  );
}

export default CorbelAdjusterDashboard;
