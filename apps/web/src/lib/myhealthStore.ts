"use client";

/**
 * myHealth Real-Time Client Care Store & Cross-Tab Sync Bus
 * Created: 2026-12-17
 *
 * Persists patients, published care plans, adherence logs, side effects, and pre-visit signals
 * locally and synchronizes live between Clinician Workstation and Patient Companion via BroadcastChannel.
 */

import {
  SAMPLE_CLINICAL_CASES,
  type AdherenceLog,
  type CarePackage,
  type FhirBundle,
  type MultimodalFinding,
  type PatientRecord,
  type SideEffectLog,
  type VitalsSnapshot,
} from "@myhealth/clinical-core";

export interface MyHealthState {
  activePatientId: string;
  patients: PatientRecord[];
  carePackages: Record<string, CarePackage>; // keyed by patientId
  adherenceLogs: Record<string, AdherenceLog[]>; // keyed by patientId
  sideEffects: Record<string, SideEffectLog[]>; // keyed by patientId
  multimodalFindings: Record<string, MultimodalFinding[]>; // keyed by patientId
  fhirBundles: Record<string, FhirBundle>; // keyed by patientId
  lastSyncEvent?: {
    type: "CARE_PLAN_PUBLISHED" | "PATIENT_SIGNAL_SENT" | "VITALS_UPDATED" | "PATIENT_ADDED";
    patientId: string;
    message: string;
    at: string;
  };
}

const CHANNEL_NAME = "myhealth-care-bus-v2";
let clinicOwnerUid = "";

export function bindClinicOwner(uid: string) {
  clinicOwnerUid = uid;
}

export function emptyClinicState(): MyHealthState {
  return {
    activePatientId: "",
    patients: [],
    carePackages: {},
    adherenceLogs: {},
    sideEffects: {},
    multimodalFindings: {},
    fhirBundles: {},
  };
}

function storageKey(): string {
  return `myhealth.clinic.v2.${clinicOwnerUid || "unsigned"}`;
}

function buildInitialState(): MyHealthState {
  const patients = SAMPLE_CLINICAL_CASES.map((c) => c.patient);
  const carePackages: Record<string, CarePackage> = {};
  const adherenceLogs: Record<string, AdherenceLog[]> = {};
  const sideEffects: Record<string, SideEffectLog[]> = {};
  const multimodalFindings: Record<string, MultimodalFinding[]> = {};

  for (const c of SAMPLE_CLINICAL_CASES) {
    carePackages[c.patient.id] = c.initialCarePackage;
    adherenceLogs[c.patient.id] = [];
    sideEffects[c.patient.id] = [];
    multimodalFindings[c.patient.id] = [];
  }

  // Realistic initial morning adherence & patient signal for Amara Okafor
  adherenceLogs["pat-amara-okafor"] = [
    {
      id: "log-init-1",
      medId: "med-bisoprolol-2p5",
      medName: "Bisoprolol",
      scheduledFor: "08:00",
      status: "TAKEN",
      confirmedVia: "phone_tap",
      loggedAt: "2026-12-17T08:05:00Z",
    },
  ];
  sideEffects["pat-amara-okafor"] = [
    {
      id: "se-init-1",
      patientId: "pat-amara-okafor",
      symptomText: "Mild aching in right knee when climbing stairs; avoided Nurofen per warning.",
      severity: "mild",
      linkedMedIds: ["med-apixaban-5"],
      sharedWithClinician: true,
      loggedAt: "2026-12-17T07:40:00Z",
    },
  ];

  return {
    activePatientId: patients[0].id,
    patients,
    carePackages,
    adherenceLogs,
    sideEffects,
    multimodalFindings,
    fhirBundles: {},
  };
}

let channelInstance: BroadcastChannel | null = null;
function getChannel(): BroadcastChannel | null {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") return null;
  if (!channelInstance) {
    channelInstance = new BroadcastChannel(CHANNEL_NAME);
  }
  return channelInstance;
}

export function loadMyHealthState(): MyHealthState {
  if (typeof window === "undefined" || !clinicOwnerUid) return emptyClinicState();
  try {
    const raw = window.localStorage.getItem(storageKey());
    if (!raw) return emptyClinicState();
    const parsed = JSON.parse(raw) as MyHealthState;
    if (!Array.isArray(parsed.patients)) return emptyClinicState();
    return parsed;
  } catch {
    return emptyClinicState();
  }
}

export function saveMyHealthState(next: MyHealthState): MyHealthState {
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(storageKey(), JSON.stringify(next));
      getChannel()?.postMessage({ type: "STATE_UPDATED", ownerUid: clinicOwnerUid, payload: next });
      const owner = clinicOwnerUid;
      void import("@/lib/firebaseClient").then(async ({ patientIdToken }) => {
        const token = await patientIdToken();
        if (!token || owner !== clinicOwnerUid) return;
        await fetch("/api/clinic/panel", {
          method: "PUT",
          headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
          body: JSON.stringify({ panel: next }),
        });
      }).catch(() => {});
    } catch {
      // Storage quota fallback
    }
  }
  return next;
}

export function resetMyHealthState(): MyHealthState {
  return saveMyHealthState(emptyClinicState());
}

export function subscribeMyHealthState(onUpdate: (state: MyHealthState) => void): () => void {
  if (typeof window === "undefined") return () => {};

  const ch = getChannel();
  const handleChannel = (ev: MessageEvent) => {
    if (ev.data?.type === "STATE_UPDATED" && ev.data.ownerUid === clinicOwnerUid && ev.data.payload) {
      onUpdate(ev.data.payload as MyHealthState);
    }
  };

  const handleStorage = (ev: StorageEvent) => {
    if (ev.key === storageKey() && ev.newValue) {
      try {
        onUpdate(JSON.parse(ev.newValue) as MyHealthState);
      } catch {
        // Ignore malformed
      }
    }
  };

  ch?.addEventListener("message", handleChannel);
  window.addEventListener("storage", handleStorage);

  return () => {
    ch?.removeEventListener("message", handleChannel);
    window.removeEventListener("storage", handleStorage);
  };
}

