"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import {
  Satellite,
  MessageSquare,
  ClipboardCheck,
  ShieldCheck,
} from "lucide-react";
import { CorbelThemeQuickBar } from "@/components/CorbelThemeProvider";

export function AppNav() {
  const pathname = usePathname();

  const isFarmerRoute = pathname.startsWith("/farmer");
  const isStaffRoute =
    pathname.startsWith("/adjuster") || pathname.startsWith("/governance");

  const links = isFarmerRoute
    ? [{ href: "/farmer", label: "Farmer portal", icon: MessageSquare }]
    : isStaffRoute
      ? [
          { href: "/", label: "Overview", icon: Satellite },
          { href: "/adjuster", label: "Adjuster queue", icon: ClipboardCheck },
          { href: "/governance", label: "Governance", icon: ShieldCheck },
        ]
      : [
          { href: "/", label: "Overview", icon: Satellite },
          { href: "/farmer", label: "Farmer portal", icon: MessageSquare },
          { href: "/adjuster", label: "Staff portal", icon: ClipboardCheck },
        ];

  const brandHref = isFarmerRoute ? "/farmer" : "/";

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--cb-line)] bg-[var(--cb-glass-2)] text-[var(--cb-text)] backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6">
        <Link
          href={brandHref}
          className="group flex min-w-0 items-center gap-2.5 text-[var(--cb-text)] transition-opacity hover:opacity-90"
        >
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[12px] bg-[var(--cb-pill)] text-[var(--cb-on-pill)] shadow-sm transition-transform group-hover:scale-[1.03]">
            <Satellite className="h-[18px] w-[18px]" strokeWidth={1.85} />
          </span>
          <span className="flex min-w-0 items-center gap-2">
            <span className="truncate text-[15px] font-bold tracking-[-0.02em] leading-none">
              Flood Claim Agent
            </span>
            <span className="hidden sm:inline-flex items-center rounded-full bg-[var(--cb-well)] px-2 py-0.5 font-mono-code text-[10px] font-semibold uppercase tracking-wider text-[var(--cb-muted)]">
              SAR · AI
            </span>
          </span>
        </Link>

        <div className="flex items-center gap-2.5">
          <nav
            aria-label="Primary"
            className="flex items-center gap-0.5 overflow-x-auto rounded-full bg-[var(--cb-glass)] p-1 shadow-[inset_0_0_0_1px_var(--cb-rim)]"
          >
            {links.map((item) => {
              const active =
                item.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(item.href);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`relative inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs sm:text-[13px] font-semibold transition-colors duration-150 ${
                    active
                      ? "text-[var(--cb-on-pill)]"
                      : "text-[var(--cb-muted)] hover:text-[var(--cb-text)]"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="app-nav-active-pill"
                      transition={{ type: "spring", stiffness: 420, damping: 32 }}
                      className="absolute inset-0 z-0 rounded-full bg-[var(--cb-pill)] shadow-sm"
                    />
                  )}
                  <Icon
                    className={`relative z-10 h-3.5 w-3.5 ${
                      active
                        ? "text-[var(--cb-on-pill)]"
                        : "text-[var(--cb-faint)]"
                    }`}
                    strokeWidth={1.85}
                  />
                  <span className="relative z-10">{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <CorbelThemeQuickBar compact />
        </div>
      </div>
    </header>
  );
}
