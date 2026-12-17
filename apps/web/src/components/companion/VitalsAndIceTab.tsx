"use client";

import { useRef, useState } from "react";
import {
  assessVitalsAnomalies,
  type CarePackage,
  type MultimodalFinding,
  type PatientRecord,
  type VitalsSnapshot,
} from "@myhealth/clinical-core";
import {
  Activity,
  AlertOctagon,
  Camera,
  CheckCircle2,
  HeartPulse,
  PhoneCall,
  Plus,
  Send,
  ShieldAlert,
} from "lucide-react";

interface VitalsAndIceTabProps {
  patient: PatientRecord;
  carePackage: CarePackage;
  onSaveVitals: (vitals: VitalsSnapshot) => void;
  onAddPreVisitQuestion: (q: string) => void;
  onUploadSymptomPhoto: (finding: MultimodalFinding) => void;
}

export function VitalsAndIceTab({
  patient,
  carePackage,
  onSaveVitals,
  onAddPreVisitQuestion,
  onUploadSymptomPhoto,
}: VitalsAndIceTabProps) {
  const [sys, setSys] = useState(String(patient.vitals.metrics.avgSystolicMmHg ?? 130));
  const [dia, setDia] = useState(String(patient.vitals.metrics.avgDiastolicMmHg ?? 82));
  const [hr, setHr] = useState(String(patient.vitals.metrics.restingHeartRateBpm ?? 72));
  const [spo2, setSpo2] = useState(String(patient.vitals.metrics.minSpo2Pct ?? 98));
  const [glucose, setGlucose] = useState(
    patient.vitals.metrics.avgBloodGlucoseMmolL
      ? String(patient.vitals.metrics.avgBloodGlucoseMmolL)
      : ""
  );
  const [savedNotice, setSavedNotice] = useState(false);

  const [newQuestion, setNewQuestion] = useState("");
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const photoRef = useRef<HTMLInputElement | null>(null);

  const anomaly = assessVitalsAnomalies(patient.vitals.metrics);

  const handleVitalsSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const updated: VitalsSnapshot = {
      ...patient.vitals,
      recordedAt: new Date().toISOString(),
      sharedWithClinician: true,
      metrics: {
        ...patient.vitals.metrics,
        avgSystolicMmHg: Number(sys) || undefined,
        avgDiastolicMmHg: Number(dia) || undefined,
        restingHeartRateBpm: Number(hr) || undefined,
        minSpo2Pct: Number(spo2) || undefined,
        avgBloodGlucoseMmolL: glucose.trim() ? Number(glucose) : undefined,
      },
    };
    onSaveVitals(updated);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 3500);
  };

  const handlePhotoSelect = async (file: File) => {
    setIsUploadingPhoto(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(String(reader.result ?? ""));
        reader.onerror = () => reject(new Error("Read error"));
        reader.readAsDataURL(file);
      });
      const res = await fetch("/api/ai/vision", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageDataUrl: dataUrl,
          fileName: file.name,
          modality: "dermatology",
          clinicalContext: "Pre-visit symptom photo shared by patient",
        }),
      });
      const data = (await res.json()) as { finding?: MultimodalFinding };
      if (data.finding) {
        onUploadSymptomPhoto(data.finding);
      }
    } finally {
      setIsUploadingPhoto(false);
    }
  };

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      {/* Left: Home Vitals & Pre-Visit Brief */}
      <div className="space-y-5">
        <section className="rounded-2xl border border-[var(--mh-border)] bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-base font-bold text-[var(--mh-ink)]">
                <Activity className="h-4 w-4 text-[var(--mh-primary)]" />
                <span>Home Vitals &amp; Clinician Sync</span>
              </h2>
              <p className="text-xs text-[var(--mh-muted)]">
                Log readings from your home BP cuff or watch — synced straight to your clinician&apos;s
                queue.
              </p>
            </div>
            <span
              className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                anomaly.level === "NORMAL"
                  ? "bg-emerald-50 text-emerald-800"
                  : anomaly.level === "TREND_REVIEW"
                  ? "bg-amber-50 text-amber-800"
                  : "bg-rose-50 text-rose-800"
              }`}
            >
              {anomaly.level === "NORMAL" ? "In Target Range" : anomaly.level.replace("_", " ")}
            </span>
          </div>

          {anomaly.alerts.length > 0 && (
            <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
              {anomaly.summary}
            </p>
          )}

          <form onSubmit={handleVitalsSubmit} className="mt-4 grid grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-bold text-[var(--mh-muted)]">
                Systolic BP (mmHg)
              </label>
              <input
                type="number"
                value={sys}
                onChange={(e) => setSys(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[var(--mh-border)] bg-[var(--mh-canvas)]/50 px-3 py-2 text-sm font-bold tabular-nums outline-none focus:border-[var(--mh-primary)] focus:bg-white"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-[var(--mh-muted)]">
                Diastolic BP (mmHg)
              </label>
              <input
                type="number"
                value={dia}
                onChange={(e) => setDia(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[var(--mh-border)] bg-[var(--mh-canvas)]/50 px-3 py-2 text-sm font-bold tabular-nums outline-none focus:border-[var(--mh-primary)] focus:bg-white"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-[var(--mh-muted)]">
                Heart Rate (bpm)
              </label>
              <input
                type="number"
                value={hr}
                onChange={(e) => setHr(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[var(--mh-border)] bg-[var(--mh-canvas)]/50 px-3 py-2 text-sm font-bold tabular-nums outline-none focus:border-[var(--mh-primary)] focus:bg-white"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-[var(--mh-muted)]">
                Oxygen SpO2 (%)
              </label>
              <input
                type="number"
                value={spo2}
                onChange={(e) => setSpo2(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[var(--mh-border)] bg-[var(--mh-canvas)]/50 px-3 py-2 text-sm font-bold tabular-nums outline-none focus:border-[var(--mh-primary)] focus:bg-white"
              />
            </div>
            <div className="col-span-2">
              <label className="text-[11px] font-bold text-[var(--mh-muted)]">
                Blood Glucose (mmol/L — optional)
              </label>
              <input
                type="number"
                step="0.1"
                value={glucose}
                onChange={(e) => setGlucose(e.target.value)}
                placeholder="e.g. 6.8"
                className="mt-1 w-full rounded-xl border border-[var(--mh-border)] bg-[var(--mh-canvas)]/50 px-3 py-2 text-sm font-bold tabular-nums outline-none focus:border-[var(--mh-primary)] focus:bg-white"
              />
            </div>

            <div className="col-span-2 flex items-center justify-between pt-1">
              {savedNotice ? (
                <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
                  <CheckCircle2 className="h-4 w-4" /> Synced to Clinician Queue
                </span>
              ) : (
                <span className="text-xs text-[var(--mh-muted)]">
                  Sources: {patient.vitals.sourceDevices.join(", ")}
                </span>
              )}
              <button
                type="submit"
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[var(--mh-primary)] px-4 py-2 text-xs font-bold text-white hover:bg-[var(--mh-primary-hover)]"
              >
                <Send className="h-3.5 w-3.5" />
                <span>Save &amp; Share with Doctor</span>
              </button>
            </div>
          </form>
        </section>

        {/* Pre-Visit Brief Builder */}
        <section className="rounded-2xl border border-[var(--mh-border)] bg-white p-5 shadow-2xs">
          <h3 className="text-sm font-bold text-[var(--mh-ink)]">
            Prepare for Your Next Appointment
          </h3>
          <p className="mt-0.5 text-xs text-[var(--mh-muted)]">
            Add questions or share a skin/symptom photo ahead of your visit so your doctor sees it
            immediately.
          </p>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!newQuestion.trim()) return;
              onAddPreVisitQuestion(newQuestion.trim());
              setNewQuestion("");
            }}
            className="mt-3 flex gap-2"
          >
            <input
              value={newQuestion}
              onChange={(e) => setNewQuestion(e.target.value)}
              placeholder="Write a question for your doctor..."
              className="flex-1 rounded-xl border border-[var(--mh-border)] bg-[var(--mh-canvas)]/50 px-3 py-2 text-xs outline-none focus:border-[var(--mh-primary)] focus:bg-white"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-xl bg-[var(--mh-primary)] px-3.5 py-2 text-xs font-bold text-white hover:bg-[var(--mh-primary-hover)]"
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </button>
          </form>

          <div className="mt-3">
            <input
              ref={photoRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handlePhotoSelect(file);
                e.target.value = "";
              }}
            />
            <button
              type="button"
              disabled={isUploadingPhoto}
              onClick={() => photoRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--mh-border)] bg-[var(--mh-canvas)] px-3.5 py-2 text-xs font-bold text-[var(--mh-ink)] hover:border-[var(--mh-primary)]"
            >
              <Camera className="h-4 w-4 text-[var(--mh-primary)]" />
              <span>
                {isUploadingPhoto
                  ? "Uploading to Clinician..."
                  : "Upload Symptom Photo for Doctor Review"}
              </span>
            </button>
          </div>

          {patient.preVisitQuestions.length > 0 && (
            <ul className="mt-3 space-y-1.5">
              {patient.preVisitQuestions.map((q, i) => (
                <li
                  key={i}
                  className="rounded-xl bg-[var(--mh-tint-warm)] px-3 py-2 text-xs text-[var(--mh-ink)]"
                >
                  {q}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Right: Offline Emergency ICE Card */}
      <section className="h-fit rounded-3xl border-2 border-rose-200 bg-white p-6 shadow-sm">
        <div className="flex items-center justify-between gap-2 border-b border-rose-100 pb-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-600 text-white">
              <HeartPulse className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-base font-extrabold text-rose-950">Emergency ICE Card</h2>
              <p className="text-xs text-rose-700">Available offline · Show to paramedics or A&amp;E</p>
            </div>
          </div>
          {patient.bloodType && (
            <span className="rounded-xl bg-rose-100 px-3 py-1.5 text-sm font-extrabold text-rose-900">
              {patient.bloodType}
            </span>
          )}
        </div>

        <div className="mt-4 space-y-4 text-sm">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <p className="text-[11px] font-bold uppercase text-[var(--mh-muted)]">Patient</p>
              <p className="font-bold text-[var(--mh-ink)]">{patient.fullName}</p>
              <p className="text-xs text-[var(--mh-muted)] tabular-nums">DOB: {patient.dob}</p>
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase text-[var(--mh-muted)]">NHS Number</p>
              <p className="font-mono font-bold text-[var(--mh-ink)]">{patient.nhsNumber}</p>
            </div>
          </div>

          <div className="rounded-2xl border border-rose-200 bg-rose-50/80 p-3.5">
            <p className="flex items-center gap-1.5 text-xs font-extrabold uppercase text-rose-800">
              <AlertOctagon className="h-4 w-4" />
              <span>Critical Allergies</span>
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {patient.allergies.length > 0 ? (
                patient.allergies.map((a) => (
                  <span
                    key={a}
                    className="rounded-lg bg-rose-700 px-2.5 py-1 text-xs font-bold text-white"
                  >
                    {a}
                  </span>
                ))
              ) : (
                <span className="text-xs text-rose-900">No known drug allergies</span>
              )}
            </div>
          </div>

          <div>
            <p className="text-[11px] font-bold uppercase text-[var(--mh-muted)]">
              Active Medications (Flagged for Responders)
            </p>
            <ul className="mt-1.5 space-y-1.5">
              {carePackage.medications.map((m) => (
                <li
                  key={m.id}
                  className="flex items-center justify-between rounded-xl bg-[var(--mh-canvas)] px-3 py-2 text-xs"
                >
                  <span className="font-bold text-[var(--mh-ink)]">
                    {m.genericName} {m.strengthMg}
                    {m.strengthUnit}
                  </span>
                  {m.isHighRisk && (
                    <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                      <ShieldAlert className="h-3 w-3" />
                      High-Risk
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </div>

          <div className="flex items-center justify-between rounded-2xl border border-[var(--mh-border)] bg-[var(--mh-canvas)]/70 p-3.5">
            <div>
              <p className="text-[11px] font-bold uppercase text-[var(--mh-muted)]">
                Emergency Contact ({patient.emergencyContact.relation})
              </p>
              <p className="font-bold text-[var(--mh-ink)]">{patient.emergencyContact.name}</p>
              <p className="text-xs text-[var(--mh-muted)] tabular-nums">
                {patient.emergencyContact.phone}
              </p>
            </div>
            <a
              href={`tel:${patient.emergencyContact.phone.replace(/\s+/g, "")}`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-rose-800"
            >
              <PhoneCall className="h-3.5 w-3.5" />
              Call
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}
