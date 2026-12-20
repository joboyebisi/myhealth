import type { CarePackage } from "@myhealth/clinical-core";
import { patientIdToken } from "@/lib/firebaseClient";
import { remindersFromPlan, type KnowledgeRecord } from "@/lib/knowledgeRecord";

export async function shareSignedPlan(input: {
  patientId: string;
  patientName: string;
  source: KnowledgeRecord["source"];
  transcript: string;
  plan: CarePackage;
}): Promise<{ ok: true; record: KnowledgeRecord } | { ok: false; error: string }> {
  const body: KnowledgeRecord = {
    ...input,
    reminders: remindersFromPlan(input.plan),
    updatedAt: new Date().toISOString(),
  };
  try {
    const res = await fetch("/api/knowledge", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = (await res.json()) as KnowledgeRecord & { error?: string };
    if (!res.ok) return { ok: false, error: data.error || "Could not share the plan" };
    return { ok: true, record: data };
  } catch {
    return { ok: false, error: "Could not reach the care record" };
  }
}

export async function deliverSignedPlan(input: {
  patientEmail: string;
  record: KnowledgeRecord;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const token = await patientIdToken();
  if (!token) return { ok: false, error: "Sign in again before sharing." };
  try {
    const res = await fetch("/api/clinic/deliver", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { ok: false, error: data.error || "Could not share the plan" };
    return { ok: true };
  } catch {
    return { ok: false, error: "Could not reach the patient's account" };
  }
}
