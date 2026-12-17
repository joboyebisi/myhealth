"use client";

import { useState } from "react";
import {
  evaluateDoseSafety,
  type AdherenceLog,
  type CarePackage,
  type MedicationInstruction,
  type PatientRecord,
  type SideEffectLog,
} from "@myhealth/clinical-core";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  HeartHandshake,
  Pill,
  Send,
  ShieldAlert,
  Volume2,
} from "lucide-react";

interface TodayCareTabProps {
  patient: PatientRecord;
  carePackage: CarePackage;
  adherenceLogs: AdherenceLog[];
  onLogDose: (med: MedicationInstruction) => { allowed: boolean; message: string };
  onLogSideEffect: (entry: Omit<SideEffectLog, "id" | "loggedAt">) => void;
  onSpeak: (text: string) => void;
}

export function TodayCareTab({
  patient,
  carePackage,
  adherenceLogs,
  onLogDose,
  onLogSideEffect,
  onSpeak,
}: TodayCareTabProps) {
  const [doseBanner, setDoseBanner] = useState<{ blocked: boolean; text: string } | null>(null);
  const [symptomText, setSymptomText] = useState("");
  const [severity, setSeverity] = useState<"mild" | "moderate" | "severe">("mild");
  const [sideEffectSent, setSideEffectSent] = useState(false);

  const activeMeds = carePackage.medications.filter((m) => m.active);
  const totalScheduledToday = activeMeds.reduce((acc, m) => acc + m.scheduleTimes.length, 0);
  const takenTodayCount = adherenceLogs.filter((l) => l.status === "TAKEN").length;
  const pct =
    totalScheduledToday > 0
      ? Math.min(100, Math.round((takenTodayCount / totalScheduledToday) * 100))
      : 100;

  const handleTapDose = (med: MedicationInstruction) => {
    const res = onLogDose(med);
    setDoseBanner({ blocked: !res.allowed, text: res.message });
  };

  const handleSubmitSideEffect = (e: React.FormEvent) => {
    e.preventDefault();
    if (!symptomText.trim()) return;
    onLogSideEffect({
      patientId: patient.id,
      symptomText: symptomText.trim(),
      severity,
      linkedMedIds: activeMeds.slice(0, 1).map((m) => m.id),
      sharedWithClinician: true,
    });
    setSymptomText("");
    setSideEffectSent(true);
    setTimeout(() => setSideEffectSent(false), 3500);
  };

  return (
    <div className="space-y-5">
      {/* Warm Daily Hero Banner */}
      <section className="rounded-3xl border border-[var(--mh-border)] bg-gradient-to-br from-white via-white to-[var(--mh-tint)] p-6 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="max-w-xl">
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--mh-primary)]">
              Today · Thursday 17 December 2026
            </p>
            <h2 className="mt-1 text-2xl font-bold tracking-[-0.02em] text-[var(--mh-ink)]">
              Good morning, {patient.fullName.split(" ")[0]}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--mh-muted)]">
              {carePackage.summaryPlain}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onSpeak(carePackage.summaryPlain)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--mh-border)] bg-white px-3.5 py-2 text-xs font-bold text-[var(--mh-ink)] shadow-2xs hover:border-[var(--mh-primary)] hover:text-[var(--mh-primary)]"
              >
                <Volume2 className="h-4 w-4 text-[var(--mh-primary)]" />
                <span>Listen aloud</span>
              </button>
              <span className="text-xs text-[var(--mh-muted)]">
                Confirmed by <strong>{carePackage.clinicianName}</strong>
              </span>
            </div>
          </div>

          {/* Calm Adherence Progress Card */}
          <div className="flex min-w-[170px] flex-col items-center rounded-2xl border border-teal-200/70 bg-white px-5 py-4 text-center shadow-2xs">
            <span className="text-3xl font-extrabold text-[var(--mh-primary)] tabular-nums">
              {pct}%
            </span>
            <span className="mt-0.5 text-xs font-bold text-[var(--mh-ink)]">Today&apos;s Doses</span>
            <span className="mt-1 text-[11px] text-[var(--mh-muted)] tabular-nums">
              {takenTodayCount} of {totalScheduledToday} logged
            </span>
          </div>
        </div>
      </section>

      {doseBanner && (
        <div
          role="alert"
          className={`flex items-start gap-2.5 rounded-2xl border p-4 text-sm font-medium ${
            doseBanner.blocked
              ? "border-amber-300 bg-amber-50 text-amber-950"
              : "border-emerald-200 bg-emerald-50 text-emerald-950"
          }`}
        >
          {doseBanner.blocked ? (
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
          ) : (
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
          )}
          <span>{doseBanner.text}</span>
        </div>
      )}

      {/* Today's Medication Cards with Anti-Double-Dose Guard */}
      <section className="rounded-2xl border border-[var(--mh-border)] bg-white p-5 shadow-2xs">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-2 text-base font-bold text-[var(--mh-ink)]">
              <Pill className="h-4 w-4 text-[var(--mh-primary)]" />
              <span>Your Daily Medicines</span>
            </h3>
            <p className="text-xs text-[var(--mh-muted)]">
              Tap Mark Taken after swallowing. Anti-double-dose protection prevents accidental extra doses.
            </p>
          </div>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {activeMeds.map((med) => {
            const safety = evaluateDoseSafety(med, adherenceLogs);
            const lowStock = med.remainingQuantity <= med.refillAlertThreshold;
            return (
              <div
                key={med.id}
                className="flex flex-col justify-between rounded-2xl border border-[var(--mh-border)] bg-[var(--mh-canvas)]/55 p-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="text-base font-bold text-[var(--mh-ink)]">
                        {med.genericName}{" "}
                        <span className="tabular-nums">
                          {med.strengthMg}
                          {med.strengthUnit}
                        </span>
                      </h4>
                      <p className="text-xs text-[var(--mh-muted)]">
                        {med.form}
                        {med.brandNames[0] ? ` · Brand: ${med.brandNames[0]}` : ""}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-lg bg-white px-2 py-1 text-xs font-bold text-[var(--mh-primary)] tabular-nums">
                      <Clock className="h-3.5 w-3.5" />
                      {med.scheduleTimes.join(" · ")}
                    </span>
                  </div>

                  <p className="mt-2.5 text-xs leading-relaxed text-[var(--mh-ink)]">
                    {med.dosageInstructions}
                  </p>

                  {med.warnings[0] && (
                    <p className="mt-2 rounded-lg bg-amber-50/90 px-2.5 py-1.5 text-[11px] font-medium text-amber-900">
                      {med.warnings[0]}
                    </p>
                  )}
                </div>

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-[var(--mh-border)] pt-3">
                  <span
                    className={`text-[11px] font-semibold tabular-nums ${
                      lowStock ? "text-amber-700" : "text-[var(--mh-muted)]"
                    }`}
                  >
                    {med.remainingQuantity} left{lowStock ? " · Refill soon" : ""}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleTapDose(med)}
                    className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition-colors ${
                      safety.isDoubleDoseRisk
                        ? "border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                        : "bg-[var(--mh-primary)] text-white hover:bg-[var(--mh-primary-hover)]"
                    }`}
                  >
                    <Check className="h-4 w-4" />
                    <span>{safety.isDoubleDoseRisk ? "Logged Recently" : "Mark Taken"}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Two-Column Bottom: Priorities + Quick Symptom Share */}
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-2xl border border-[var(--mh-border)] bg-white p-5 shadow-2xs">
          <h3 className="flex items-center gap-2 text-sm font-bold text-[var(--mh-ink)]">
            <HeartHandshake className="h-4 w-4 text-[var(--mh-primary)]" />
            <span>Key Takeaways from Your Clinician</span>
          </h3>
          <ul className="mt-3 space-y-2.5">
            {carePackage.keyTakeaways.map((item, i) => (
              <li
                key={i}
                className="flex items-start gap-2.5 rounded-xl bg-[var(--mh-tint)]/55 p-3 text-sm text-[var(--mh-ink)]"
              >
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--mh-primary)] text-[11px] font-bold text-white">
                  {i + 1}
                </span>
                <span>{item}</span>
              </li>
            ))}
          </ul>

          {carePackage.redFlags.length > 0 && (
            <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50/70 p-3.5 text-xs text-rose-950">
              <p className="flex items-center gap-1.5 font-bold text-rose-800">
                <AlertCircle className="h-4 w-4" />
                <span>When to seek urgent help</span>
              </p>
              <ul className="mt-1.5 space-y-1 pl-5 list-disc">
                {carePackage.redFlags.map((rf, idx) => (
                  <li key={idx}>{rf}</li>
                ))}
              </ul>
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-[var(--mh-border)] bg-white p-5 shadow-2xs">
          <h3 className="text-sm font-bold text-[var(--mh-ink)]">
            Feeling Any Side Effects? Share with Your Clinician
          </h3>
          <p className="mt-0.5 text-xs text-[var(--mh-muted)]">
            Notes logged here appear directly in your doctor&apos;s Pre-Visit Signals queue.
          </p>

          <form onSubmit={handleSubmitSideEffect} className="mt-3 space-y-3">
            <textarea
              rows={3}
              value={symptomText}
              onChange={(e) => setSymptomText(e.target.value)}
              placeholder="e.g., Slight light-headedness when standing up this morning, or mild knee ache..."
              className="w-full rounded-xl border border-[var(--mh-border)] bg-[var(--mh-canvas)]/50 p-3 text-sm outline-none focus:border-[var(--mh-primary)] focus:bg-white"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {(["mild", "moderate", "severe"] as const).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setSeverity(lvl)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold capitalize ${
                      severity === lvl
                        ? lvl === "severe"
                          ? "bg-rose-600 text-white"
                          : lvl === "moderate"
                          ? "bg-amber-600 text-white"
                          : "bg-[var(--mh-primary)] text-white"
                        : "border border-[var(--mh-border)] bg-white text-[var(--mh-muted)]"
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
              <button
                type="submit"
                disabled={!symptomText.trim()}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[var(--mh-primary)] px-4 py-2 text-xs font-bold text-white hover:bg-[var(--mh-primary-hover)] disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                <span>Send to Clinician</span>
              </button>
            </div>
            {sideEffectSent && (
              <p className="text-xs font-semibold text-emerald-700">
                Shared live with {carePackage.clinicianName}.
              </p>
            )}
          </form>
        </section>
      </div>
    </div>
  );
}
