"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  Calculator,
  FileCheck2,
  Flame,
  Globe,
  HeartPulse,
  Lock,
  ScanBarcode,
  ShieldCheck,
  Smartphone,
  Stethoscope,
} from "lucide-react";

interface AiStatusResponse {
  provider: string;
  configured: boolean;
  mode: string;
  clinicalModel: string;
  patientModel: string;
  zdrEnforced: boolean;
  projectDate: string;
}

export default function HomePage() {
  const [status, setStatus] = useState<AiStatusResponse | null>(null);

  useEffect(() => {
    fetch("/api/ai/status")
      .then((r) => r.json())
      .then((d) => setStatus(d as AiStatusResponse))
      .catch(() => {});
  }, []);

  return (
    <div className="space-y-16 py-6 sm:py-10">
      {/* Calm Clinical Editorial Hero */}
      <section className="relative overflow-hidden rounded-3xl border border-[var(--mh-border)] bg-gradient-to-br from-white via-white to-[var(--mh-tint)] px-6 py-12 sm:px-12 sm:py-16">
        <div className="mx-auto max-w-3xl text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-teal-200 bg-white/90 px-3.5 py-1.5 text-xs font-bold text-[var(--mh-primary)] shadow-2xs">
            <Flame className="h-3.5 w-3.5" />
            <span>Powered by MedGemma 2 on Fireworks AI · HIPAA ZDR</span>
          </div>

          <h1
            className="mt-6 text-4xl font-bold tracking-[-0.03em] text-[var(--mh-ink)] sm:text-6xl sm:leading-[1.06]"
            style={{ fontFamily: '"Plus Jakarta Sans", sans-serif' }}
          >
            Calm clinical intelligence.{" "}
            <span className="text-[var(--mh-primary)]">Clear daily care.</span>
          </h1>

          <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-[var(--mh-muted)] sm:text-lg">
            myHealth connects clinicians and patients in one verified loop — combining ambient
            MedGemma 2 SOAP synthesis and deterministic risk calculators with a warm daily patient
            companion, 7-language letter simplifier, and offline pharmacy safety shield.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
            <Link
              href="/visit"
              className="inline-flex min-h-[48px] items-center gap-2.5 rounded-2xl bg-[var(--mh-primary)] px-6 py-3 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[var(--mh-primary-hover)]"
            >
              <Stethoscope className="h-4 w-4" />
              <span>Start a visit</span>
              <ArrowRight className="h-4 w-4" />
            </Link>

            <Link
              href="/companion"
              className="inline-flex min-h-[48px] items-center gap-2.5 rounded-2xl border border-[var(--mh-border)] bg-white px-6 py-3 text-sm font-bold text-[var(--mh-ink)] shadow-2xs transition-colors hover:border-[var(--mh-primary)] hover:bg-[var(--mh-tint)]/50"
            >
              <Smartphone className="h-4 w-4 text-[var(--mh-primary)]" />
              <span>Open Patient Companion</span>
            </Link>
          </div>
        </div>
      </section>

      {/* Two-Audience Value Proposition */}
      <section className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-3xl border border-[var(--mh-border)] bg-white p-7 shadow-2xs">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--mh-tint)] px-3 py-1 text-xs font-bold text-[var(--mh-primary)]">
            <Stethoscope className="h-3.5 w-3.5" />
            For Clinicians
          </span>
          <h2 className="mt-3 text-2xl font-bold tracking-[-0.02em] text-[var(--mh-ink)]">
            Ambient-to-Sign-off in 3 calm beats.
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[var(--mh-muted)]">
            Walk into the room seeing patient-logged vitals, side effects, and pre-visit questions.
            Capture consultation audio or medical photos, verify evidence-linked SOAP notes and
            deterministic calculators, and publish FHIR R4 care plans in one click.
          </p>
          <ul className="mt-5 space-y-2.5 text-sm text-[var(--mh-ink)]">
            <li className="flex items-center gap-2.5">
              <Calculator className="h-4 w-4 shrink-0 text-[var(--mh-primary)]" />
              <span>Deterministic MedGemma 2 tools: NEWS2, eGFR CKD-EPI 2021, CHA₂DS₂-VASc, BMI</span>
            </li>
            <li className="flex items-center gap-2.5">
              <FileCheck2 className="h-4 w-4 shrink-0 text-[var(--mh-primary)]" />
              <span>Click any SOAP claim to verify its verbatim transcript quote &amp; export FHIR R4</span>
            </li>
            <li className="flex items-center gap-2.5">
              <Lock className="h-4 w-4 shrink-0 text-[var(--mh-primary)]" />
              <span>Automatic 18-identifier HIPAA Safe Harbor &amp; UK NHS Mod-11 PII Firewall</span>
            </li>
          </ul>
        </div>

        <div className="rounded-3xl border border-[var(--mh-border)] bg-white p-7 shadow-2xs">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--mh-tint-warm)] px-3 py-1 text-xs font-bold text-amber-800">
            <HeartPulse className="h-3.5 w-3.5" />
            For Patients &amp; Carers
          </span>
          <h2 className="mt-3 text-2xl font-bold tracking-[-0.02em] text-[var(--mh-ink)]">
            Confidence at home and at the pharmacy counter.
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[var(--mh-muted)]">
            No medical jargon or cluttered portals. Patients see today&apos;s doses with
            anti-double-dose protection, translate hospital letters into 7 languages, verify medicine
            boxes offline, and ask grounded voice questions guarded by 999 / 911 / 111 triage.
          </p>
          <ul className="mt-5 space-y-2.5 text-sm text-[var(--mh-ink)]">
            <li className="flex items-center gap-2.5">
              <ScanBarcode className="h-4 w-4 shrink-0 text-[var(--mh-primary)]" />
              <span>Offline Pharmacy Shield: GS1 2D expiry, strength/MR mismatch &amp; OTC NSAID alerts</span>
            </li>
            <li className="flex items-center gap-2.5">
              <Globe className="h-4 w-4 shrink-0 text-[var(--mh-primary)]" />
              <span>Plain-English glossary &amp; 7-language spoken summaries (EN, YO, UR, ES, PL, PA, AR)</span>
            </li>
            <li className="flex items-center gap-2.5">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--mh-primary)]" />
              <span>Deterministic emergency red-flag guard + offline Emergency ICE Card</span>
            </li>
          </ul>
        </div>
      </section>

      {/* Live Infrastructure Footer */}
      <footer className="flex flex-wrap items-center justify-between gap-4 border-t border-[var(--mh-border)] pt-6 text-xs text-[var(--mh-muted)]">
        <div className="flex flex-wrap items-center gap-5">
          <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--mh-ink)]">
            <Flame className="h-4 w-4 text-[var(--mh-primary)]" />
            <span>
              {status?.mode === "LIVE_FIREWORKS"
                ? `Connected to Fireworks AI (${status.clinicalModel.split("/").pop()})`
                : status?.mode === "LOCAL_FALLBACK"
                  ? "Serving with the local clinical engine"
                  : status?.mode === "UNVERIFIED"
                    ? "Fireworks status could not be verified"
                    : "Fireworks MedGemma 2 Ready · Running Deterministic Clinical Sandbox"}
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Lock className="h-3.5 w-3.5 text-[var(--mh-primary)]" />
            <span>Zero Data Retention (ZDR) · Started 2026-12-17</span>
          </span>
        </div>
        <span>
          Clinician-in-the-loop companion. Not an autonomous diagnostic device. Call 999 / 911 in an
          emergency.
        </span>
      </footer>
    </div>
  );
}
