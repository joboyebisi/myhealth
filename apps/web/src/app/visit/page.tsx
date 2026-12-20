"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  buildConfirmedFhirBundle,
  scrubPiiDeterministic,
  type CarePackage,
  type ClinicalScoreResult,
  type MedicationInstruction,
  type SoapDraft,
  type SourceCitation,
} from "@myhealth/clinical-core";
import { ArrowRight, Check, Play, Share2 } from "lucide-react";
import {
  DEMO_VISIT_AUDIO_URL,
  resolveDemoTranscript,
} from "@/lib/demoVisit";
import { bindClinicOwner, loadMyHealthState, publishCarePlanToPatient, type MyHealthState } from "@/lib/myhealthStore";
import { RequireEmail } from "@/components/RequireEmail";
import { type EmailSession } from "@/lib/emailSession";
import { patientIdToken } from "@/lib/firebaseClient";
import { deliverSignedPlan, shareSignedPlan } from "@/lib/sharePlan";

interface PlanDraft {
  title: string;
  soapDraft: SoapDraft;
  patientSummaryDraft: string;
  followUpLetterDraft: string;
  medicationsDraft: MedicationInstruction[];
  vitalsPromptsDraft: string[];
  redFlagsDraft: string[];
  preVisitQuestions: string[];
  clinicalScores: ClinicalScoreResult[];
  citations: SourceCitation[];
  modelLabel: string;
}

export default function VisitPage() {
  return (
    <RequireEmail role="clinician">
      {(session) => <VisitDesk session={session} />}
    </RequireEmail>
  );
}

