"use client";

import { useEffect, useMemo, useState } from "react";
import {
  evaluateDoseSafety,
  SUPPORTED_LANGUAGES,
  type CarePackage,
  type MedicationInstruction,
  type MultimodalFinding,
  type PatientRecord,
  type SideEffectLog,
  type SupportedLanguageCode,
  type VitalsSnapshot,
} from "@myhealth/clinical-core";
import {
  Activity,
  FileText,
  MessageCircleHeart,
  ScanBarcode,
  Sparkles,
  Sun,
  UserRound,
  X,
} from "lucide-react";
import { RequireEmail } from "@/components/RequireEmail";
import { AskMyHealthTab, VisitsLettersTab } from "@/components/companion/AskAndVisitsTab";
import { PharmacyShieldTab } from "@/components/companion/PharmacyShieldTab";
import { TodayCareTab } from "@/components/companion/TodayCareTab";
import { VitalsAndIceTab } from "@/components/companion/VitalsAndIceTab";
import { type EmailSession } from "@/lib/emailSession";
import { patientIdToken } from "@/lib/firebaseClient";
import {
  addPatientPreVisitQuestion,
  appendMultimodalFinding,
  appendPatientAdherence,
  getSampleLetterForPatient,
  bindClinicOwner,
  logPatientSideEffect,
  updatePatientVitals,
  type MyHealthState,
} from "@/lib/myhealthStore";

type PatientTab = "today" | "visits" | "ask" | "pharmacy" | "vitals";

export default function CompanionPage() {
  return (
    <RequireEmail role="patient">
      {(session) => <CompanionHome session={session} />}
    </RequireEmail>
  );
}

function accountPatient(session: EmailSession, plan?: CarePackage): PatientRecord {
  const id = plan?.patientId ?? "pat-account";
  return {
    id,
    fullName: session.name,
    age: 0,
    sex: "female",
    dob: "",
    nhsNumber: "",
    email: session.email,
    preferredLanguage: "en",
    allergies: [],
    conditions: [],
    emergencyContact: { name: "", relation: "", phone: "" },
    appointmentTime: "",
    appointmentReason: "",
    preVisitQuestions: [],
    unreadSignalsCount: 0,
    vitals: {
      id: `vit-${id}`,
      patientId: id,
      recordedAt: new Date().toISOString(),
      sourceDevices: [],
      metrics: {},
      sharedWithClinician: false,
    },
  };
}

