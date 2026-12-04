"use client";

import { useId, type MouseEvent, type ReactNode } from "react";
import { motion } from "framer-motion";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { Globe } from "lucide-react";

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

const EASE_OUT_EXPO: [number, number, number, number] = [0.22, 1, 0.36, 1];

export interface FadeInProps {
  children: ReactNode;
  delay?: number;
  y?: number;
  className?: string;
}

export function FadeIn({
  children,
  delay = 0,
  y = 10,
  className,
}: FadeInProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.36, delay, ease: EASE_OUT_EXPO }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export interface StaggerGroupProps {
  children: ReactNode;
  className?: string;
  stagger?: number;
}

export function StaggerGroup({
  children,
  className,
  stagger = 0.05,
}: StaggerGroupProps) {
  return (
    <motion.div
      initial="hidden"
      animate="visible"
      variants={{
        hidden: {},
        visible: {
          transition: {
            staggerChildren: stagger,
          },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export interface StaggerItemProps {
  children: ReactNode;
  className?: string;
}

export function StaggerItem({ children, className }: StaggerItemProps) {
  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 8 },
        visible: {
          opacity: 1,
          y: 0,
          transition: { duration: 0.34, ease: EASE_OUT_EXPO },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export interface SaaSCardProps {
  children: ReactNode;
  className?: string;
  interactive?: boolean;
  dark?: boolean;
  onClick?: () => void;
}

export function SaaSCard({
  children,
  className,
  interactive = false,
  dark = false,
  onClick,
}: SaaSCardProps) {
  const baseClasses = dark
    ? "rounded-2xl border border-white/10 bg-[#0B1220] text-slate-100 shadow-[0_12px_32px_-8px_rgba(2,6,23,0.55)]"
    : "rounded-2xl border border-slate-200/85 bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_18px_-6px_rgba(15,23,42,0.06)]";

  const interactiveClasses = interactive
    ? dark
      ? "transition-[border-color,box-shadow] duration-200 hover:border-teal-400/35 hover:shadow-[0_16px_36px_-8px_rgba(15,118,110,0.22)]"
      : "transition-[border-color,box-shadow] duration-200 hover:border-slate-300 hover:shadow-[0_8px_24px_-6px_rgba(15,23,42,0.1)]"
    : "";

  if (interactive) {
    return (
      <motion.div
        whileHover={{ y: -2 }}
        transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
        onClick={onClick}
        className={cn(baseClasses, interactiveClasses, className)}
      >
        {children}
      </motion.div>
    );
  }

  return (
    <div onClick={onClick} className={cn(baseClasses, className)}>
      {children}
    </div>
  );
}

export interface AnimatedTabItem<T extends string> {
  id: T;
  label: ReactNode;
  badge?: ReactNode;
  icon?: ReactNode;
}

export interface AnimatedTabsProps<T extends string> {
  items: Array<AnimatedTabItem<T>>;
  activeId: T;
  onChange: (id: T) => void;
  layoutId: string;
  className?: string;
  size?: "sm" | "md";
}

export function AnimatedTabs<T extends string>({
  items,
  activeId,
  onChange,
  layoutId,
  className,
  size = "md",
}: AnimatedTabsProps<T>) {
  const paddingClass =
    size === "sm" ? "px-2.5 py-1.5 text-xs" : "px-3.5 py-2 text-xs sm:text-sm";

  return (
    <div
      role="tablist"
      className={cn(
        "inline-flex flex-wrap items-center gap-1 rounded-xl border border-slate-200/80 bg-slate-100/80 p-1",
        className
      )}
    >
      {items.map((item) => {
        const isActive = item.id === activeId;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(item.id)}
            className={cn(
              "relative inline-flex items-center gap-1.5 rounded-lg font-medium transition-colors duration-150 select-none cursor-pointer",
              paddingClass,
              isActive
                ? "text-slate-900"
                : "text-slate-600 hover:text-slate-900"
            )}
          >
            {isActive && (
              <motion.span
                layoutId={layoutId}
                transition={{ type: "spring", stiffness: 440, damping: 34 }}
                className="absolute inset-0 z-0 rounded-lg bg-white shadow-[0_1px_2px_rgba(15,23,42,0.08)] ring-1 ring-slate-200/70"
              />
            )}
            <span className="relative z-10 inline-flex items-center gap-1.5">
              {item.icon && (
                <span
                  className={cn(
                    "inline-flex shrink-0",
                    isActive ? "text-[#0F766E]" : "text-slate-400"
                  )}
                >
                  {item.icon}
                </span>
              )}
              <span>{item.label}</span>
              {item.badge !== undefined && item.badge !== null && (
                <span
                  className={cn(
                    "inline-flex items-center justify-center rounded-full px-1.5 py-0.5 font-mono-code tabular text-[10px] leading-none font-semibold",
                    isActive
                      ? "bg-[#0F766E]/10 text-[#0F766E]"
                      : "bg-slate-200/80 text-slate-600"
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
  );
}

export type StatusPulseColor = "emerald" | "amber" | "rose" | "teal";

export interface StatusPulseProps {
  color?: StatusPulseColor;
  label?: ReactNode;
  className?: string;
}

const PULSE_STYLES: Record<
  StatusPulseColor,
  { ping: string; dot: string; text: string }
> = {
  emerald: {
    ping: "bg-emerald-400",
    dot: "bg-[#059669]",
    text: "text-emerald-700",
  },
  amber: {
    ping: "bg-amber-400",
    dot: "bg-[#D97706]",
    text: "text-amber-700",
  },
  rose: {
    ping: "bg-rose-400",
    dot: "bg-[#DC2626]",
    text: "text-rose-700",
  },
  teal: {
    ping: "bg-teal-400",
    dot: "bg-[#0F766E]",
    text: "text-[#0F766E]",
  },
};

export function StatusPulse({
  color = "emerald",
  label,
  className,
}: StatusPulseProps) {
  const palette = PULSE_STYLES[color];
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <span className="relative flex h-2 w-2 shrink-0">
        <span
          className={cn(
            "absolute inline-flex h-full w-full animate-ping rounded-full opacity-70",
            palette.ping
          )}
        />
        <span
          className={cn(
            "relative inline-flex h-2 w-2 rounded-full",
            palette.dot
          )}
        />
      </span>
      {label !== undefined && label !== null && (
        <span className={cn("text-xs font-medium", palette.text)}>{label}</span>
      )}
    </span>
  );
}

export type AnimatedIconButtonVariant = "ghost" | "outline" | "primary" | "dark";

export interface AnimatedIconButtonProps {
  children: ReactNode;
  onClick?: (e: MouseEvent<HTMLButtonElement>) => void;
  disabled?: boolean;
  active?: boolean;
  title?: string;
  className?: string;
  variant?: AnimatedIconButtonVariant;
  type?: "button" | "submit" | "reset";
}

export function AnimatedIconButton({
  children,
  onClick,
  disabled = false,
  active = false,
  title,
  className,
  variant = "outline",
  type = "button",
}: AnimatedIconButtonProps) {
  const variantClasses: Record<AnimatedIconButtonVariant, string> = {
    ghost: active
      ? "bg-[#0F766E]/10 text-[#0F766E]"
      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
    outline: active
      ? "border border-[#0F766E]/35 bg-[#0F766E]/10 text-[#0F766E]"
      : "border border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50",
    primary:
      "bg-[#0F766E] text-white shadow-sm hover:bg-[#0D5E58] border border-transparent",
    dark: active
      ? "border border-teal-400/40 bg-teal-500/20 text-teal-200"
      : "border border-white/10 bg-white/5 text-slate-200 hover:bg-white/10 hover:border-white/20",
  };

  return (
    <motion.button
      type={type}
      title={title}
      aria-label={title}
      disabled={disabled}
      onClick={onClick}
      whileHover={disabled ? undefined : { scale: 1.03 }}
      whileTap={disabled ? undefined : { scale: 0.94 }}
      transition={{ duration: 0.14 }}
      className={cn(
        "inline-flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-medium transition-colors duration-150 cursor-pointer disabled:cursor-not-allowed disabled:opacity-45",
        variantClasses[variant],
        className
      )}
    >
      {children}
    </motion.button>
  );
}

export type ScoreGaugeTone = "auto" | "emerald" | "amber" | "rose" | "teal";

export interface ScoreGaugeProps {
  value: number;
  max?: number;
  label?: string;
  tone?: ScoreGaugeTone;
  className?: string;
}

export function ScoreGauge({
  value,
  max = 100,
  label,
  tone = "auto",
  className,
}: ScoreGaugeProps) {
  const safeMax = max > 0 ? max : 100;
  const clamped = Math.max(0, Math.min(value, safeMax));
  const pct = (clamped / safeMax) * 100;

  const resolvedTone: Exclude<ScoreGaugeTone, "auto"> =
    tone === "auto"
      ? pct <= 25
        ? "emerald"
        : pct <= 60
          ? "amber"
          : "rose"
      : tone;

  const toneMap: Record<
    Exclude<ScoreGaugeTone, "auto">,
    { stroke: string; text: string; badge: string }
  > = {
    emerald: {
      stroke: "#059669",
      text: "text-[#059669]",
      badge: "bg-emerald-50 text-emerald-700 border-emerald-200/80",
    },
    amber: {
      stroke: "#D97706",
      text: "text-[#D97706]",
      badge: "bg-amber-50 text-amber-700 border-amber-200/80",
    },
    rose: {
      stroke: "#DC2626",
      text: "text-[#DC2626]",
      badge: "bg-rose-50 text-rose-700 border-rose-200/80",
    },
    teal: {
      stroke: "#0F766E",
      text: "text-[#0F766E]",
      badge: "bg-teal-50 text-[#0F766E] border-teal-200/80",
    },
  };

  const style = toneMap[resolvedTone];
  const radius = 30;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (pct / 100) * circumference;
  const displayVal = Number.isInteger(value) ? String(value) : value.toFixed(1);

  return (
    <div className={cn("inline-flex items-center gap-3.5", className)}>
      <div className="relative flex h-[76px] w-[76px] shrink-0 items-center justify-center">
        <svg
          className="h-full w-full -rotate-90"
          viewBox="0 0 76 76"
          aria-hidden="true"
        >
          <circle
            cx="38"
            cy="38"
            r={radius}
            fill="none"
            stroke="rgba(15, 23, 42, 0.08)"
            strokeWidth="6"
          />
          <motion.circle
            cx="38"
            cy="38"
            r={radius}
            fill="none"
            stroke={style.stroke}
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray={circumference}
            initial={{ strokeDashoffset: circumference }}
            animate={{ strokeDashoffset: dashOffset }}
            transition={{ duration: 0.7, ease: EASE_OUT_EXPO }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span
            className={cn(
              "font-mono-code tabular text-lg font-semibold leading-none",
              style.text
            )}
          >
            {displayVal}
          </span>
          <span className="mt-0.5 font-mono-code tabular text-[10px] text-slate-400">
            /{safeMax}
          </span>
        </div>
      </div>

      {label && (
        <div className="min-w-0">
          <div className="text-xs font-medium text-slate-500">{label}</div>
          <span
            className={cn(
              "mt-1 inline-flex items-center rounded-md border px-2 py-0.5 font-mono-code tabular text-[11px] font-semibold",
              style.badge
            )}
          >
            {Math.round(pct)}%
          </span>
        </div>
      )}
    </div>
  );
}

export interface LanguageToggleProps {
  lang: "ur" | "en";
  onChange: (lang: "ur" | "en") => void;
  className?: string;
}

export function LanguageToggle({
  lang,
  onChange,
  className,
}: LanguageToggleProps) {
  const pillId = useId();

  return (
    <div
      dir="ltr"
      role="group"
      aria-label="Language switcher"
      className={cn(
        "inline-flex items-center gap-0.5 rounded-xl border border-slate-200/90 bg-slate-100/90 p-0.5 shadow-inner",
        className
      )}
    >
      <span className="hidden sm:inline-flex items-center pl-2 pr-1 text-slate-400">
        <Globe className="h-3.5 w-3.5" strokeWidth={1.75} />
      </span>

      {(
        [
          { id: "ur", text: "اردو", isUrdu: true },
          { id: "en", text: "EN", isUrdu: false },
        ] as const
      ).map((opt) => {
        const isActive = lang === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => onChange(opt.id)}
            aria-pressed={isActive}
            className={cn(
              "relative inline-flex h-7 items-center justify-center rounded-lg px-2.5 text-xs font-semibold transition-colors duration-150 cursor-pointer",
              opt.isUrdu && "font-urdu text-[13px] leading-none",
              isActive
                ? "text-white"
                : "text-slate-600 hover:text-slate-900"
            )}
          >
            {isActive && (
              <motion.span
                layoutId={`lang-toggle-${pillId}`}
                transition={{ type: "spring", stiffness: 460, damping: 34 }}
                className="absolute inset-0 z-0 rounded-lg bg-[#0F766E] shadow-sm"
              />
            )}
            <span className="relative z-10">{opt.text}</span>
          </button>
        );
      })}
    </div>
  );
}
