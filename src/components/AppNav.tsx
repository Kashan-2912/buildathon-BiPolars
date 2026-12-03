"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Satellite, MessageSquare, ShieldCheck, ClipboardCheck } from "lucide-react";

export function AppNav() {
  const pathname = usePathname();

  const links = [
    { href: "/", label: "Overview", icon: Satellite },
    { href: "/farmer", label: "Farmer Chat (Urdu)", icon: MessageSquare },
    { href: "/adjuster", label: "Adjuster Workbench", icon: ClipboardCheck },
    { href: "/governance", label: "Governance & Red Team", icon: ShieldCheck },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <Link href="/" className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0072B2] text-white shadow-sm">
            <Satellite className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-bold tracking-tight text-slate-900">
              Flood Claim Agent
            </div>
            <div className="text-[11px] font-medium text-slate-500">
              Sentinel-1 SAR · Gemini Multimodal · Human-in-the-Loop
            </div>
          </div>
        </Link>

        <nav className="flex flex-wrap items-center gap-1.5">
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
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? "bg-[#0072B2] text-white shadow-sm"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