function VisitDesk({ session }: { session: EmailSession }) {
  const [clinic, setClinic] = useState<MyHealthState | null>(null);
  useEffect(() => {
    bindClinicOwner(session.uid);
    setClinic(loadMyHealthState());
    void patientIdToken().then(async (token) => {
      if (!token) return;
      const res = await fetch("/api/clinic/panel", { headers: { Authorization: `Bearer ${token}` } });
      if (!res.ok) return;
      const body = (await res.json()) as { panel?: MyHealthState | null };
      if (body.panel?.patients) setClinic(body.panel);
    });
  }, [session.uid]);
  const patients = clinic?.patients ?? [];
  const [patientId, setPatientId] = useState("");
  const [transcript, setTranscript] = useState("");
  const [source, setSource] = useState<"demo" | "upload" | "typed">("typed");
  const [busy, setBusy] = useState<"transcribe" | "plan" | "share" | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [draft, setDraft] = useState<PlanDraft | null>(null);
  const [shared, setShared] = useState(false);

  const patient = useMemo(
    () => patients.find((item) => item.id === patientId) ?? patients[0],
    [patientId, patients]
  );

  const loadDemo = async () => {
    setShared(false);
    setDraft(null);
    setBusy("transcribe");
    setNote(null);
    try {
      const audio = await fetch(DEMO_VISIT_AUDIO_URL);
      if (!audio.ok) throw new Error("missing audio");
      const blob = await audio.blob();
      const body = new FormData();
      body.append("file", blob, "sample-visit.wav");
      const res = await fetch("/api/ai/transcribe", { method: "POST", body });
      const data = (await res.json()) as { transcript?: string };
      setTranscript(resolveDemoTranscript(data.transcript));
      setSource("demo");
      setNote(
        data.transcript
          ? "Visit transcribed. Create the care plan when it looks right."
          : "Speech service is offline. The matching visit text is loaded, so you can still create the plan."
      );
    } catch {
      setTranscript(resolveDemoTranscript());
      setSource("demo");
      setNote("The demo script is loaded. You can create the plan from it.");
    } finally {
      setBusy(null);
    }
  };

  const onAudioFile = async (file: File) => {
    setBusy("transcribe");
    setShared(false);
    setDraft(null);
    try {
      const body = new FormData();
      body.append("file", file, file.name);
      const res = await fetch("/api/ai/transcribe", { method: "POST", body });
      const data = (await res.json()) as { transcript?: string; error?: string };
      if (!data.transcript) {
        setNote(data.error || "No words came back. You can type the visit instead.");
        return;
      }
      setTranscript(data.transcript);
      setSource("upload");
      setNote("Recording transcribed. Check it, then create the plan.");
    } catch {
      setNote("Could not transcribe that file. You can type the visit instead.");
    } finally {
      setBusy(null);
    }
  };

  const createPlan = async () => {
    const scrubbed = scrubPiiDeterministic(transcript, { patientNames: [patient.fullName] });
    if (!scrubbed.scrubbedText.trim()) {
      setNote("Add the consultation first.");
      return;
    }
    setBusy("plan");
    setShared(false);
    setNote(null);
    try {
      const res = await fetch("/api/ai/synthesize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scrubbedTranscript: scrubbed.scrubbedText,
          patientNames: [patient.fullName],
          age: patient.age,
          sex: patient.sex,
          conditions: patient.conditions,
          allergies: patient.allergies,
          vitals: patient.vitals,
          clinicianName: session.name,
        }),
      });
      const data = (await res.json()) as PlanDraft & { error?: string; meta?: { modelLabel: string } };
      if (!res.ok || data.error || !data.soapDraft) {
        setNote(data.error || "The plan could not be created.");
        return;
      }
      setDraft({ ...data, modelLabel: data.meta?.modelLabel ?? "Clinical engine" });
      setNote("Plan is ready. Share it to make it the patient's record.");
    } catch {
      setNote("Could not reach the plan service.");
    } finally {
      setBusy(null);
    }
  };

  const share = async () => {
    if (!draft) return;
    setBusy("share");
    const now = new Date().toISOString();
    const encId = `enc-${patient.id}-${Date.now()}`;
    const plan: CarePackage = {
      id: `pkg-${Date.now()}`,
      encounterId: encId,
      patientId: patient.id,
      clinicianName: session.name,
      clinicName: "Thames Valley Primary Care",
      visitDate: "2026-12-17",
      title: draft.title || "Consultation plan",
      summaryPlain: draft.patientSummaryDraft,
      keyTakeaways: draft.medicationsDraft
        .slice(0, 4)
        .map((med) => `${med.genericName} ${med.strengthMg}${med.strengthUnit}: ${med.dosageInstructions}`),
      followUpLetter: draft.followUpLetterDraft,
      medications: draft.medicationsDraft,
      vitalsPrompts: draft.vitalsPromptsDraft ?? [],
      redFlags: draft.redFlagsDraft ?? [],
      preVisitQuestions: draft.preVisitQuestions ?? [],
      clinicalScores: draft.clinicalScores ?? [],
      citations: draft.citations ?? [],
      publishedAt: now,
      status: "PUBLISHED",
    };
    const fhir = buildConfirmedFhirBundle({
      encounterId: encId,
      patientId: patient.id,
      clinicianName: plan.clinicianName,
      clinicName: plan.clinicName,
      title: plan.title,
      soap: draft.soapDraft,
      medications: plan.medications,
      vitals: patient.vitals,
      clinicalScores: plan.clinicalScores,
      multimodalFindings: [],
      confirmedAt: now,
    });
    const saved = await shareSignedPlan({
      patientId: patient.id,
      patientName: patient.fullName,
      source,
      transcript,
      plan,
    });
    if (!saved.ok) {
      setNote(saved.error);
      setBusy(null);
      return;
    }
    publishCarePlanToPatient(loadMyHealthState(), patient.id, plan, fhir);
    const delivered = await deliverSignedPlan({ patientEmail: patient.email, record: saved.record });
    if (!delivered.ok) {
      setNote(delivered.error);
      setBusy(null);
      return;
    }
    setShared(true);
    setNote("Shared to that patient's account. Other clinicians cannot open it.");
    setBusy(null);
  };

  if (!patient) {
    return (
      <div className="mx-auto max-w-xl rounded-3xl border border-[var(--mh-border)] bg-white p-8">
        <h1 className="text-2xl font-bold text-[var(--mh-ink)]">Add a patient first</h1>
        <p className="mt-2 text-sm leading-relaxed text-[var(--mh-muted)]">
          Open the clinician desk and add the patient with the email on their account. This visit list
          only shows patients on {session.name}&apos;s account.
        </p>
        <Link href="/clinician" className="mt-4 inline-flex text-sm font-bold text-[var(--mh-primary)]">
          Open the clinician desk
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header>
        <p className="text-xs font-bold uppercase tracking-wider text-[var(--mh-primary)]">Visit</p>
        <h1 className="mt-1 text-3xl font-bold tracking-[-0.03em] text-[var(--mh-ink)]">
          Capture the consultation. Share one plan.
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[var(--mh-muted)]">
          The signed plan is the record the patient, the pharmacy check, and the dose reminders use.
        </p>
      </header>

      <section className="rounded-3xl border border-[var(--mh-border)] bg-white p-5 shadow-2xs sm:p-6">
        <label className="text-xs font-bold text-[var(--mh-ink)]" htmlFor="visit-patient">
          Patient
        </label>
        <select
          id="visit-patient"
          value={patient.id}
          onChange={(event) => {
            setPatientId(event.target.value);
            setDraft(null);
            setShared(false);
          }}
          className="mt-2 w-full rounded-xl border border-[var(--mh-border)] bg-[var(--mh-canvas)] px-3 py-2.5 text-sm font-semibold"
        >
          {patients.map((item) => (
            <option key={item.id} value={item.id}>
              {item.fullName} · {item.appointmentReason}
            </option>
          ))}
        </select>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={loadDemo}
            disabled={busy !== null}
            className="inline-flex items-center gap-2 rounded-xl bg-[var(--mh-primary)] px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50"
          >
            <Play className="h-4 w-4" />
            {busy === "transcribe" ? "Listening..." : "Use demo visit"}
          </button>
          <label className="inline-flex cursor-pointer items-center rounded-xl border border-[var(--mh-border)] bg-white px-4 py-2.5 text-sm font-bold text-[var(--mh-ink)]">
            Upload audio
            <input
              type="file"
              accept="audio/*"
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void onAudioFile(file);
              }}
            />
          </label>
          <audio controls preload="metadata" src={DEMO_VISIT_AUDIO_URL} className="h-9 max-w-full" />
        </div>
        <p className="mt-3 text-xs leading-relaxed text-[var(--mh-muted)]">
          Sample consultation in two British voices, with a pause between each turn. Sharing sends the
          plan only to the email on the selected patient.
        </p>

        <label className="mt-4 block text-xs font-bold text-[var(--mh-ink)]" htmlFor="visit-text">
          Consultation
        </label>
        <textarea
          id="visit-text"
          rows={8}
          value={transcript}
          onChange={(event) => {
            setTranscript(event.target.value);
            setSource("typed");
            setDraft(null);
            setShared(false);
          }}
          placeholder="Speak with the demo, upload a recording, or type what was said."
          className="mt-2 w-full rounded-xl border border-[var(--mh-border)] bg-[var(--mh-canvas)]/50 p-3 text-sm leading-relaxed outline-none focus:border-[var(--mh-primary)] focus:bg-white"
        />

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={createPlan}
            disabled={busy !== null || transcript.trim().length < 20}
            className="inline-flex items-center gap-2 rounded-xl bg-[var(--mh-ink)] px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50"
          >
            {busy === "plan" ? "Creating plan..." : "Create care plan"}
          </button>
          {note && <p className="max-w-md text-xs leading-relaxed text-[var(--mh-muted)]">{note}</p>}
        </div>
      </section>

      {draft && (
        <section className="rounded-3xl border border-teal-200 bg-[var(--mh-tint)]/40 p-5 sm:p-6">
          <h2 className="text-xl font-bold text-[var(--mh-ink)]">{draft.title}</h2>
          <p className="mt-2 text-sm leading-relaxed text-[var(--mh-ink)]">{draft.patientSummaryDraft}</p>
          <ul className="mt-4 space-y-2">
            {draft.medicationsDraft.map((med) => (
              <li key={med.id} className="rounded-xl bg-white px-3 py-2 text-sm">
                <span className="font-bold">{med.genericName}</span> {med.strengthMg}
                {med.strengthUnit} · {med.scheduleTimes.join(", ") || "08:00"}
                <span className="mt-0.5 block text-xs text-[var(--mh-muted)]">{med.dosageInstructions}</span>
              </li>
            ))}
          </ul>
          {draft.redFlagsDraft.length > 0 && (
            <p className="mt-3 text-xs font-semibold text-rose-800">
              Call for help: {draft.redFlagsDraft.slice(0, 2).join(" ")}
            </p>
          )}
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={share}
              disabled={busy !== null || shared}
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--mh-primary)] px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50"
            >
              {shared ? <Check className="h-4 w-4" /> : <Share2 className="h-4 w-4" />}
              {shared ? "Shared" : busy === "share" ? "Sharing..." : "Share with patient"}
            </button>
            {shared && (
              <Link
                href="/companion"
                className="inline-flex items-center gap-1 text-sm font-bold text-[var(--mh-primary)]"
              >
                Open their companion <ArrowRight className="h-4 w-4" />
              </Link>
            )}
          </div>
          <p className="mt-3 text-[11px] text-[var(--mh-muted)]">Prepared with {draft.modelLabel}</p>
        </section>
      )}
    </div>
  );
}
