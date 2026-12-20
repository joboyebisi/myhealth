"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Activity, Flame, HeartPulse, Mic, ShieldCheck, Smartphone, Stethoscope } from "lucide-react";

interface AiStatus {
  configured: boolean;
  mode: string;
  clinicalModel: string;
  zdrEnforced: boolean;
}

export function TopNav() {
  const pathname = usePathname();
  const [status, setStatus] = useState<AiStatus | null>(null);

  useEffect(() => {
    fetch("/api/ai/status")
      .then((r) => r.json())
      .then((d) => setStatus(d as AiStatus))
      .catch(() => {});
  }, []);

  const navItems = [
    { href: "/visit", label: "Visit", icon: Mic },
    { href: "/clinician", label: "Clinician", icon: Stethoscope },
    { href: "/companion", label: "Patient Companion", icon: Smartphone },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--mh-border)] bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 w-full max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-6">
          <Link href="/" className="group flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--mh-primary)] text-white shadow-sm transition-transform duration-150 group-hover:scale-[1.03]">
              <HeartPulse className="h-5 w-5" strokeWidth={2.2} />
            </span>
            <div className="leading-tight">
              <span className="block text-base font-bold tracking-[-0.02em] text-[var(--mh-ink)]">
                myHealth
              </span>
              <span className="hidden text-[11px] font-medium text-[var(--mh-muted)] sm:block">
                Visit, plan, daily care
              </span>
            </div>
          </Link>

          <nav className="flex items-center gap-1 rounded-xl bg-[var(--mh-canvas)] p-1">
            {navItems.map(({ href, label, icon: Icon }) => {
              const active = pathname?.startsWith(href);
              return (
                <Link
                  key={href}
                  href={href}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-semibold transition-colors ${
                    active
                      ? "bg-white text-[var(--mh-primary)] shadow-xs"
                      : "text-[var(--mh-muted)] hover:text-[var(--mh-ink)]"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="hidden items-center gap-2.5 md:flex">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
              status?.mode === "LIVE_FIREWORKS"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : status?.mode === "LOCAL_FALLBACK"
                  ? "border-amber-200 bg-amber-50 text-amber-900"
                  : "border-teal-200 bg-[var(--mh-tint)] text-[var(--mh-primary)]"
            }`}
            title={status?.clinicalModel || "MedGemma 2 on Fireworks AI"}
          >
            <Flame className="h-3.5 w-3.5" />
            <span>
              {status?.mode === "LIVE_FIREWORKS"
                ? "Fireworks MedGemma 2 Live"
                : status?.mode === "LOCAL_FALLBACK"
                  ? "Local clinical engine"
                  : status?.mode === "UNVERIFIED"
                    ? "Fireworks status unavailable"
                    : "MedGemma 2 Ready (Sandbox)"}
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--mh-border)] bg-white px-3 py-1 text-xs font-medium text-[var(--mh-muted)]">
            <ShieldCheck className="h-3.5 w-3.5 text-[var(--mh-primary)]" />
            <span>HIPAA ZDR</span>
          </span>
          <span className="inline-flex items-center gap-1 text-xs text-[var(--mh-muted)] tabular-nums">
            <Activity className="h-3.5 w-3.5 text-emerald-600" />
            <span>2026-12-17</span>
          </span>
        </div>
      </div>
    </header>
  );
}
