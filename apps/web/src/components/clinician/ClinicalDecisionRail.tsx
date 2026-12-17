"use client";

import { useState } from "react";
import type {
  AgentToolTrace,
  ClinicalScoreResult,
  PatientRecord,
  SideEffectLog,
} from "@myhealth/clinical-core";
import {
  Activity,
  AlertOctagon,
  Calculator,
  ChevronDown,
  ChevronUp,
  Cpu,
  MessageSquareQuote,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";

interface ClinicalDecisionRailProps {
  patient: PatientRecord;
  clinicalScores: ClinicalScoreResult[];
  sideEffects: SideEffectLog[];
  toolTraces: AgentToolTrace[];
  safetyAlerts: Array<{ severity: "caution" | "danger"; title: string; detail: string }>;
}

export function ClinicalDecisionRail({
  patient,
  clinicalScores,
  sideEffects,
  toolTraces,
  safetyAlerts,
}: ClinicalDecisionRailProps) {
  const [showTools, setShowTools] = useState(true);

  const tierStyle: Record<ClinicalScoreResult["riskTier"], string> = {
    low: "border-emerald-200 bg-emerald-50 text-emerald-800",
    moderate: "border-amber-200 bg-amber-50 text-amber-800",
    high: "border-orange-200 bg-orange-50 text-orange-800",
    critical: "border-rose-200 bg-rose-50 text-rose-800",
  };

  return (
    <aside className="space-y-4">
      {/* Allergies & Safety Alerts */}
      <section className="rounded-2xl border border-[var(--mh-border)] bg-white p-4 shadow-2xs">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-[var(--mh-muted)]">
          <ShieldAlert className="h-4 w-4 text-rose-600" />
          <span>Clinical Safety Signals</span>
        </div>

        <div className="mt-3">
          <p className="text-[11px] font-semibold text-[var(--mh-muted)]">Recorded Allergies</p>
          {patient.allergies.length === 0 ? (
            <p className="mt-1 text-xs text-emerald-700">No known drug allergies (NKDA)</p>
          ) : (
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {patient.allergies.map((a) => (
                <span
                  key={a}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-800"
                >
                  <AlertOctagon className="h-3.5 w-3.5" />
                  {a}
                </span>
              ))}
            </div>
          )}
        </div>

        {safetyAlerts.length > 0 && (
          <div className="mt-3 space-y-2 border-t border-[var(--mh-border)] pt-3">
            {safetyAlerts.map((al, i) => (
              <div
                key={`${al.title}-${i}`}
                className={`rounded-xl border p-2.5 text-xs ${
                  al.severity === "danger"
                    ? "border-rose-200 bg-rose-50/80 text-rose-900"
                    : "border-amber-200 bg-amber-50/80 text-amber-900"
                }`}
              >
                <p className="font-bold">{al.title}</p>
                <p className="mt-0.5 leading-relaxed opacity-90">{al.detail}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Deterministic MedGemma 2 Clinical Calculators */}
      <section className="rounded-2xl border border-[var(--mh-border)] bg-white p-4 shadow-2xs">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-[var(--mh-muted)]">
            <Calculator className="h-4 w-4 text-[var(--mh-primary)]" />
            <span>Deterministic Scores</span>
          </div>
          <span className="rounded-full bg-[var(--mh-tint)] px-2 py-0.5 text-[10px] font-semibold text-[var(--mh-primary)]">
            Verified Math
          </span>
        </div>

        <div className="mt-3 space-y-2.5">
          {clinicalScores.map((s) => (
            <div
              key={s.calculator}
              className="rounded-xl border border-[var(--mh-border)] bg-[var(--mh-canvas)]/70 p-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-[var(--mh-ink)] tabular-nums">
                  {s.scoreLabel}
                </span>
                <span
                  className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${tierStyle[s.riskTier]}`}
                >
                  {s.riskTier}
                </span>
              </div>
              <p className="mt-1 text-xs font-medium text-[var(--mh-ink)]">{s.interpretation}</p>
              {s.clinicalNotes[0] && (
                <p className="mt-1 text-[11px] leading-relaxed text-[var(--mh-muted)]">
                  {s.clinicalNotes[0]}
                </p>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Pre-Visit Patient Signals (Live from Companion) */}
      <section className="rounded-2xl border border-[var(--mh-border)] bg-white p-4 shadow-2xs">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-[var(--mh-muted)]">
          <MessageSquareQuote className="h-4 w-4 text-[var(--mh-primary)]" />
          <span>Pre-Visit Patient Signals</span>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2 text-center">
          <div className="rounded-xl bg-[var(--mh-canvas)] p-2.5">
            <p className="text-[10px] font-semibold uppercase text-[var(--mh-muted)]">Home BP</p>
            <p className="mt-0.5 text-sm font-bold text-[var(--mh-ink)] tabular-nums">
              {patient.vitals.metrics.avgSystolicMmHg ?? "—"} /{" "}
              {patient.vitals.metrics.avgDiastolicMmHg ?? "—"}
            </p>
          </div>
          <div className="rounded-xl bg-[var(--mh-canvas)] p-2.5">
            <p className="text-[10px] font-semibold uppercase text-[var(--mh-muted)]">
              HR / SpO2
            </p>
            <p className="mt-0.5 text-sm font-bold text-[var(--mh-ink)] tabular-nums">
              {patient.vitals.metrics.restingHeartRateBpm ?? "—"} bpm ·{" "}
              {patient.vitals.metrics.minSpo2Pct ?? "—"}%
            </p>
          </div>
        </div>

        {patient.preVisitQuestions.length > 0 && (
          <div className="mt-3">
            <p className="text-[11px] font-semibold text-[var(--mh-muted)]">
              Patient&apos;s Agenda Questions
            </p>
            <ul className="mt-1.5 space-y-1.5">
              {patient.preVisitQuestions.slice(0, 3).map((q, idx) => (
                <li
                  key={idx}
                  className="rounded-lg bg-[var(--mh-tint-warm)] px-2.5 py-2 text-xs leading-relaxed text-[var(--mh-ink)]"
                >
                  &ldquo;{q}&rdquo;
                </li>
              ))}
            </ul>
          </div>
        )}

        {sideEffects.length > 0 && (
          <div className="mt-3 border-t border-[var(--mh-border)] pt-3">
            <p className="flex items-center gap-1 text-[11px] font-semibold text-[var(--mh-muted)]">
              <Activity className="h-3.5 w-3.5 text-amber-600" />
              <span>Logged Side Effects</span>
            </p>
            <div className="mt-1.5 space-y-1.5">
              {sideEffects.slice(0, 3).map((se) => (
                <div
                  key={se.id}
                  className="rounded-lg border border-amber-200/70 bg-amber-50/50 px-2.5 py-2 text-xs"
                >
                  <span className="font-bold uppercase text-amber-800">{se.severity}: </span>
                  <span className="text-[var(--mh-ink)]">{se.symptomText}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* MedGemma 2 Agentic Tool Execution Audit */}
      {toolTraces.length > 0 && (
        <section className="rounded-2xl border border-[var(--mh-border)] bg-white p-4 shadow-2xs">
          <button
            type="button"
            onClick={() => setShowTools((v) => !v)}
            className="flex w-full items-center justify-between text-left"
          >
            <span className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-[var(--mh-muted)]">
              <Cpu className="h-4 w-4 text-[var(--mh-primary)]" />
              <span>MedGemma Tool Audit ({toolTraces.length})</span>
            </span>
            {showTools ? (
              <ChevronUp className="h-4 w-4 text-[var(--mh-muted)]" />
            ) : (
              <ChevronDown className="h-4 w-4 text-[var(--mh-muted)]" />
            )}
          </button>

          {showTools && (
            <div className="mt-3 space-y-2">
              {toolTraces.map((t) => (
                <div
                  key={t.id}
                  className="rounded-xl border border-[var(--mh-border)] bg-[var(--mh-canvas)] p-2.5 text-[11px]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <code className="font-semibold text-[var(--mh-primary)]">{t.toolName}()</code>
                    <span className="inline-flex items-center gap-1 text-emerald-700">
                      <ShieldCheck className="h-3 w-3" />
                      {t.durationMs}ms
                    </span>
                  </div>
                  <p className="mt-1 text-[var(--mh-muted)]">{t.resultSummary}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </aside>
  );
}
