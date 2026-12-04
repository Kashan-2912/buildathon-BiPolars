"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { flushSync } from "react-dom";
import { Moon, Sun } from "lucide-react";
import { cn } from "@/components/ui/MotionPrimitives";

export type CorbelPalette = "ocean" | "sage" | "pastel" | "mono";
export type CorbelTheme = "light" | "dark";

const THEME_KEY = "fca_corbel_theme";
const PALETTE_KEY = "fca_corbel_palette";

const PALETTE_CYCLE: CorbelPalette[] = ["ocean", "sage", "pastel", "mono"];

const PALETTE_META: Record<
  CorbelPalette,
  { label: string; sw: [string, string, string, string] }
> = {
  ocean: { label: "Ocean", sw: ["#173f5f", "#9fcbef", "#9fdce0", "#8fc6d6"] },
  sage: { label: "Sage", sw: ["#234a3a", "#bfe0c4", "#ece2a8", "#e9c9a7"] },
  pastel: { label: "Pastel", sw: ["#a9d2f1", "#a7e1ca", "#f1e08f", "#f6b4a3"] },
  mono: { label: "Mono", sw: ["#121212", "#ffffff", "#e2e2de", "#a6a6a1"] },
};

export interface CorbelThemeContextValue {
  theme: CorbelTheme;
  palette: CorbelPalette;
  setTheme: (next: CorbelTheme, anchorEl?: HTMLElement | null) => void;
  toggleTheme: (anchorEl?: HTMLElement | null) => void;
  setPalette: (next: CorbelPalette) => void;
}

const CorbelThemeContext = createContext<CorbelThemeContextValue | null>(null);

function isValidTheme(v: string | null): v is CorbelTheme {
  return v === "light" || v === "dark";
}

function isValidPalette(v: string | null): v is CorbelPalette {
  return v === "ocean" || v === "sage" || v === "pastel" || v === "mono";
}

export function CorbelThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<CorbelTheme>("light");
  const [palette, setPaletteState] = useState<CorbelPalette>("ocean");

  useEffect(() => {
    try {
      const savedTheme = window.localStorage.getItem(THEME_KEY);
      if (isValidTheme(savedTheme)) setThemeState(savedTheme);
      const savedPalette = window.localStorage.getItem(PALETTE_KEY);
      if (isValidPalette(savedPalette)) setPaletteState(savedPalette);
    } catch {
      /* ignore storage errors */
    }
  }, []);

  const setTheme = useCallback(
    (next: CorbelTheme, anchorEl?: HTMLElement | null) => {
      if (next === theme) return;
      try {
        window.localStorage.setItem(THEME_KEY, next);
      } catch {
        /* ignore */
      }

      const flip = () => {
        flushSync(() => {
          setThemeState(next);
        });
      };

      const reduce =
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const doc =
        typeof document !== "undefined"
          ? (document as Document & {
              startViewTransition?: (cb: () => void) => {
                ready: Promise<void>;
              };
            })
          : null;

      if (!doc?.startViewTransition || reduce) {
        setThemeState(next);
        return;
      }

      let x = window.innerWidth / 2;
      let y = 28;
      if (anchorEl) {
        const r = anchorEl.getBoundingClientRect();
        x = r.left + r.width / 2;
        y = r.top + r.height / 2;
      }
      const end = Math.hypot(
        Math.max(x, window.innerWidth - x),
        Math.max(y, window.innerHeight - y)
      );

      try {
        doc
          .startViewTransition(flip)
          .ready.then(() => {
            document.documentElement.animate(
              {
                clipPath: [
                  `circle(0px at ${x}px ${y}px)`,
                  `circle(${end}px at ${x}px ${y}px)`,
                ],
              },
              {
                duration: 600,
                easing: "cubic-bezier(.65,0,.35,1)",
                pseudoElement: "::view-transition-new(root)",
              }
            );
          })
          .catch(() => {});
      } catch {
        setThemeState(next);
      }
    },
    [theme]
  );

  const toggleTheme = useCallback(
    (anchorEl?: HTMLElement | null) => {
      setTheme(theme === "dark" ? "light" : "dark", anchorEl);
    },
    [theme, setTheme]
  );

  const setPalette = useCallback((next: CorbelPalette) => {
    setPaletteState(next);
    try {
      window.localStorage.setItem(PALETTE_KEY, next);
    } catch {
      /* ignore */
    }
  }, []);

  const value = useMemo<CorbelThemeContextValue>(
    () => ({
      theme,
      palette,
      setTheme,
      toggleTheme,
      setPalette,
    }),
    [theme, palette, setTheme, toggleTheme, setPalette]
  );

  return (
    <CorbelThemeContext.Provider value={value}>
      {children}
    </CorbelThemeContext.Provider>
  );
}

