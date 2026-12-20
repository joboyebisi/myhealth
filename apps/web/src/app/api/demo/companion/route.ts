import { NextResponse } from "next/server";
import {
  buildDynamicClinicalExtraction,
  scrubPiiDeterministic,
  type CarePackage,
} from "@myhealth/clinical-core";
import { profileByEmail } from "@/lib/accountDirectory";
import { readAccountPlan } from "@/lib/accountPlan";
import { DEMO_VISIT_TRANSCRIPT } from "@/lib/demoVisit";

export const dynamic = "force-dynamic";

const DEMO_PATIENT_EMAIL = "priya.nair.mh20@example.com";
const DEMO_PATIENT_NAME = "Priya Nair";
const DEMO_CLINICIAN_NAME = "Jordan Hale";

function planFromDemoVisit(): CarePackage {
  const scrubbed = scrubPiiDeterministic(DEMO_VISIT_TRANSCRIPT, { patientNames: [DEMO_PATIENT_NAME] });
  const draft = buildDynamicClinicalExtraction({
    scrubbedTranscript: scrubbed.scrubbedText,
    bookmarks: [],
    clinicianName: DEMO_CLINICIAN_NAME,
  });
  return {
    id: "pkg-demo-priya",
    encounterId: "enc-demo-priya",
    patientId: "pat-demo-priya",
    clinicianName: DEMO_CLINICIAN_NAME,
    clinicName: "Thames Valley Primary Care",
    visitDate: "2026-12-17",
    title: draft.title || "Clinical Review & Ramipril Plan",
    summaryPlain: draft.patientSummaryDraft,
    keyTakeaways: draft.medicationsDraft
      .slice(0, 4)
      .map((med) => `${med.genericName} ${med.strengthMg}${med.strengthUnit}: ${med.dosageInstructions}`),
    followUpLetter: draft.followUpLetterDraft,
    medications: draft.medicationsDraft,
    vitalsPrompts: draft.vitalsPromptsDraft,
    redFlags: draft.redFlagsDraft,
    preVisitQuestions: draft.preVisitQuestions,
    clinicalScores: [],
    citations: [],
    publishedAt: "2026-12-20T18:53:31.993Z",
    status: "PUBLISHED",
  };
}

function isJordanDemoPlan(plan: CarePackage | undefined): plan is CarePackage {
  if (!plan) return false;
  if (!/jordan/i.test(plan.clinicianName)) return false;
  const names = plan.medications.map((med) => med.genericName.toLowerCase());
  return names.some((name) => name.includes("ramipril")) && names.some((name) => name.includes("apixaban"));
}

export async function GET() {
  try {
    const profile = await profileByEmail(DEMO_PATIENT_EMAIL);
    if (profile?.role === "patient") {
      const saved = await readAccountPlan(profile.uid);
      const plan = saved?.record.plan;
      if (isJordanDemoPlan(plan)) {
        return NextResponse.json({
          name: DEMO_PATIENT_NAME,
          email: DEMO_PATIENT_EMAIL,
          plan,
        });
      }
    }
  } catch {
    /* The demo visit plan below still opens the companion. */
  }
  return NextResponse.json({
    name: DEMO_PATIENT_NAME,
    email: DEMO_PATIENT_EMAIL,
    plan: planFromDemoVisit(),
  });
}
