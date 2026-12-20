"use client";

import { useState } from "react";
import {
  assessVitalsAnomalies,
  type PatientRecord,
  type SupportedLanguageCode,
  SUPPORTED_LANGUAGES,
} from "@myhealth/clinical-core";
import {
  AlertTriangle,
  Bell,
  Clock,
  Plus,
  Search,
  UserPlus,
  X,
} from "lucide-react";

interface ClinicQueueRailProps {
  patients: PatientRecord[];
  activePatientId: string;
  onSelectPatient: (id: string) => void;
  onAddPatient: (patient: PatientRecord) => void;
}

export function ClinicQueueRail({
  patients,
  activePatientId,
  onSelectPatient,
  onAddPatient,
}: ClinicQueueRailProps) {
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);

  const [fullName, setFullName] = useState("");
  const [age, setAge] = useState("52");
  const [sex, setSex] = useState<"female" | "male">("female");
  const [nhsNumber, setNhsNumber] = useState("");
  const [email, setEmail] = useState("");
  const [reason, setReason] = useState("Medication & BP Review");
  const [allergies, setAllergies] = useState("");
  const [language, setLanguage] = useState<SupportedLanguageCode>("en");

  const filtered = patients.filter(
    (p) =>
      p.fullName.toLowerCase().includes(query.toLowerCase()) ||
      (p.appointmentReason ?? "").toLowerCase().includes(query.toLowerCase())
  );

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !email.includes("@")) return;
    const id = `pat-${Date.now()}`;
    const nextPatient: PatientRecord = {
      id,
      fullName: fullName.trim(),
      age: Math.max(1, Number(age) || 50),
      sex,
      dob: "1974-06-15",
      nhsNumber: nhsNumber.trim(),
      email: email.trim().toLowerCase(),
      preferredLanguage: language,
      allergies: allergies
        .split(",")
        .map((a) => a.trim())
        .filter(Boolean),
      conditions: ["Primary care review"],
      emergencyContact: { name: "Next of Kin", relation: "Family", phone: "+44 7700 900000" },
      appointmentTime: "11:45",
      appointmentReason: reason.trim() || "Consultation",
      preVisitQuestions: [],
      unreadSignalsCount: 0,
      vitals: {
        id: `vit-${Date.now()}`,
        patientId: id,
        recordedAt: "2026-12-17T11:30:00Z",
        sourceDevices: ["Clinic Intake"],
        metrics: {
          avgSystolicMmHg: 128,
          avgDiastolicMmHg: 80,
          restingHeartRateBpm: 72,
          minSpo2Pct: 98,
          respiratoryRate: 15,
          temperatureC: 36.7,
        },
        sharedWithClinician: true,
      },
    };
    onAddPatient(nextPatient);
    setAdding(false);
    setFullName("");
    setNhsNumber("");
    setEmail("");
    setAllergies("");
  };

  return (
    <aside className="flex flex-col rounded-2xl border border-[var(--mh-border)] bg-white p-4 shadow-2xs">
      <div className="flex items-center justify-between gap-2 pb-3">
        <div>
          <h2 className="text-sm font-bold text-[var(--mh-ink)]">Today&apos;s Clinic Queue</h2>
          <p className="text-xs text-[var(--mh-muted)]">17 Dec 2026 · {patients.length} scheduled</p>
        </div>
        <button
          type="button"
          onClick={() => setAdding((v) => !v)}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--mh-border)] bg-[var(--mh-canvas)] text-[var(--mh-ink)] transition-colors hover:border-[var(--mh-primary)] hover:text-[var(--mh-primary)]"
          title="Add patient to queue"
          aria-label="Add patient"
        >
          {adding ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
        </button>
      </div>

      {adding ? (
        <form
          onSubmit={handleCreate}
          className="mb-3 space-y-2.5 rounded-xl border border-[var(--mh-border)] bg-[var(--mh-canvas)] p-3 text-xs"
        >
          <div className="flex items-center gap-1.5 font-semibold text-[var(--mh-primary)]">
            <UserPlus className="h-3.5 w-3.5" />
            <span>Register Walk-In Patient</span>
          </div>
          <input
            required
            placeholder="Full name *"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="w-full rounded-lg border border-[var(--mh-border)] bg-white px-2.5 py-1.5 text-xs outline-none focus:border-[var(--mh-primary)]"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              min={1}
              max={115}
              placeholder="Age"
              value={age}
              onChange={(e) => setAge(e.target.value)}
              className="w-full rounded-lg border border-[var(--mh-border)] bg-white px-2.5 py-1.5 text-xs outline-none focus:border-[var(--mh-primary)]"
            />
            <select
              value={sex}
              onChange={(e) => setSex(e.target.value as "female" | "male")}
              className="w-full rounded-lg border border-[var(--mh-border)] bg-white px-2 py-1.5 text-xs outline-none focus:border-[var(--mh-primary)]"
            >
              <option value="female">Female</option>
              <option value="male">Male</option>
            </select>
          </div>
          <input
            required
            type="email"
            placeholder="Patient account email *"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-lg border border-[var(--mh-border)] bg-white px-2.5 py-1.5 text-xs outline-none focus:border-[var(--mh-primary)]"
          />
          <input
            placeholder="NHS Number (optional)"
            value={nhsNumber}
            onChange={(e) => setNhsNumber(e.target.value)}
            className="w-full rounded-lg border border-[var(--mh-border)] bg-white px-2.5 py-1.5 text-xs outline-none focus:border-[var(--mh-primary)]"
          />
          <input
            placeholder="Visit reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="w-full rounded-lg border border-[var(--mh-border)] bg-white px-2.5 py-1.5 text-xs outline-none focus:border-[var(--mh-primary)]"
          />
          <input
            placeholder="Allergies (comma separated)"
            value={allergies}
            onChange={(e) => setAllergies(e.target.value)}
            className="w-full rounded-lg border border-[var(--mh-border)] bg-white px-2.5 py-1.5 text-xs outline-none focus:border-[var(--mh-primary)]"
          />
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value as SupportedLanguageCode)}
            className="w-full rounded-lg border border-[var(--mh-border)] bg-white px-2 py-1.5 text-xs outline-none focus:border-[var(--mh-primary)]"
          >
            {SUPPORTED_LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                Language: {l.label}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="w-full rounded-lg bg-[var(--mh-primary)] py-2 text-xs font-semibold text-white hover:bg-[var(--mh-primary-hover)]"
          >
            Add to Queue
          </button>
        </form>
      ) : (
        <div className="relative mb-3">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[var(--mh-muted)]" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter patients..."
            className="w-full rounded-xl border border-[var(--mh-border)] bg-[var(--mh-canvas)] py-2 pl-8 pr-3 text-xs outline-none transition-colors focus:border-[var(--mh-primary)] focus:bg-white"
          />
        </div>
      )}

      <div className="space-y-2">
        {filtered.map((p) => {
          const isActive = p.id === activePatientId;
          const anomaly = assessVitalsAnomalies(p.vitals.metrics);
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => onSelectPatient(p.id)}
              className={`w-full rounded-xl border p-3 text-left transition-all ${
                isActive
                  ? "border-[var(--mh-primary)] bg-[var(--mh-tint)]/65 shadow-2xs"
                  : "border-[var(--mh-border)] bg-white hover:border-teal-300 hover:bg-[var(--mh-canvas)]/70"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm font-bold text-[var(--mh-ink)]">{p.fullName}</span>
                    <span className="text-[11px] font-medium text-[var(--mh-muted)] tabular-nums">
                      {p.age}{p.sex === "female" ? "F" : "M"}
                    </span>
                  </div>
                  <p className="mt-0.5 line-clamp-1 text-xs text-[var(--mh-muted)]">
                    {p.appointmentReason}
                  </p>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-white/90 px-1.5 py-0.5 text-[11px] font-semibold text-[var(--mh-muted)] tabular-nums">
                  <Clock className="h-3 w-3" />
                  {p.appointmentTime ?? "Walk-in"}
                </span>
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                {p.unreadSignalsCount > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-teal-700 px-2 py-0.5 text-[10px] font-semibold text-white">
                    <Bell className="h-2.5 w-2.5" />
                    {p.unreadSignalsCount} pre-visit update{p.unreadSignalsCount > 1 ? "s" : ""}
                  </span>
                )}
                {anomaly.level !== "NORMAL" && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                    <AlertTriangle className="h-2.5 w-2.5" />
                    BP/Vitals flag
                  </span>
                )}
                {p.allergies.length > 0 && (
                  <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-700">
                    {p.allergies.length} allerg{p.allergies.length > 1 ? "ies" : "y"}
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </aside>
  );
}
