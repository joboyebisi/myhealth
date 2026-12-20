"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  auditMedicationListSafety,
  buildConfirmedFhirBundle,
  computeApplicableClinicalScores,
  scrubPiiDeterministic,
  type AgentToolTrace,
  type CarePackage,
  type ClinicalBookmark,
  type ClinicalScoreResult,
  type FhirBundle,
  type InferenceMeta,
  type MedicationInstruction,
  type MultimodalFinding,
  type PatientRecord,
  type SoapDraft,
  type SourceCitation,
} from "@myhealth/clinical-core";
import { RequireEmail } from "@/components/RequireEmail";
import { type EmailSession } from "@/lib/emailSession";
import { patientIdToken } from "@/lib/firebaseClient";
import {
  DEMO_VISIT_AUDIO_URL,
  DEMO_VISIT_TRANSCRIPT,
  resolveDemoTranscript,
} from "@/lib/demoVisit";
import { deliverSignedPlan, shareSignedPlan } from "@/lib/sharePlan";
import {
  ArrowRight,
  Bookmark,
  Check,
  CheckCircle2,
  Download,
  Eye,
  FileImage,
  FileText,
  Flame,
  Lock,
  Mic,
  MicOff,
  Pill,
  Play,
  Send,
  ShieldCheck,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import { AudioWaveform } from "@/components/AudioWaveform";
import { ClinicQueueRail } from "@/components/clinician/ClinicQueueRail";
import { ClinicalDecisionRail } from "@/components/clinician/ClinicalDecisionRail";
import {
  appendMultimodalFinding,
  bindClinicOwner,
  getSampleTranscriptForPatient,
  loadMyHealthState,
  publishCarePlanToPatient,
  saveMyHealthState,
  subscribeMyHealthState,
  type MyHealthState,
} from "@/lib/myhealthStore";

type EncounterBeat = 1 | 2 | 3;

interface SynthesisResponse {
  title: string;
  soapDraft: SoapDraft;
  patientSummaryDraft: string;
  followUpLetterDraft: string;
  medicationsDraft: MedicationInstruction[];
  vitalsPromptsDraft: string[];
  redFlagsDraft: string[];
  preVisitQuestions: string[];
  clinicalScores: ClinicalScoreResult[];
  medicationSafetyAudit: {
    safe: boolean;
    alerts: Array<{ severity: "caution" | "danger"; title: string; detail: string }>;
  };
  citations: SourceCitation[];
  meta: InferenceMeta;
}

export default function ClinicianPage() {
  return (
    <RequireEmail role="clinician">
      {(session) => <ClinicianDesk session={session} />}
    </RequireEmail>
  );
}

function ClinicianDesk({ session }: { session: EmailSession }) {
  const [state, setState] = useState<MyHealthState | null>(null);
  const [beat, setBeat] = useState<EncounterBeat>(1);

  // Beat 1: Capture & Multimodal Intake
  const [consentConfirmed, setConsentConfirmed] = useState(true);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [micStream, setMicStream] = useState<MediaStream | null>(null);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [rawTranscript, setRawTranscript] = useState("");
  const [bookmarks, setBookmarks] = useState<ClinicalBookmark[]>([]);
  const [showPiiDiff, setShowPiiDiff] = useState(false);

  // Multimodal upload
  const [visionModality, setVisionModality] =
    useState<MultimodalFinding["modality"]>("dermatology");
  const [isAnalyzingImage, setIsAnalyzingImage] = useState(false);
  const imageInputRef = useRef<HTMLInputElement | null>(null);

  // Beat 2: MedGemma Co-Pilot Review
  const [isSynthesizing, setIsSynthesizing] = useState(false);
  const [synthesis, setSynthesis] = useState<SynthesisResponse | null>(null);
  const [editableSoap, setEditableSoap] = useState<SoapDraft | null>(null);
  const [editableTitle, setEditableTitle] = useState("");
  const [editableSummary, setEditableSummary] = useState("");
  const [editableLetter, setEditableLetter] = useState("");
  const [editableMeds, setEditableMeds] = useState<MedicationInstruction[]>([]);
  const [highlightedQuote, setHighlightedQuote] = useState<string | null>(null);

  // Beat 3: Sign-off & Publish
  const [publishedBundle, setPublishedBundle] = useState<FhirBundle | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const speechRecRef = useRef<{ stop: () => void } | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    bindClinicOwner(session.uid);
    const initial = loadMyHealthState();
    setState(initial);
    setRawTranscript("");
    void patientIdToken().then(async (token) => {
      if (!token) return;
      const res = await fetch("/api/clinic/panel", { headers: { Authorization: `Bearer ${token}` } });
      if (!res.ok) return;
      const body = (await res.json()) as { panel?: MyHealthState | null };
      if (!body.panel || !Array.isArray(body.panel.patients)) return;
      bindClinicOwner(session.uid);
      setState(saveMyHealthState(body.panel));
    });

    const unsub = subscribeMyHealthState((next) => {
      setState(next);
      if (next.lastSyncEvent?.type === "PATIENT_SIGNAL_SENT" || next.lastSyncEvent?.type === "VITALS_UPDATED") {
        setToast(next.lastSyncEvent.message);
      }
    });
    return unsub;
  }, [session.uid]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (isRecording) {
      timerRef.current = setInterval(() => setRecordingSec((s) => s + 1), 1000);
    } else if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isRecording]);

  const activePatient: PatientRecord | null = useMemo(() => {
    if (!state) return null;
    return state.patients.find((p) => p.id === state.activePatientId) ?? state.patients[0] ?? null;
  }, [state]);

  const piiPreview = useMemo(() => {
    if (!rawTranscript.trim()) return null;
    return scrubPiiDeterministic(rawTranscript, {
      patientNames: activePatient ? [activePatient.fullName] : [],
    });
  }, [rawTranscript, activePatient]);

  const liveScores = useMemo(() => {
    if (synthesis?.clinicalScores && synthesis.clinicalScores.length > 0) {
      return synthesis.clinicalScores;
    }
    if (!activePatient) return [];
    return computeApplicableClinicalScores({
      age: activePatient.age,
      sex: activePatient.sex,
      conditions: activePatient.conditions,
      vitals: activePatient.vitals.metrics,
    });
  }, [synthesis, activePatient]);

  const safetyAlerts = useMemo(() => {
    if (!activePatient) return [];
    const medsToCheck =
      editableMeds.length > 0
        ? editableMeds
        : state?.carePackages[activePatient.id]?.medications ?? [];
    return auditMedicationListSafety(medsToCheck, activePatient.allergies).alerts;
  }, [activePatient, editableMeds, state]);

  if (!state) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center text-sm text-[var(--mh-muted)]">
        Loading Clinician Workstation...
      </div>
    );
  }

  if (!activePatient) {
    return (
      <div className="mx-auto grid max-w-5xl gap-4 lg:grid-cols-[280px_1fr]">
        <ClinicQueueRail
          patients={state.patients}
          activePatientId=""
          onSelectPatient={() => {}}
          onAddPatient={(newPatient) => {
            setState(
              saveMyHealthState({
                ...state,
                activePatientId: newPatient.id,
                patients: [newPatient, ...state.patients],
                adherenceLogs: { ...state.adherenceLogs, [newPatient.id]: [] },
                sideEffects: { ...state.sideEffects, [newPatient.id]: [] },
                multimodalFindings: { ...state.multimodalFindings, [newPatient.id]: [] },
              })
            );
            setRawTranscript("");
          }}
        />
        <div className="rounded-3xl border border-[var(--mh-border)] bg-white p-8">
          <h1 className="text-2xl font-bold tracking-[-0.03em] text-[var(--mh-ink)]">Your clinic list is empty</h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-[var(--mh-muted)]">
            Add a patient with the email they use for myHealth. Their plan stays on their account, and other
            clinicians cannot see this list.
          </p>
        </div>
      </div>
    );
  }

  const patientFindings = state.multimodalFindings[activePatient.id] ?? [];
  const patientSideEffects = state.sideEffects[activePatient.id] ?? [];
  const toolTraces: AgentToolTrace[] = synthesis?.meta.toolCallsExecuted ?? [];

  const handleSelectPatient = (id: string) => {
    const updated = saveMyHealthState({ ...state, activePatientId: id });
    setState(updated);
    setRawTranscript(getSampleTranscriptForPatient(id));
    setSynthesis(null);
    setEditableSoap(null);
    setEditableMeds([]);
    setPublishedBundle(updated.fhirBundles[id] ?? null);
    setHighlightedQuote(null);
    setBookmarks([]);
    setBeat(1);
  };

  const handleAddPatient = (newPatient: PatientRecord) => {
    const next = saveMyHealthState({
      ...state,
      activePatientId: newPatient.id,
      patients: [newPatient, ...state.patients],
      adherenceLogs: { ...state.adherenceLogs, [newPatient.id]: [] },
      sideEffects: { ...state.sideEffects, [newPatient.id]: [] },
      multimodalFindings: { ...state.multimodalFindings, [newPatient.id]: [] },
    });
    setState(next);
    setRawTranscript("");
    setSynthesis(null);
    setEditableSoap(null);
    setEditableMeds([]);
    setBeat(1);
    setToast(`${newPatient.fullName} added to today's clinic queue.`);
  };

  const toggleRecording = async () => {
    if (isRecording) {
      setIsRecording(false);
      speechRecRef.current?.stop();
      speechRecRef.current = null;
      mediaRecorderRef.current?.stop();
      micStream?.getTracks().forEach((t) => t.stop());
      setMicStream(null);
      return;
    }

    if (!consentConfirmed) {
      setToast("Please confirm patient recording consent before capturing audio.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      setMicStream(stream);
      setRecordingSec(0);
      setIsRecording(true);
      audioChunksRef.current = [];

      const recorder = new MediaRecorder(stream);
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        const blob = new Blob(audioChunksRef.current, { type: "audio/webm" });
        if (blob.size < 2000) return;
        setIsTranscribing(true);
        try {
          const fd = new FormData();
          fd.append("file", blob, "visit.webm");
          const res = await fetch("/api/ai/transcribe", { method: "POST", body: fd });
          const data = (await res.json()) as { transcript?: string; error?: string };
          if (data.transcript) {
            setRawTranscript((prev) => (prev ? `${prev}\n${data.transcript}` : data.transcript!));
            setToast("Audio transcribed via Fireworks Whisper v3 Turbo.");
          }
        } catch {
          // Live Web Speech transcript remains intact
        } finally {
          setIsTranscribing(false);
        }
      };
      mediaRecorderRef.current = recorder;
      recorder.start();

      // Simultaneous browser speech recognition for immediate live dictation
      const w = window as unknown as {
        SpeechRecognition?: new () => {
          continuous: boolean;
          interimResults: boolean;
          lang: string;
          onresult: (ev: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void;
          start: () => void;
          stop: () => void;
        };
        webkitSpeechRecognition?: new () => {
          continuous: boolean;
          interimResults: boolean;
          lang: string;
          onresult: (ev: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void;
          start: () => void;
          stop: () => void;
        };
      };
      const SpeechCtor = w.SpeechRecognition || w.webkitSpeechRecognition;
      if (SpeechCtor) {
        const rec = new SpeechCtor();
        rec.continuous = true;
        rec.interimResults = false;
        rec.lang = "en-GB";
        rec.onresult = (ev) => {
          let addition = "";
          for (let i = 0; i < ev.results.length; i++) {
            if (ev.results[i].isFinal) {
              addition += ` ${ev.results[i][0].transcript}`;
            }
          }
          if (addition.trim()) {
            setRawTranscript((prev) => `${prev ? `${prev}\n` : ""}Clinician: ${addition.trim()}`);
          }
        };
        rec.start();
        speechRecRef.current = rec;
      }
    } catch {
      setToast("Microphone unavailable — you can type, paste, or use the loaded clinical transcript.");
    }
  };

  const transcribeDemoVisit = async () => {
    setConsentConfirmed(true);
    setSynthesis(null);
    setEditableSoap(null);
    setEditableMeds([]);
    setBookmarks([]);
    setBeat(1);
    setIsTranscribing(true);
    try {
      const audioRes = await fetch(DEMO_VISIT_AUDIO_URL);
      if (!audioRes.ok) throw new Error("Demo audio missing");
      const blob = await audioRes.blob();
      const fd = new FormData();
      fd.append("file", blob, "sample-visit.wav");
      const res = await fetch("/api/ai/transcribe", { method: "POST", body: fd });
      const data = (await res.json()) as { transcript?: string; error?: string };
      const script = resolveDemoTranscript(data.transcript);
      setRawTranscript(script);
      setToast(
        script === data.transcript
          ? "Demo visit transcribed. Check the firewall, then synthesize."
          : "The matching visit script is loaded, with the doses kept in place."
      );
    } catch {
      setRawTranscript(DEMO_VISIT_TRANSCRIPT);
      setToast("Could not transcribe the demo audio. The matching visit script is loaded.");
    } finally {
      setIsTranscribing(false);
    }
  };

  const addBookmark = (label: string) => {
    setBookmarks((prev) => [
      ...prev,
      {
        id: `bm-${Date.now()}`,
        offsetSeconds: recordingSec,
        label,
        source: "desktop_mic",
        createdAt: new Date().toISOString(),
      },
    ]);
    setToast(`Bookmark added: ${label}`);
  };

  const handleImageUpload = async (file: File) => {
    setIsAnalyzingImage(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(String(reader.result ?? ""));
        reader.onerror = () => reject(new Error("Could not read file"));
        reader.readAsDataURL(file);
      });

      const res = await fetch("/api/ai/vision", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageDataUrl: dataUrl,
          fileName: file.name,
          modality: visionModality,
          clinicalContext: `${activePatient.appointmentReason ?? ""} (${activePatient.conditions.join(", ")})`,
        }),
      });
      const data = (await res.json()) as { finding?: MultimodalFinding; error?: string };
      if (data.finding) {
        const next = appendMultimodalFinding(state, activePatient.id, data.finding, false);
        setState(next);
        if (data.finding.extractedText) {
          setRawTranscript((prev) =>
            `${prev}\n[Attached ${visionModality}: ${data.finding!.extractedText}]`.trim()
          );
        }
        setToast(`MedGemma 2 Vision analyzed "${file.name}"`);
      } else if (data.error) {
        setToast(data.error);
      }
    } finally {
      setIsAnalyzingImage(false);
    }
  };

  const handleSynthesize = async () => {
    if (!piiPreview || !piiPreview.scrubbedText.trim()) {
      setToast("Add or record a consultation transcript first.");
      return;
    }

    setIsSynthesizing(true);
    try {
      const res = await fetch("/api/ai/synthesize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scrubbedTranscript: piiPreview.scrubbedText,
          patientNames: [activePatient.fullName],
          age: activePatient.age,
          sex: activePatient.sex,
          conditions: activePatient.conditions,
          allergies: activePatient.allergies,
          bookmarks,
          vitals: activePatient.vitals,
          clinicianName: session.name,
        }),
      });
      const data = (await res.json()) as SynthesisResponse & { error?: string };
      if (data.error) {
        setToast(data.error);
        return;
      }

      setSynthesis(data);
      setEditableSoap(data.soapDraft);
      setEditableTitle(data.title);
      setEditableSummary(data.patientSummaryDraft);
      setEditableLetter(data.followUpLetterDraft);
      setEditableMeds(data.medicationsDraft);
      setBeat(2);
      setToast(`Synthesized via ${data.meta.modelLabel} (${data.meta.latencyMs}ms)`);
    } catch {
      setToast("Could not reach synthesis API.");
    } finally {
      setIsSynthesizing(false);
    }
  };

  const toggleEvidenceVerify = (id: string) => {
    if (!editableSoap) return;
    setEditableSoap({
      ...editableSoap,
      evidenceLinks: editableSoap.evidenceLinks.map((e) =>
        e.id === id ? { ...e, verifiedByClinician: !e.verifiedByClinician } : e
      ),
    });
  };

  const handlePublishCarePlan = async () => {
    if (!editableSoap) return;
    const nowIso = "2026-12-17T10:30:00Z";
    const encId = `enc-${activePatient.id}-${Date.now()}`;

    const carePackage: CarePackage = {
      id: `pkg-${Date.now()}`,
      encounterId: encId,
      patientId: activePatient.id,
      clinicianName: session.name,
      clinicName: "Thames Valley Primary Care & Cardiology Hub",
      visitDate: "2026-12-17",
      title: editableTitle || "Clinical Consultation Summary",
      summaryPlain: editableSummary,
      keyTakeaways: [
        ...editableMeds.map(
          (m) => `${m.genericName} ${m.strengthMg}${m.strengthUnit}: ${m.dosageInstructions}`
        ),
        ...(synthesis?.vitalsPromptsDraft ?? []).slice(0, 1),
      ].slice(0, 4),
      followUpLetter: editableLetter,
      medications: editableMeds,
      vitalsPrompts: synthesis?.vitalsPromptsDraft ?? [],
      redFlags: synthesis?.redFlagsDraft ?? [],
      preVisitQuestions: synthesis?.preVisitQuestions ?? [],
      clinicalScores: liveScores,
      citations: synthesis?.citations ?? [],
      publishedAt: nowIso,
      status: "PUBLISHED",
    };

    const fhir = buildConfirmedFhirBundle({
      encounterId: encId,
      patientId: activePatient.id,
      clinicianName: carePackage.clinicianName,
      clinicName: carePackage.clinicName,
      title: carePackage.title,
      soap: editableSoap,
      medications: editableMeds,
      vitals: activePatient.vitals,
      clinicalScores: liveScores,
      multimodalFindings: patientFindings,
      confirmedAt: nowIso,
    });

    const next = publishCarePlanToPatient(
      state,
      activePatient.id,
      carePackage,
      fhir,
      patientFindings
    );
    setState(next);
    setPublishedBundle(fhir);
    setBeat(3);
    const saved = await shareSignedPlan({
      patientId: activePatient.id,
      patientName: activePatient.fullName,
      source: "workstation",
      transcript: rawTranscript,
      plan: carePackage,
    });
    const delivered = saved.ok
      ? await deliverSignedPlan({ patientEmail: activePatient.email, record: saved.record })
      : { ok: false as const, error: saved.error };
    setToast(
      delivered.ok
        ? `Signed. The plan is on ${activePatient.fullName}'s account only.`
        : delivered.error
    );
  };

  const downloadFhirJson = () => {
    if (!publishedBundle) return;
    const blob = new Blob([JSON.stringify(publishedBundle, null, 2)], {
      type: "application/fhir+json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `myhealth-fhir-r4-${activePatient.id}-2026-12-17.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const formatTimer = (sec: number) =>
    `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;

  return (
    <div className="space-y-5">
      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 flex items-center gap-2.5 rounded-xl border border-teal-200 bg-[var(--mh-ink)] px-4 py-3 text-xs font-semibold text-white shadow-lg"
        >
          <Sparkles className="h-4 w-4 text-teal-300" />
          <span>{toast}</span>
          <button type="button" onClick={() => setToast(null)} className="opacity-70 hover:opacity-100">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Calm Patient Context Header + 3-Beat Encounter Stepper */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--mh-border)] bg-white px-5 py-4 shadow-2xs">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-bold tracking-[-0.02em] text-[var(--mh-ink)]">
              {activePatient.fullName}
            </h1>
            <span className="rounded-full bg-[var(--mh-canvas)] px-2.5 py-0.5 text-xs font-semibold text-[var(--mh-muted)] tabular-nums">
              {activePatient.age}y · {activePatient.sex === "female" ? "Female" : "Male"} · NHS{" "}
              {activePatient.nhsNumber}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-[var(--mh-muted)]">
            {activePatient.appointmentReason} · Conditions: {activePatient.conditions.join(", ")}
          </p>
        </div>

        {/* 3-Beat Encounter Stepper */}
        <div className="flex items-center gap-1.5 rounded-xl bg-[var(--mh-canvas)] p-1">
          {[
            { step: 1 as EncounterBeat, label: "1. Capture" },
            { step: 2 as EncounterBeat, label: "2. MedGemma Review" },
            { step: 3 as EncounterBeat, label: "3. Sign & Publish" },
          ].map(({ step, label }) => {
            const disabled = step > 1 && !editableSoap;
            const active = beat === step;
            return (
              <button
                key={step}
                type="button"
                disabled={disabled}
                onClick={() => setBeat(step)}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors ${
                  active
                    ? "bg-[var(--mh-primary)] text-white shadow-2xs"
                    : disabled
                    ? "cursor-not-allowed text-slate-400"
                    : "text-[var(--mh-muted)] hover:bg-white hover:text-[var(--mh-ink)]"
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 3-Column Clinical Workstation Layout */}
      <div className="grid gap-5 lg:grid-cols-[270px_minmax(0,1fr)_310px] lg:items-start">
        {/* Left Rail: Smart Clinic Queue */}
        <ClinicQueueRail
          patients={state.patients}
          activePatientId={activePatient.id}
          onSelectPatient={handleSelectPatient}
          onAddPatient={handleAddPatient}
        />

        {/* Center Stage: Focused 3-Beat Encounter Flow */}
        <div className="space-y-4">
          {beat === 1 && (
            <div className="space-y-4">
              {/* Ambient Capture & Whisper Bar */}
              <section className="rounded-2xl border border-[var(--mh-border)] bg-white p-5 shadow-2xs">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-[var(--mh-ink)]">
                      Ambient Consultation Capture
                    </h2>
                    <p className="text-xs text-[var(--mh-muted)]">
                      Record live (Fireworks Whisper v3 Turbo + browser speech) or review transcript.
                      Identifiers scrub locally before MedGemma 2 synthesis.
                    </p>
                  </div>
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[var(--mh-border)] bg-[var(--mh-canvas)] px-3 py-1.5 text-xs font-semibold text-[var(--mh-ink)]">
                    <input
                      type="checkbox"
                      checked={consentConfirmed}
                      onChange={(e) => setConsentConfirmed(e.target.checked)}
                      className="h-3.5 w-3.5 accent-[var(--mh-primary)]"
                    />
                    <span>Dual consent confirmed</span>
                  </label>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[var(--mh-border)] bg-[var(--mh-canvas)]/70 p-3.5">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={toggleRecording}
                      className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold text-white transition-colors ${
                        isRecording
                          ? "bg-rose-600 hover:bg-rose-700"
                          : "bg-[var(--mh-primary)] hover:bg-[var(--mh-primary-hover)]"
                      }`}
                    >
                      {isRecording ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                      <span>{isRecording ? `Stop (${formatTimer(recordingSec)})` : "Start Recording"}</span>
                    </button>

                    <AudioWaveform stream={micStream} active={isRecording} />
                    {isTranscribing && (
                      <span className="text-xs font-semibold text-[var(--mh-primary)]">
                        Transcribing via Whisper...
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {["Dosage Change", "Lab Order", "Red Flag"].map((bm) => (
                      <button
                        key={bm}
                        type="button"
                        onClick={() => addBookmark(bm)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--mh-border)] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[var(--mh-muted)] hover:border-[var(--mh-primary)] hover:text-[var(--mh-primary)]"
                      >
                        <Bookmark className="h-3 w-3" />
                        {bm}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl border border-teal-200 bg-[var(--mh-tint)]/60 p-3">
                  <button
                    type="button"
                    onClick={transcribeDemoVisit}
                    disabled={isTranscribing || isRecording}
                    className="inline-flex items-center gap-2 rounded-xl bg-white px-3.5 py-2 text-xs font-bold text-[var(--mh-primary)] shadow-2xs ring-1 ring-teal-200 transition-colors hover:bg-[var(--mh-tint)] disabled:opacity-50"
                  >
                    <Play className="h-3.5 w-3.5" />
                    <span>{isTranscribing ? "Transcribing demo..." : "Transcribe demo visit"}</span>
                  </button>
                  <audio
                    controls
                    preload="none"
                    src={DEMO_VISIT_AUDIO_URL}
                    className="h-9 max-w-full"
                    aria-label="Sample consultation"
                  />
                  <p className="min-w-[12rem] flex-1 text-[11px] leading-relaxed text-[var(--mh-muted)]">
                    Sample consultation in British voices, with a pause between each turn. It is added only
                    to the patient selected on this account.
                  </p>
                </div>

                {bookmarks.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {bookmarks.map((b) => (
                      <span
                        key={b.id}
                        className="inline-flex items-center gap-1 rounded-full bg-[var(--mh-tint)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--mh-primary)] tabular-nums"
                      >
                        <Bookmark className="h-3 w-3" />
                        {b.label} ({formatTimer(b.offsetSeconds)})
                      </span>
                    ))}
                  </div>
                )}

                <div className="mt-4">
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                    <label htmlFor="visit-transcript" className="text-xs font-bold text-[var(--mh-ink)]">
                      Consultation Transcript
                    </label>
                    <div className="flex items-center gap-2">
                      {piiPreview && (
                        <button
                          type="button"
                          onClick={() => setShowPiiDiff((v) => !v)}
                          className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
                        >
                          <Lock className="h-3 w-3" />
                          <span>
                            HIPAA Firewall: {piiPreview.entries.length} identifier
                            {piiPreview.entries.length === 1 ? "" : "s"} auto-scrubbed
                          </span>
                          <Eye className="h-3 w-3" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setRawTranscript(getSampleTranscriptForPatient(activePatient.id))
                        }
                        className="text-[11px] font-semibold text-[var(--mh-primary)] hover:underline"
                      >
                        Reset case transcript
                      </button>
                    </div>
                  </div>

                  <textarea
                    id="visit-transcript"
                    rows={8}
                    value={rawTranscript}
                    onChange={(e) => setRawTranscript(e.target.value)}
                    placeholder="Speak with Start Recording or paste consultation notes here..."
                    className="w-full rounded-xl border border-[var(--mh-border)] bg-[var(--mh-canvas)]/45 p-3.5 text-sm leading-relaxed text-[var(--mh-ink)] outline-none transition-colors focus:border-[var(--mh-primary)] focus:bg-white"
                  />

                  {showPiiDiff && piiPreview && (
                    <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-emerald-900">
                          De-Identified Payload Sent to Fireworks AI (ZDR Enforced)
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowPiiDiff(false)}
                          className="text-emerald-800 hover:underline"
                        >
                          Hide
                        </button>
                      </div>
                      <p className="mt-2 whitespace-pre-wrap font-mono text-[11px] leading-relaxed text-emerald-950">
                        {piiPreview.scrubbedText}
                      </p>
                      {piiPreview.entries.length > 0 && (
                        <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-emerald-200 pt-2">
                          {piiPreview.entries.map((e, idx) => (
                            <span
                              key={idx}
                              className="rounded-md bg-white px-2 py-0.5 font-mono text-[10px] text-emerald-900"
                            >
                              {e.category}: &ldquo;{e.original}&rdquo; → {e.placeholder}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </section>

              {/* MedGemma 2 Multimodal Vision Intake */}
              <section className="rounded-2xl border border-[var(--mh-border)] bg-white p-5 shadow-2xs">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="flex items-center gap-2 text-sm font-bold text-[var(--mh-ink)]">
                      <FileImage className="h-4 w-4 text-[var(--mh-primary)]" />
                      <span>MedGemma 2 Multimodal Clinical Intake</span>
                    </h2>
                    <p className="mt-0.5 text-xs text-[var(--mh-muted)]">
                      Attach skin photos, radiology snapshots, or lab sheets for clinician-in-the-loop
                      vision analysis.
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <select
                      value={visionModality}
                      onChange={(e) =>
                        setVisionModality(e.target.value as MultimodalFinding["modality"])
                      }
                      className="rounded-lg border border-[var(--mh-border)] bg-[var(--mh-canvas)] px-2.5 py-1.5 text-xs font-semibold text-[var(--mh-ink)] outline-none"
                    >
                      <option value="dermatology">Dermatology Photo</option>
                      <option value="radiology">Radiology Snapshot</option>
                      <option value="lab_report">Lab Report Image</option>
                      <option value="clinic_letter">Clinic Letter Scan</option>
                    </select>

                    <input
                      ref={imageInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleImageUpload(file);
                        e.target.value = "";
                      }}
                    />
                    <button
                      type="button"
                      disabled={isAnalyzingImage}
                      onClick={() => imageInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--mh-primary)] bg-[var(--mh-tint)] px-3 py-1.5 text-xs font-bold text-[var(--mh-primary)] hover:bg-teal-100 disabled:opacity-60"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      <span>{isAnalyzingImage ? "Analyzing..." : "Upload Image"}</span>
                    </button>
                  </div>
                </div>

                {patientFindings.length > 0 && (
                  <div className="mt-3 space-y-2">
                    {patientFindings.map((f) => (
                      <div
                        key={f.id}
                        className="rounded-xl border border-[var(--mh-border)] bg-[var(--mh-canvas)]/70 p-3 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-[var(--mh-ink)]">
                            {f.fileName}{" "}
                            <span className="ml-1 rounded bg-white px-1.5 py-0.5 text-[10px] uppercase text-[var(--mh-primary)]">
                              {f.modality.replace("_", " ")}
                            </span>
                          </span>
                          <span className="text-[11px] text-[var(--mh-muted)]">{f.modelLabel}</span>
                        </div>
                        <p className="mt-1.5 leading-relaxed text-[var(--mh-ink)]">{f.summary}</p>
                        {f.structuredObservations.length > 0 && (
                          <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-[11px] text-[var(--mh-muted)]">
                            {f.structuredObservations.map((obs, idx) => (
                              <li key={idx}>{obs}</li>
                            ))}
                          </ul>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Primary CTA to Beat 2 */}
              <div className="flex items-center justify-between rounded-2xl border border-teal-200 bg-[var(--mh-tint)] p-4">
                <div className="flex items-center gap-2.5 text-xs text-[var(--mh-ink)]">
                  <Flame className="h-4 w-4 shrink-0 text-[var(--mh-primary)]" />
                  <span>
                    Runs <strong>MedGemma 2 Co-Pilot</strong> + deterministic{" "}
                    <strong>NEWS2 / eGFR / CHA₂DS₂-VASc</strong> &amp; drug-allergy tools.
                  </span>
                </div>
                <button
                  type="button"
                  disabled={isSynthesizing || !rawTranscript.trim()}
                  onClick={handleSynthesize}
                  className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-[var(--mh-primary)] px-5 py-2.5 text-sm font-bold text-white shadow-xs transition-colors hover:bg-[var(--mh-primary-hover)] disabled:opacity-50"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>{isSynthesizing ? "Synthesizing..." : "Synthesize with MedGemma 2"}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {beat === 2 && editableSoap && synthesis && (
            <div className="space-y-4">
              {/* Inference Banner */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--mh-border)] bg-white px-4 py-2.5 text-xs">
                <div className="flex items-center gap-2 font-semibold text-[var(--mh-ink)]">
                  <ShieldCheck className="h-4 w-4 text-emerald-600" />
                  <span>{synthesis.meta.modelLabel}</span>
                  <span className="text-[var(--mh-muted)] tabular-nums">
                    · {synthesis.meta.latencyMs}ms · ZDR
                  </span>
                </div>
                <span className="text-[11px] font-medium text-[var(--mh-muted)]">
                  Click any evidence quote to verify provenance
                </span>
              </div>

              {/* Editable Evidence-Linked SOAP Note */}
              <section className="rounded-2xl border border-[var(--mh-border)] bg-white p-5 shadow-2xs">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <input
                    value={editableTitle}
                    onChange={(e) => setEditableTitle(e.target.value)}
                    className="w-full max-w-md rounded-lg border border-transparent bg-transparent text-base font-bold text-[var(--mh-ink)] outline-none focus:border-[var(--mh-border)] focus:bg-[var(--mh-canvas)] focus:px-2"
                  />
                  <span className="rounded-full bg-[var(--mh-tint)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--mh-primary)]">
                    Editable SOAP Draft
                  </span>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  {(
                    [
                      ["subjective", "Subjective"],
                      ["objective", "Objective"],
                      ["assessment", "Assessment"],
                      ["plan", "Plan"],
                    ] as const
                  ).map(([key, label]) => (
                    <div key={key} className="space-y-1">
                      <label className="text-[11px] font-bold uppercase tracking-wide text-[var(--mh-muted)]">
                        {label}
                      </label>
                      <textarea
                        rows={4}
                        value={editableSoap[key]}
                        onChange={(e) =>
                          setEditableSoap({ ...editableSoap, [key]: e.target.value })
                        }
                        className="w-full rounded-xl border border-[var(--mh-border)] bg-[var(--mh-canvas)]/50 p-3 text-xs leading-relaxed text-[var(--mh-ink)] outline-none focus:border-[var(--mh-primary)] focus:bg-white"
                      />
                    </div>
                  ))}
                </div>

                {/* Evidence Links Provenance Strip */}
                {editableSoap.evidenceLinks.length > 0 && (
                  <div className="mt-4 border-t border-[var(--mh-border)] pt-4">
                    <h3 className="text-xs font-bold uppercase tracking-wide text-[var(--mh-muted)]">
                      Transcript Evidence Provenance
                    </h3>
                    <div className="mt-2 space-y-2">
                      {editableSoap.evidenceLinks.map((ev) => {
                        const isSelected = highlightedQuote === ev.evidenceQuote;
                        return (
                          <div
                            key={ev.id}
                            className={`flex items-start justify-between gap-3 rounded-xl border p-3 text-xs transition-colors ${
                              isSelected
                                ? "border-[var(--mh-primary)] bg-[var(--mh-tint)]/70"
                                : "border-[var(--mh-border)] bg-[var(--mh-canvas)]/40"
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() =>
                                setHighlightedQuote(isSelected ? null : ev.evidenceQuote)
                              }
                              className="text-left"
                            >
                              <span className="mr-2 rounded bg-white px-1.5 py-0.5 text-[10px] font-bold uppercase text-[var(--mh-primary)]">
                                {ev.section}
                              </span>
                              <span className="font-semibold text-[var(--mh-ink)]">{ev.claim}</span>
                              <p className="mt-1 italic text-[var(--mh-muted)]">
                                &ldquo;{ev.evidenceQuote}&rdquo;
                              </p>
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleEvidenceVerify(ev.id)}
                              className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                                ev.verifiedByClinician
                                  ? "bg-emerald-600 text-white"
                                  : "border border-[var(--mh-border)] bg-white text-[var(--mh-muted)] hover:border-emerald-500 hover:text-emerald-700"
                              }`}
                            >
                              <Check className="h-3.5 w-3.5" />
                              {ev.verifiedByClinician ? "Verified" : "Verify"}
                            </button>
                          </div>
                        );
                      })}
                    </div>

                    {highlightedQuote && piiPreview && (
                      <div className="mt-3 rounded-xl border border-teal-200 bg-teal-50/60 p-3 text-xs">
                        <p className="font-bold text-[var(--mh-primary)]">
                          Matched Quote in De-Identified Transcript
                        </p>
                        <p className="mt-1 leading-relaxed text-[var(--mh-ink)]">
                          &ldquo;{highlightedQuote}&rdquo;
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </section>

              {/* Structured Medication Plan */}
              <section className="rounded-2xl border border-[var(--mh-border)] bg-white p-5 shadow-2xs">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="flex items-center gap-2 text-sm font-bold text-[var(--mh-ink)]">
                    <Pill className="h-4 w-4 text-[var(--mh-primary)]" />
                    <span>Confirmed Medications ({editableMeds.length})</span>
                  </h3>
                  <span className="text-[11px] text-[var(--mh-muted)]">
                    Syncs directly to Patient Daily Schedule &amp; Pharmacy Shield
                  </span>
                </div>

                <div className="mt-3 space-y-2.5">
                  {editableMeds.map((med, idx) => (
                    <div
                      key={med.id}
                      className="rounded-xl border border-[var(--mh-border)] bg-[var(--mh-canvas)]/55 p-3.5 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-[var(--mh-ink)]">
                            {med.genericName} {med.strengthMg}
                            {med.strengthUnit}
                          </span>
                          <span className="rounded-md bg-white px-2 py-0.5 text-[10px] font-semibold uppercase text-[var(--mh-muted)]">
                            {med.form}
                          </span>
                          {med.isHighRisk && (
                            <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                              High-Risk Monitor
                            </span>
                          )}
                        </div>
                        <span className="font-mono text-[11px] text-[var(--mh-muted)]">
                          Schedule: {med.scheduleTimes.join(", ")}
                        </span>
                      </div>
                      <input
                        value={med.dosageInstructions}
                        onChange={(e) => {
                          const next = [...editableMeds];
                          next[idx] = { ...med, dosageInstructions: e.target.value };
                          setEditableMeds(next);
                        }}
                        className="mt-2 w-full rounded-lg border border-[var(--mh-border)] bg-white px-2.5 py-1.5 text-xs text-[var(--mh-ink)] outline-none focus:border-[var(--mh-primary)]"
                      />
                    </div>
                  ))}
                </div>
              </section>

              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setBeat(1)}
                  className="rounded-xl border border-[var(--mh-border)] bg-white px-4 py-2.5 text-xs font-bold text-[var(--mh-muted)] hover:text-[var(--mh-ink)]"
                >
                  Back to Capture
                </button>
                <button
                  type="button"
                  onClick={() => setBeat(3)}
                  className="inline-flex items-center gap-2 rounded-xl bg-[var(--mh-primary)] px-5 py-2.5 text-sm font-bold text-white hover:bg-[var(--mh-primary-hover)]"
                >
                  <span>Review Patient Care Plan &amp; Sign-Off</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {beat === 3 && editableSoap && (
            <div className="space-y-4">
              <section className="rounded-2xl border border-[var(--mh-border)] bg-white p-5 shadow-2xs">
                <h2 className="text-base font-bold text-[var(--mh-ink)]">
                  Patient-Facing Summary &amp; Clinic Letter Preview
                </h2>
                <p className="mt-0.5 text-xs text-[var(--mh-muted)]">
                  Confirm what {activePatient.fullName} will see in their daily myHealth companion.
                </p>

                <div className="mt-4 space-y-4">
                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-wide text-[var(--mh-muted)]">
                      Plain-Language Patient Care Summary
                    </label>
                    <textarea
                      rows={4}
                      value={editableSummary}
                      onChange={(e) => setEditableSummary(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[var(--mh-border)] bg-[var(--mh-tint-warm)]/60 p-3.5 text-sm leading-relaxed text-[var(--mh-ink)] outline-none focus:border-[var(--mh-primary)] focus:bg-white"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-wide text-[var(--mh-muted)]">
                      Structured Follow-Up Clinic Letter
                    </label>
                    <textarea
                      rows={5}
                      value={editableLetter}
                      onChange={(e) => setEditableLetter(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[var(--mh-border)] bg-[var(--mh-canvas)]/50 p-3.5 font-mono text-xs leading-relaxed text-[var(--mh-ink)] outline-none focus:border-[var(--mh-primary)] focus:bg-white"
                    />
                  </div>
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--mh-border)] pt-4">
                  <button
                    type="button"
                    onClick={() => setBeat(2)}
                    className="rounded-xl border border-[var(--mh-border)] bg-white px-4 py-2.5 text-xs font-bold text-[var(--mh-muted)] hover:text-[var(--mh-ink)]"
                  >
                    Back to SOAP Edit
                  </button>

                  <div className="flex flex-wrap items-center gap-2.5">
                    {publishedBundle && (
                      <button
                        type="button"
                        onClick={downloadFhirJson}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--mh-border)] bg-white px-4 py-2.5 text-xs font-bold text-[var(--mh-ink)] hover:border-[var(--mh-primary)]"
                      >
                        <Download className="h-4 w-4 text-[var(--mh-primary)]" />
                        <span>Export FHIR R4 Bundle</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={handlePublishCarePlan}
                      className="inline-flex items-center gap-2 rounded-xl bg-[var(--mh-primary)] px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-[var(--mh-primary-hover)]"
                    >
                      <Send className="h-4 w-4" />
                      <span>Sign &amp; Publish to Patient</span>
                    </button>
                  </div>
                </div>
              </section>

              {publishedBundle && (
                <section className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                      <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
                      <div>
                        <p className="text-sm font-bold text-emerald-950">
                          Encounter Signed &amp; Synced Live to Patient Companion
                        </p>
                        <p className="mt-0.5 text-xs text-emerald-800">
                          FHIR R4 Bundle generated with {publishedBundle.entry.length} resources
                          (Composition, MedicationRequests, Observations).
                        </p>
                      </div>
                    </div>
                    <Link
                      href="/companion"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-800"
                    >
                      <FileText className="h-3.5 w-3.5" />
                      <span>View Live in Patient Companion</span>
                    </Link>
                  </div>
                </section>
              )}
            </div>
          )}
        </div>

        {/* Right Rail: Clinical Decision Support & Deterministic Calculators */}
        <ClinicalDecisionRail
          patient={activePatient}
          clinicalScores={liveScores}
          sideEffects={patientSideEffects}
          toolTraces={toolTraces}
          safetyAlerts={safetyAlerts}
        />
      </div>
    </div>
  );
}
