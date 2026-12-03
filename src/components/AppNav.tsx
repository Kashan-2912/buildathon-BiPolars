"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Satellite,
  MessageSquare,
  ClipboardCheck,
  ShieldCheck,
} from "lucide-react";

export function AppNav() {
  const pathname = usePathname();

  const links = [
    { href: "/", label: "Overview", icon: Satellite },
    { href: "/farmer", label: "Farmer chat", icon: MessageSquare },
    { href: "/adjuster", label: "Adjuster queue", icon: ClipboardCheck },
    { href: "/governance", label: "Governance", icon: ShieldCheck },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-[#1A1D1F]/10 bg-[#F7F5F0]/95 backdrop-blur-sm">
      <div className="mx-auto flex h-15 max-w-[1440px] items-center justify-between gap-4 px-6">
        <Link
          href="/"
          className="flex items-center gap-2.5 text-[#1A1D1F] transition-colors duration-150 hover:text-[#0F5C7A]"
        >
          <Satellite className="h-[18px] w-[18px] text-[#0F5C7A]" strokeWidth={1.5} />
          <span className="text-[16px] font-medium tracking-[-0.01em] leading-none">
            Flood Claim Agent
          </span>
        </Link>

        <nav className="flex items-center gap-1 overflow-x-auto">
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
                className={`inline-flex h-9 shrink-0 items-center gap-2 rounded-lg px-3 text-sm transition-colors duration-150 ${
                  active
                    ? "bg-[#EAE6DD] font-medium text-[#1A1D1F]"
                    : "font-normal text-[#525860] hover:bg-[#F0EDE6] hover:text-[#1A1D1F]"
                }`}
              >
                <Icon
                  className={`h-4 w-4 ${active ? "text-[#0F5C7A]" : "text-[#717780]"}`}
                  strokeWidth={1.5}
                />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