function CompanionHome({ session }: { session: EmailSession }) {
  const [state, setState] = useState<MyHealthState | null>(null);
  const [activeTab, setActiveTab] = useState<PatientTab>("today");
  const [language, setLanguage] = useState<SupportedLanguageCode>("en");
  const [syncToast, setSyncToast] = useState<string | null>(null);

  useEffect(() => {
    bindClinicOwner(`patient-${session.uid}`);
    const patient = accountPatient(session);
    setState({
      activePatientId: patient.id,
      patients: [patient],
      carePackages: {},
      adherenceLogs: {},
      sideEffects: {},
      multimodalFindings: {},
      fhirBundles: {},
    });
    let cancel = false;
    void patientIdToken().then(async (token) => {
      if (!token) return;
      const res = await fetch("/api/me/plan", { headers: { Authorization: `Bearer ${token}` } });
      if (!res.ok) return;
      const body = (await res.json()) as { record?: { plan?: CarePackage } };
      const plan = body.record?.plan;
      if (!plan || cancel) return;
      const owned = accountPatient(session, plan);
      setState({
        activePatientId: owned.id,
        patients: [owned],
        carePackages: { [owned.id]: { ...plan, patientId: owned.id } },
        adherenceLogs: {},
        sideEffects: {},
        multimodalFindings: {},
        fhirBundles: {},
      });
      setSyncToast("Loaded the plan saved on this account.");
    });
    return () => {
      cancel = true;
    };
  }, [session]);

  useEffect(() => {
    if (!syncToast) return;
    const t = setTimeout(() => setSyncToast(null), 5000);
    return () => clearTimeout(t);
  }, [syncToast]);

  const activePatient = useMemo(() => state?.patients[0] ?? null, [state]);

  if (!state || !activePatient) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center text-sm text-[var(--mh-muted)]">
        Loading your daily care companion...
      </div>
    );
  }

  const carePackage = state.carePackages[activePatient.id];
  const adherenceLogs = state.adherenceLogs[activePatient.id] ?? [];
  const sampleLetter = getSampleLetterForPatient(activePatient.id);

  const speakText = (text: string, langCode: SupportedLanguageCode = language) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    const langMeta = SUPPORTED_LANGUAGES.find((l) => l.code === langCode);
    utter.lang = langMeta?.speechLocale ?? "en-GB";
    utter.rate = 0.96;
    window.speechSynthesis.speak(utter);
  };

  const handleLogDose = (med: MedicationInstruction) => {
    const safety = evaluateDoseSafety(med, adherenceLogs);
    if (!safety.allowed) {
      return { allowed: false, message: safety.message };
    }
    const next = appendPatientAdherence(
      state,
      activePatient.id,
      {
        id: `adh-${Date.now()}`,
        medId: med.id,
        medName: med.genericName,
        scheduledFor: med.scheduleTimes[0] ?? "08:00",
        status: "TAKEN",
        confirmedVia: "web",
        loggedAt: new Date().toISOString(),
      },
      med.id
    );
    setState(next);
    return { allowed: true, message: safety.message };
  };

  const handleLogSideEffect = (entry: Omit<SideEffectLog, "id" | "loggedAt">) => {
    const next = logPatientSideEffect(state, activePatient.id, {
      ...entry,
      id: `se-${Date.now()}`,
      loggedAt: new Date().toISOString(),
    });
    setState(next);
  };

  const handleSaveVitals = (vitals: VitalsSnapshot) => {
    const next = updatePatientVitals(state, activePatient.id, vitals);
    setState(next);
  };

  const handleAddPreVisitQuestion = (q: string) => {
    const next = addPatientPreVisitQuestion(state, activePatient.id, q);
    setState(next);
    setSyncToast("Question added to your clinician's Pre-Visit Signals queue.");
  };

  const handleUploadSymptomPhoto = (finding: MultimodalFinding) => {
    const next = appendMultimodalFinding(state, activePatient.id, finding, true);
    setState(next);
    setSyncToast(`Photo "${finding.fileName}" shared with your clinician.`);
  };

  const tabs: Array<{ id: PatientTab; label: string; icon: typeof Sun }> = [
    { id: "today", label: "Today", icon: Sun },
    { id: "visits", label: "Visits & Letters", icon: FileText },
    { id: "ask", label: "Ask myHealth", icon: MessageCircleHeart },
    { id: "pharmacy", label: "Pharmacy Shield", icon: ScanBarcode },
    { id: "vitals", label: "Vitals & ICE", icon: Activity },
  ];

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      {/* Live Clinician Publish Banner */}
      {syncToast && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-950 shadow-xs"
        >
          <span className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-emerald-700" />
            {syncToast}
          </span>
          <button type="button" onClick={() => setSyncToast(null)}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Calm Patient Profile Bar & Primary Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--mh-border)] bg-white px-4 py-3 shadow-2xs">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--mh-tint)] text-[var(--mh-primary)]">
            <UserRound className="h-5 w-5" />
          </span>
          <div>
            <p className="text-[10px] font-bold uppercase text-[var(--mh-muted)]">Your care</p>
            <p className="text-sm font-bold text-[var(--mh-ink)]">{activePatient.fullName}</p>
          </div>
        </div>

        <nav className="flex flex-wrap items-center gap-1 rounded-xl bg-[var(--mh-canvas)] p-1">
          {tabs.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                  active
                    ? "bg-[var(--mh-primary)] text-white shadow-2xs"
                    : "text-[var(--mh-muted)] hover:bg-white hover:text-[var(--mh-ink)]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Active Care View */}
      {!carePackage ? (
        <div className="rounded-2xl border border-[var(--mh-border)] bg-white p-8 text-center text-sm text-[var(--mh-muted)]">
          No care plan has been shared with this account yet.
        </div>
      ) : (
        <>
          {activeTab === "today" && (
            <TodayCareTab
              patient={activePatient}
              carePackage={carePackage}
              adherenceLogs={adherenceLogs}
              onLogDose={handleLogDose}
              onLogSideEffect={handleLogSideEffect}
              onSpeak={(txt) => speakText(txt, "en")}
            />
          )}

          {activeTab === "visits" && (
            <VisitsLettersTab
              patient={activePatient}
              carePackage={carePackage}
              initialLetter={sampleLetter}
              language={language}
              onLanguageChange={setLanguage}
              onAddPreVisitQuestion={handleAddPreVisitQuestion}
              onSpeak={speakText}
            />
          )}

          {activeTab === "ask" && (
            <AskMyHealthTab
              patient={activePatient}
              carePackage={carePackage}
              letterText={sampleLetter}
              language={language}
              onSpeak={speakText}
            />
          )}

          {activeTab === "pharmacy" && (
            <PharmacyShieldTab patient={activePatient} carePackage={carePackage} />
          )}

          {activeTab === "vitals" && (
            <VitalsAndIceTab
              patient={activePatient}
              carePackage={carePackage}
              onSaveVitals={handleSaveVitals}
              onAddPreVisitQuestion={handleAddPreVisitQuestion}
              onUploadSymptomPhoto={handleUploadSymptomPhoto}
            />
          )}
        </>
      )}
    </div>
  );
}