export function getSampleTranscriptForPatient(patientId: string): string {
  const found = SAMPLE_CLINICAL_CASES.find((c) => c.patient.id === patientId);
  return found?.sampleTranscript ?? "";
}

export function getSampleLetterForPatient(patientId: string): string {
  const found = SAMPLE_CLINICAL_CASES.find((c) => c.patient.id === patientId);
  return found?.sampleClinicLetter ?? "";
}

export function updatePatientVitals(
  state: MyHealthState,
  patientId: string,
  vitals: VitalsSnapshot
): MyHealthState {
  const patients = state.patients.map((p) =>
    p.id === patientId
      ? {
          ...p,
          vitals,
          unreadSignalsCount: vitals.sharedWithClinician
            ? p.unreadSignalsCount + 1
            : p.unreadSignalsCount,
        }
      : p
  );
  return saveMyHealthState({
    ...state,
    patients,
    lastSyncEvent: {
      type: "VITALS_UPDATED",
      patientId,
      message: "Updated home vitals shared with clinician queue.",
      at: new Date().toISOString(),
    },
  });
}

export function publishCarePlanToPatient(
  state: MyHealthState,
  patientId: string,
  carePackage: CarePackage,
  fhirBundle: FhirBundle,
  findings?: MultimodalFinding[]
): MyHealthState {
  const patients = state.patients.map((p) =>
    p.id === patientId
      ? { ...p, activeCarePackageId: carePackage.id, unreadSignalsCount: 0 }
      : p
  );
  return saveMyHealthState({
    ...state,
    patients,
    carePackages: { ...state.carePackages, [patientId]: carePackage },
    fhirBundles: { ...state.fhirBundles, [patientId]: fhirBundle },
    multimodalFindings: findings
      ? { ...state.multimodalFindings, [patientId]: findings }
      : state.multimodalFindings,
    lastSyncEvent: {
      type: "CARE_PLAN_PUBLISHED",
      patientId,
      message: `Clinician signed & published "${carePackage.title}" live to patient companion.`,
      at: new Date().toISOString(),
    },
  });
}

export function logPatientSideEffect(
  state: MyHealthState,
  patientId: string,
  entry: SideEffectLog
): MyHealthState {
  const existing = state.sideEffects[patientId] ?? [];
  const patients = state.patients.map((p) =>
    p.id === patientId
      ? {
          ...p,
          unreadSignalsCount: entry.sharedWithClinician
            ? p.unreadSignalsCount + 1
            : p.unreadSignalsCount,
        }
      : p
  );
  return saveMyHealthState({
    ...state,
    patients,
    sideEffects: {
      ...state.sideEffects,
      [patientId]: [entry, ...existing],
    },
    lastSyncEvent: {
      type: "PATIENT_SIGNAL_SENT",
      patientId,
      message: `Patient logged ${entry.severity} side effect for clinician review.`,
      at: new Date().toISOString(),
    },
  });
}

export function addPatientPreVisitQuestion(
  state: MyHealthState,
  patientId: string,
  question: string
): MyHealthState {
  const trimmed = question.trim();
  if (!trimmed) return state;
  const patients = state.patients.map((p) =>
    p.id === patientId
      ? {
          ...p,
          preVisitQuestions: [trimmed, ...p.preVisitQuestions],
          unreadSignalsCount: p.unreadSignalsCount + 1,
        }
      : p
  );
  return saveMyHealthState({
    ...state,
    patients,
    lastSyncEvent: {
      type: "PATIENT_SIGNAL_SENT",
      patientId,
      message: "Patient added a pre-visit question for next appointment.",
      at: new Date().toISOString(),
    },
  });
}

export function appendPatientAdherence(
  state: MyHealthState,
  patientId: string,
  log: AdherenceLog,
  decrementMedId?: string
): MyHealthState {
  const existing = state.adherenceLogs[patientId] ?? [];
  const pkg = state.carePackages[patientId];
  let nextPackages = state.carePackages;

  if (pkg && decrementMedId) {
    nextPackages = {
      ...state.carePackages,
      [patientId]: {
        ...pkg,
        medications: pkg.medications.map((m) =>
          m.id === decrementMedId
            ? { ...m, remainingQuantity: Math.max(0, m.remainingQuantity - 1) }
            : m
        ),
      },
    };
  }

  return saveMyHealthState({
    ...state,
    carePackages: nextPackages,
    adherenceLogs: {
      ...state.adherenceLogs,
      [patientId]: [log, ...existing],
    },
  });
}

export function appendMultimodalFinding(
  state: MyHealthState,
  patientId: string,
  finding: MultimodalFinding,
  fromPatient: boolean
): MyHealthState {
  const existing = state.multimodalFindings[patientId] ?? [];
  const patients = fromPatient
    ? state.patients.map((p) =>
        p.id === patientId ? { ...p, unreadSignalsCount: p.unreadSignalsCount + 1 } : p
      )
    : state.patients;
  return saveMyHealthState({
    ...state,
    patients,
    multimodalFindings: {
      ...state.multimodalFindings,
      [patientId]: [finding, ...existing],
    },
    ...(fromPatient
      ? {
          lastSyncEvent: {
            type: "PATIENT_SIGNAL_SENT",
            patientId,
            message: `Patient uploaded ${finding.modality.replace("_", " ")} photo for clinician review.`,
            at: new Date().toISOString(),
          },
        }
      : {}),
  });
}
