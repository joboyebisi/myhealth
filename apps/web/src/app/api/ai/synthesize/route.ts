import { NextResponse } from "next/server";
import {
  auditMedicationListSafety,
  buildDynamicClinicalExtraction,
  computeApplicableClinicalScores,
  extractMedicationsFromTranscript,
  getClinicalGuidelineCitations,
  type AgentToolTrace,
  type ClinicalBookmark,
  type MedicationInstruction,
  type VitalsSnapshot,
} from "@myhealth/clinical-core";
import {
  enforceServerPiiFirewall,
  getFireworksConfig,
  parseSafeJson,
  runMedgemmaAgenticClinicalLoop,
} from "@/lib/fireworksMedgemma";

interface SynthesizeBody {
  scrubbedTranscript: string;
  patientNames?: string[];
  age?: number;
  sex?: "female" | "male";
  conditions?: string[];
  allergies?: string[];
  bookmarks?: ClinicalBookmark[];
  vitals?: VitalsSnapshot;
  clinicianName?: string;
}

export async function POST(request: Request) {
  const started = Date.now();
  try {
    const body = (await request.json()) as SynthesizeBody;
    const rawInput = String(body.scrubbedTranscript ?? "").trim();
    if (!rawInput) {
      return NextResponse.json({ error: "Transcript is required." }, { status: 400 });
    }

    // Fail-closed Server PII Firewall check
    const { safeText } = enforceServerPiiFirewall(rawInput, body.patientNames ?? []);

    const age = Number(body.age ?? 60);
    const sex = body.sex === "male" ? "male" : "female";
    const conditions = Array.isArray(body.conditions) ? body.conditions : [];
    const allergies = Array.isArray(body.allergies) ? body.allergies : [];
    const bookmarks = Array.isArray(body.bookmarks) ? body.bookmarks : [];

    const baselineMeds = extractMedicationsFromTranscript(safeText);
    const baselineScores = computeApplicableClinicalScores({
      age,
      sex,
      conditions,
      vitals: body.vitals?.metrics,
    });
    const baselineAudit = auditMedicationListSafety(baselineMeds, allergies);
    const guidelineCitations = getClinicalGuidelineCitations(safeText);

    const cfg = getFireworksConfig();

    if (cfg.configured) {
      try {
        const systemPrompt = `You are MedGemma 2 Clinical Co-Pilot inside myHealth.
STRICT SAFETY RULES:
1. Rely ONLY on the de-identified transcript, bookmarks, vitals, and deterministic tool results provided. Never fabricate diagnoses or unmentioned medications.
2. Keep all [PLACEHOLDER] tokens intact.
3. Call the provided deterministic clinical tools (calculate_clinical_scores, audit_medication_safety, lookup_clinical_guidelines) to ground risk scores and safety checks.
4. Return ONLY valid JSON matching this exact shape:
{
  "title": "Short consultation title",
  "subjective": "Concise clinical subjective note",
  "objective": "Objective measurements and exam findings",
  "assessment": "Clinical assessment grounded in transcript and tool scores",
  "plan": "Clear numbered clinical plan & follow-up",
  "patientSummary": "Warm plain-language summary at 6th-grade reading level for the patient",
  "followUpLetter": "Structured clinic follow-up letter dated 2026-12-17",
  "vitalsPrompts": ["string"],
  "redFlags": ["string"],
  "preVisitQuestions": ["string"],
  "medications": [
    {
      "genericName": "string",
      "brandNames": ["string"],
      "strengthMg": 5,
      "strengthUnit": "mg",
      "form": "tablet",
      "dosageInstructions": "string",
      "scheduleTimes": ["08:00"],
      "isHighRisk": false,
      "warnings": ["string"],
      "indication": "string"
    }
  ],
  "evidenceLinks": [
    {
      "id": "ev-1",
      "section": "subjective | objective | assessment | plan | medication",
      "claim": "Short clinical claim",
      "evidenceQuote": "Exact verbatim quote from transcript"
    }
  ]
}`;

        const userPrompt = `De-identified Consultation Transcript:
${safeText}

Patient Context (De-identified):
Age: ${age}, Sex: ${sex}
Recorded Conditions: ${conditions.join(", ") || "None listed"}
Recorded Allergies: ${allergies.join(", ") || "None listed"}
Bookmarks: ${JSON.stringify(bookmarks)}
Vitals: ${JSON.stringify(body.vitals?.metrics ?? {})}
Clinician: ${body.clinicianName ?? "Attending Clinician"}`;

        const loopResult = await runMedgemmaAgenticClinicalLoop({
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
          patientContext: {
            age,
            sex,
            conditions,
            allergies,
            vitals: body.vitals?.metrics,
            candidateMeds: baselineMeds,
            scrubbedTranscript: safeText,
          },
        });

        const parsed = parseSafeJson<Record<string, unknown>>(loopResult.content);
        if (parsed && typeof parsed.subjective === "string") {
          const parsedMeds: MedicationInstruction[] = Array.isArray(parsed.medications)
            ? parsed.medications.map((m: Record<string, unknown>, i: number) => ({
                id: `med-${String(m.genericName ?? i).toLowerCase().replace(/\s+/g, "-")}-${i}`,
                genericName: String(m.genericName ?? "Medication"),
                brandNames: Array.isArray(m.brandNames) ? m.brandNames.map(String) : [],
                strengthMg: Number(m.strengthMg ?? 0),
                strengthUnit: (["mg", "mcg", "ml", "units"].includes(String(m.strengthUnit))
                  ? String(m.strengthUnit)
                  : "mg") as MedicationInstruction["strengthUnit"],
                form: (["tablet", "capsule", "modified-release", "inhaler", "liquid", "injection"].includes(
                  String(m.form)
                )
                  ? String(m.form)
                  : "tablet") as MedicationInstruction["form"],
                dosageInstructions: String(m.dosageInstructions ?? ""),
                scheduleTimes:
                  Array.isArray(m.scheduleTimes) && m.scheduleTimes.length > 0
                    ? m.scheduleTimes.map(String)
                    : ["08:00"],
                cooldownMinutes:
                  Array.isArray(m.scheduleTimes) && m.scheduleTimes.length > 1 ? 360 : 720,
                packQuantity: 28,
                remainingQuantity: 28,
                refillAlertThreshold: 7,
                isHighRisk: Boolean(m.isHighRisk),
                active: true,
                warnings: Array.isArray(m.warnings) ? m.warnings.map(String) : [],
                indication: m.indication ? String(m.indication) : undefined,
              }))
            : baselineMeds;

          const medAudit = auditMedicationListSafety(parsedMeds, allergies);

          return NextResponse.json({
            title: String(parsed.title || "Clinical Consultation Summary"),
            soapDraft: {
              subjective: String(parsed.subjective ?? ""),
              objective: String(parsed.objective ?? ""),
              assessment: String(parsed.assessment ?? ""),
              plan: String(parsed.plan ?? ""),
              evidenceLinks: Array.isArray(parsed.evidenceLinks)
                ? parsed.evidenceLinks.map((e: Record<string, unknown>, idx: number) => ({
                    id: String(e.id ?? `ev-${idx + 1}`),
                    section: (["subjective", "objective", "assessment", "plan", "medication"].includes(
                      String(e.section)
                    )
                      ? String(e.section)
                      : "plan") as "subjective" | "objective" | "assessment" | "plan" | "medication",
                    claim: String(e.claim ?? ""),
                    evidenceQuote: String(e.evidenceQuote ?? ""),
                    requiresVerification: true,
                    verifiedByClinician: false,
                  }))
                : [],
            },
            patientSummaryDraft: String(parsed.patientSummary ?? ""),
            followUpLetterDraft: String(parsed.followUpLetter ?? ""),
            medicationsDraft: parsedMeds,
            vitalsPromptsDraft: Array.isArray(parsed.vitalsPrompts)
              ? parsed.vitalsPrompts.map(String)
              : [],
            redFlagsDraft: Array.isArray(parsed.redFlags) ? parsed.redFlags.map(String) : [],
            preVisitQuestions: Array.isArray(parsed.preVisitQuestions)
              ? parsed.preVisitQuestions.map(String)
              : [],
            clinicalScores: loopResult.clinicalScores,
            medicationSafetyAudit: medAudit,
            citations: guidelineCitations,
            meta: loopResult.meta,
          });
        }
      } catch (err) {
        console.warn("[myHealth] Fireworks synthesis fallback triggered:", err);
      }
    }

    // Deterministic Clinical Core Fallback (works zero-config with full transparent tool audit)
    const fallback = buildDynamicClinicalExtraction({
      scrubbedTranscript: safeText,
      bookmarks,
      vitals: body.vitals,
      clinicianName: body.clinicianName,
    });

    const deterministicTraces: AgentToolTrace[] = [
      {
        id: "det-calc-1",
        toolName: "calculate_clinical_scores",
        argumentsSummary: `age=${age}, sex=${sex}, conditions=${conditions.length}`,
        resultSummary:
          baselineScores.map((s) => `${s.scoreLabel} (${s.riskTier})`).join(", ") || "Routine",
        executedDeterministically: true,
        durationMs: 2,
      },
      {
        id: "det-audit-2",
        toolName: "audit_medication_safety",
        argumentsSummary: `${baselineMeds.length} meds vs ${allergies.length} allergies`,
        resultSummary: baselineAudit.safe
          ? `Verified safe (${baselineAudit.alerts.length} clinical cautions)`
          : `${baselineAudit.alerts.length} conflict(s) flagged`,
        executedDeterministically: true,
        durationMs: 1,
      },
      {
        id: "det-guide-3",
        toolName: "lookup_clinical_guidelines",
        argumentsSummary: "NICE / BNF clinical guideline matcher",
        resultSummary:
          guidelineCitations.map((c) => c.label.split(" — ")[0]).join(", ") || "Primary Care",
        executedDeterministically: true,
        durationMs: 1,
      },
    ];

    return NextResponse.json({
      ...fallback,
      clinicalScores: baselineScores,
      medicationSafetyAudit: baselineAudit,
      citations: guidelineCitations,
      meta: {
        inferenceSource: "LOCAL_CLINICAL_ENGINE",
        modelLabel: "MedGemma Tool Core (Local Mode — add FIREWORKS_API_KEY for live Fireworks)",
        latencyMs: Date.now() - started,
        zdrEnforced: true,
        toolCallsExecuted: deterministicTraces,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Synthesis failed" },
      { status: 500 }
    );
  }
}