export function useCorbelTheme(): CorbelThemeContextValue {
  const ctx = useContext(CorbelThemeContext);
  if (!ctx) {
    throw new Error("useCorbelTheme must be used inside <CorbelThemeProvider>");
  }
  return ctx;
}

export interface CorbelShellProps {
  children: ReactNode;
  className?: string;
  dir?: "ltr" | "rtl";
  lang?: string;
}

export function CorbelShell({
  children,
  className,
  dir,
  lang,
}: CorbelShellProps) {
  const { theme, palette } = useCorbelTheme();
  return (
    <div
      data-theme={theme}
      data-palette={palette}
      dir={dir}
      lang={lang}
      className={cn(
        "cb relative isolate min-h-screen w-full overflow-x-clip",
        className
      )}
    >
      <div
        className="cb-mesh pointer-events-none fixed inset-0 -z-10 overflow-hidden"
        aria-hidden="true"
      >
        <i />
        <i />
        <i />
      </div>
      {children}
    </div>
  );
}

export interface CorbelThemeQuickBarProps {
  compact?: boolean;
  className?: string;
}

export function CorbelThemeQuickBar({
  compact = false,
  className,
}: CorbelThemeQuickBarProps) {
  const { theme, palette, toggleTheme, setPalette } = useCorbelTheme();
  const meta = PALETTE_META[palette];

  const cyclePalette = () => {
    const idx = PALETTE_CYCLE.indexOf(palette);
    const next = PALETTE_CYCLE[(idx + 1) % PALETTE_CYCLE.length] ?? "ocean";
    setPalette(next);
  };

  return (
    <div
      dir="ltr"
      className={cn("inline-flex items-center gap-1.5", className)}
    >
      <button
        type="button"
        onClick={cyclePalette}
        title={`Corbel palette: ${meta.label} (click to switch)`}
        aria-label={`Switch palette (current: ${meta.label})`}
        className={cn(
          "inline-flex items-center gap-2 rounded-full bg-[var(--cb-glass-2)] text-xs font-semibold text-[var(--cb-text)] shadow-[inset_0_0_0_1px_var(--cb-line-2)] transition-colors hover:bg-[var(--cb-glass-3)]",
          compact ? "h-8 px-2.5" : "h-9 px-3"
        )}
      >
        <span
          aria-hidden="true"
          className="grid h-4 w-4 shrink-0 grid-cols-2 overflow-hidden rounded-[5px] shadow-[inset_0_0_0_1px_rgba(0,0,0,0.12)]"
        >
          {meta.sw.map((c) => (
            <i key={c} style={{ background: c }} />
          ))}
        </span>
        {!compact && <span>{meta.label}</span>}
      </button>

      <button
        type="button"
        onClick={(e) => toggleTheme(e.currentTarget)}
        title={
          theme === "dark" ? "Switch to light theme" : "Switch to dark theme"
        }
        aria-label={
          theme === "dark" ? "Switch to light theme" : "Switch to dark theme"
        }
        className={cn(
          "inline-flex items-center justify-center rounded-full bg-[var(--cb-glass-2)] text-[var(--cb-text)] shadow-[inset_0_0_0_1px_var(--cb-line-2)] transition-colors hover:bg-[var(--cb-glass-3)]",
          compact ? "h-8 w-8" : "h-9 w-9"
        )}
      >
        {theme === "dark" ? (
          <Sun className="h-4 w-4" aria-hidden="true" />
        ) : (
          <Moon className="h-4 w-4" aria-hidden="true" />
        )}
      </button>
    </div>
  );
}
