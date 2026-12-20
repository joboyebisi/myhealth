import type { CarePackage } from "@myhealth/clinical-core";

/** A signed visit. Patient questions, pharmacy checks, and dose reminders read this record. */
export interface DoseReminder {
  id: string;
  medName: string;
  time: string;
  instruction: string;
}

export interface KnowledgeRecord {
  patientId: string;
  patientName: string;
  source: "demo" | "upload" | "typed" | "workstation";
  transcript: string;
  plan: CarePackage;
  reminders: DoseReminder[];
  updatedAt: string;
}

const PATIENT_ID = /^pat-[a-z0-9-]{1,80}$/;

export function remindersFromPlan(plan: CarePackage): DoseReminder[] {
  return plan.medications
    .filter((med) => med.active)
    .flatMap((med) =>
      (med.scheduleTimes.length > 0 ? med.scheduleTimes : ["08:00"]).map((time) => ({
        id: `${med.id}-${time}`,
        medName: `${med.genericName} ${med.strengthMg}${med.strengthUnit}`,
        time,
        instruction: med.dosageInstructions,
      }))
    );
}

export function parseKnowledgeRecord(value: unknown): KnowledgeRecord {
  if (!value || typeof value !== "object") throw new Error("Record is missing");
  const row = value as Partial<KnowledgeRecord>;
  if (!row.patientId || !PATIENT_ID.test(row.patientId)) throw new Error("Patient id is invalid");
  if (!row.patientName || typeof row.patientName !== "string") throw new Error("Patient name is missing");
  if (!row.transcript || typeof row.transcript !== "string") throw new Error("Transcript is missing");
  if (!row.plan || typeof row.plan !== "object") throw new Error("Care plan is missing");
  if (row.plan.patientId !== row.patientId) throw new Error("Plan does not match the patient");
  if (row.plan.status !== "PUBLISHED") throw new Error("Only a signed plan can be stored");
  const source = row.source ?? "typed";
  if (source !== "demo" && source !== "upload" && source !== "typed" && source !== "workstation") {
    throw new Error("Unknown capture source");
  }
  const reminders =
    Array.isArray(row.reminders) && row.reminders.length > 0
      ? row.reminders
      : remindersFromPlan(row.plan);
  return {
    patientId: row.patientId,
    patientName: row.patientName.trim(),
    source,
    transcript: row.transcript.trim(),
    plan: row.plan,
    reminders,
    updatedAt: new Date().toISOString(),
  };
}

export function isPatientId(value: string): boolean {
  return PATIENT_ID.test(value);
}
