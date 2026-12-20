/**
 * myHealth Deterministic Clinical Extractor, Plain-English Glossary & Guideline Citations
 * Created: 2026-12-17
 */

import { DRUG_KNOWLEDGE_CATALOG } from "./pharmacyVerifier.js";
import type {
  ClinicalBookmark,
  ClinicalTermExplanation,
  EvidenceLink,
  MedicationInstruction,
  SoapDraft,
  SourceCitation,
  VitalsSnapshot,
} from "./types.js";

const CLINICAL_GLOSSARY: Array<{ pattern: RegExp; term: string; meaning: string }> = [
  {
    pattern: /\bhypertension\b/i,
    term: "Hypertension",
    meaning: "Long-term high blood pressure, meaning the force of blood against artery walls stays higher than target.",
  },
  {
    pattern: /\batrial fibrillation|\bafib\b/i,
    term: "Atrial fibrillation (AF)",
    meaning: "An irregular and sometimes fast heart rhythm that can raise stroke risk unless managed with rhythm/rate control and blood thinners.",
  },
  {
    pattern: /\banticoagulant|doac\b/i,
    term: "Anticoagulant (DOAC)",
    meaning: "A blood-thinning medicine that helps prevent dangerous blood clots and strokes.",
  },
  {
    pattern: /\bhba1c\b/i,
    term: "HbA1c",
    meaning: "A blood test showing your average blood sugar level over the past 2 to 3 months.",
  },
  {
    pattern: /\begfr\b/i,
    term: "eGFR",
    meaning: "Estimated Glomerular Filtration Rate — a blood test estimate of how well your kidneys filter waste.",
  },
  {
    pattern: /\bu&es|urea and electrolytes\b/i,
    term: "U&Es (Urea & Electrolytes)",
    meaning: "A routine blood test checking kidney function and salt/potassium balance.",
  },
  {
    pattern: /\bmodified[\s-]release|\bslow[\s-]release|\bmr\b/i,
    term: "Modified-release (MR)",
    meaning: "A tablet designed to release medicine slowly over many hours; it should be swallowed whole, not crushed.",
  },
  {
    pattern: /\bstatin|hyperlipidaemia|dyslipidaemia\b/i,
    term: "Dyslipidaemia / Statin",
    meaning: "Elevated cholesterol or fats in the blood, often treated with a statin to protect heart arteries.",
  },
  {
    pattern: /\bcha2ds2[\s-]?vasc\b/i,
    term: "CHA₂DS₂-VASc score",
    meaning: "A clinical point score doctors use to estimate stroke risk in people with atrial fibrillation.",
  },
  {
    pattern: /\bsglt2\b/i,
    term: "SGLT2 inhibitor",
    meaning: "A medicine that helps protect the kidneys and heart while lowering blood sugar through the urine.",
  },
  {
    pattern: /\berythema|maculopapular|urticaria\b/i,
    term: "Erythema / Urticaria",
    meaning: "Redness of the skin or raised itchy hives, often caused by irritation or an allergic reaction.",
  },
];

const GUIDELINE_RULES: Array<{ pattern: RegExp; citation: SourceCitation }> = [
  {
    pattern: /\b(hypertension|blood pressure|ramipril|amlodipine|lisinopril)\b/i,
    citation: {
      label: "NICE NG136 — Hypertension in adults: diagnosis and management",
      type: "guideline",
    },
  },
  {
    pattern: /\b(atrial fibrillation|afib|apixaban|rivaroxaban|bisoprolol|cha2ds2)\b/i,
    citation: {
      label: "NICE NG196 — Atrial fibrillation: diagnosis and management",
      type: "guideline",
    },
  },
  {
    pattern: /\b(diabetes|hba1c|metformin|dapagliflozin|glucose)\b/i,
    citation: {
      label: "NICE NG28 — Type 2 diabetes in adults: management",
      type: "guideline",
    },
  },
  {
    pattern: /\b(egfr|ckd|creatinine|kidney|u&es)\b/i,
    citation: {
      label: "NICE NG203 — Chronic kidney disease: assessment and management",
      type: "guideline",
    },
  },
  {
    pattern: /\b(salbutamol|asthma|inhaler|wheeze)\b/i,
    citation: {
      label: "NICE NG245 — Asthma: diagnosis, monitoring and chronic management",
      type: "guideline",
    },
  },
];

export function extractClinicalGlossary(text: string): ClinicalTermExplanation[] {
  return CLINICAL_GLOSSARY.filter((g) => g.pattern.test(text)).map((g) => ({
    clinicalTerm: g.term,
    plainMeaning: g.meaning,
    source: "myHealth Plain-English Glossary",
  }));
}

export function getClinicalGuidelineCitations(text: string): SourceCitation[] {
  return GUIDELINE_RULES.filter((r) => r.pattern.test(text)).map((r) => r.citation);
}

const NOT_A_PRESCRIPTION =
  /\b(avoid|stop|stopped|never|allergic|allergy|reaction|swelling|do not|don't|must not|not take|after)\b/i;

const STRENGTH = /(\d+(?:\.\d+)?)\s*(mg|mcg|milligrams?|micrograms?|ml|units)\b/i;

function drugMentions(transcript: string): Array<{ index: number; length: number }> {
  const spans: Array<{ index: number; length: number }> = [];
  const names = DRUG_KNOWLEDGE_CATALOG.flatMap((entry) => [entry.generic, ...entry.brands]);
  for (const name of names) {
    const re = new RegExp(`\\b${name}\\b`, "gi");
    let match: RegExpExecArray | null;
    while ((match = re.exec(transcript))) {
      spans.push({ index: match.index, length: match[0].length });
    }
  }
  return spans.sort((a, b) => a.index - b.index);
}

/** A full stop, not the dot inside 2.5. */
function lastSentenceBreak(text: string): number {
  const matches = [...text.matchAll(/(?<!\d)\.(?!\d)|[!?\n]/g)];
  const last = matches.at(-1);
  return last?.index ?? -1;
}

/** Words that belong to this medicine, not the next drug in the same sentence. */
function clauseForDrug(
  transcript: string,
  start: number,
  spans: Array<{ index: number; length: number }>
): string {
  const next = spans.find((span) => span.index > start);
  const previous = [...spans].reverse().find((span) => span.index + span.length <= start);
  let from = Math.max(previous ? previous.index + previous.length : 0, start - 48);
  const before = transcript.slice(from, start);
  const breakAt = lastSentenceBreak(before);
  if (breakAt >= 0) from += breakAt + 1;
  let to = next ? next.index : Math.min(transcript.length, start + 96);
  const after = transcript.slice(start, to);
  const sentenceEnd = lastSentenceBreak(after);
  if (sentenceEnd >= 0) to = start + sentenceEnd;
  return transcript.slice(from, to);
}

export function extractMedicationsFromTranscript(transcript: string): MedicationInstruction[] {
  const found: MedicationInstruction[] = [];
  const spans = drugMentions(transcript);

  for (const entry of DRUG_KNOWLEDGE_CATALOG) {
    const names = [entry.generic, ...entry.brands];
    const mentions = spans.filter((span) =>
      names.some((name) => transcript.slice(span.index, span.index + span.length).toLowerCase() === name)
    );
    const clause = mentions
      .map((span) => clauseForDrug(transcript, span.index, spans))
      .find((text) => {
        const nameAt = text.toLowerCase().search(new RegExp(`\\b(?:${names.join("|")})\\b`));
        const before = nameAt > 0 ? text.slice(0, nameAt) : "";
        return (
          !NOT_A_PRESCRIPTION.test(before) &&
          STRENGTH.test(text)
        );
      });
    if (!clause) continue;

    const strengthMatch = clause.match(STRENGTH);
    const strengthMg = strengthMatch ? Number(strengthMatch[1]) : 0;
    const rawUnit = strengthMatch?.[2]?.toLowerCase() ?? "mg";
    const strengthUnit = (
      rawUnit.startsWith("milli") ? "mg" : rawUnit.startsWith("micro") ? "mcg" : rawUnit
    ) as MedicationInstruction["strengthUnit"];
    if (!strengthMg) continue;

    const isMr = /\b(modified[\s-]release|slow[\s-]release|mr|sr|xl)\b/i.test(clause);
    const isTwiceDaily = /\b(twice\s*(?:a\s*)?day|bd|bid|morning\s*and\s*evening)\b/i.test(clause);
    const isEvening = /\b(at\s*night|evening|bedtime|nocte)\b/i.test(clause);

    const scheduleTimes = isTwiceDaily
      ? ["08:00", "20:00"]
      : isEvening
      ? ["21:00"]
      : ["08:00"];

    const isHighRisk = entry.drugClass === "anticoagulant" || entry.generic === "metformin";
    const warnings: string[] = [];
    if (entry.drugClass === "anticoagulant") {
      warnings.push("Avoid OTC ibuprofen/naproxen (bleeding risk). Report unusual bruising or bleeding.");
    }
    if (entry.drugClass === "ace_inhibitor") {
      warnings.push("Report persistent dry cough or swelling of lips/face; check U&Es blood test.");
    }
    if (entry.generic === "metformin") {
      warnings.push("Take with food to reduce stomach upset; pause during severe dehydration/illness ('sick day rules').");
    }

    found.push({
      id: `med-${entry.generic.replace(/\s+/g, "-")}-${found.length + 1}`,
      genericName: entry.generic.charAt(0).toUpperCase() + entry.generic.slice(1),
      brandNames: entry.brands.map((b) => b.charAt(0).toUpperCase() + b.slice(1)),
      strengthMg,
      strengthUnit,
      form: isMr
        ? "modified-release"
        : entry.drugClass === "saba_inhaler"
        ? "inhaler"
        : "tablet",
      dosageInstructions: isTwiceDaily
        ? "Take one tablet twice daily (morning and evening)."
        : isEvening
        ? "Take one tablet once daily in the evening."
        : "Take one tablet once daily in the morning.",
      scheduleTimes,
      cooldownMinutes: isTwiceDaily ? 360 : 720,
      packQuantity: 28,
      remainingQuantity: 28,
      refillAlertThreshold: 7,
      isHighRisk,
      active: true,
      warnings,
    });
  }

  return found;
}

export function buildDynamicClinicalExtraction(params: {
  scrubbedTranscript: string;
  bookmarks: ClinicalBookmark[];
  vitals?: VitalsSnapshot;
  clinicianName?: string;
}): {
  title: string;
  soapDraft: SoapDraft;
  patientSummaryDraft: string;
  followUpLetterDraft: string;
  medicationsDraft: MedicationInstruction[];
  vitalsPromptsDraft: string[];
  redFlagsDraft: string[];
  preVisitQuestions: string[];
} {
  const sentences = params.scrubbedTranscript
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 10);

  const meds = extractMedicationsFromTranscript(params.scrubbedTranscript);

  const patientLines = sentences.filter((s) => /^patient:/i.test(s) || /\b(feel|feeling|dizzy|tired|pain|rash|breath|noticed|home)\b/i.test(s));
  const clinicianPlanLines = sentences.filter((s) => /\b(start|continue|increase|check|blood test|follow[\s-]?up|avoid|take|review|monitor)\b/i.test(s));
  const objectiveLines = sentences.filter((s) => /\b(bp|blood pressure|heart rate|pulse|spo2|hba1c|egfr|creatinine|exam|clear|regular|irregular)\b/i.test(s));

  const vitalsStr = params.vitals
    ? `Recorded vitals: BP ${params.vitals.metrics.avgSystolicMmHg ?? "—"}/${params.vitals.metrics.avgDiastolicMmHg ?? "—"} mmHg, HR ${params.vitals.metrics.restingHeartRateBpm ?? params.vitals.metrics.avgHeartRateBpm ?? "—"} bpm, SpO2 ${params.vitals.metrics.minSpo2Pct ?? "—"}%.`
    : "";

  const subjective =
    patientLines.slice(0, 3).join(" ") ||
    sentences.slice(0, 2).join(" ") ||
    "Consultation reviewed per transcript.";

  const objective =
    [vitalsStr, ...objectiveLines.slice(0, 2)].filter(Boolean).join(" ") ||
    "Clinical examination and vitals documented in encounter.";

  const assessment =
    sentences.find((s) => /\b(hypertension|atrial fibrillation|diabetes|ckd|asthma|dermatitis|eczema|infection|controlled|elevated)\b/i.test(s)) ||
    "Ongoing chronic condition review based on de-identified consultation record.";

  const plan =
    clinicianPlanLines.slice(0, 3).join(" ") ||
    (meds.length > 0
      ? `Continue/initiate ${meds.map((m) => `${m.genericName} ${m.strengthMg}${m.strengthUnit}`).join(", ")} with follow-up monitoring.`
      : "Follow-up review and routine safety-netting discussed.");

  const evidenceLinks: EvidenceLink[] = [];
  if (patientLines[0]) {
    evidenceLinks.push({
      id: "ev-1",
      section: "subjective",
      claim: "Patient-reported history & symptoms",
      evidenceQuote: patientLines[0],
      requiresVerification: true,
      verifiedByClinician: false,
    });
  }
  if (objectiveLines[0]) {
    evidenceLinks.push({
      id: "ev-2",
      section: "objective",
      claim: "Objective measurement / test finding",
      evidenceQuote: objectiveLines[0],
      requiresVerification: true,
      verifiedByClinician: false,
    });
  }
  if (clinicianPlanLines[0]) {
    evidenceLinks.push({
      id: "ev-3",
      section: "plan",
      claim: "Agreed treatment & follow-up action",
      evidenceQuote: clinicianPlanLines[0],
      requiresVerification: true,
      verifiedByClinician: false,
    });
  }
  for (const med of meds.slice(0, 2)) {
    const quote = sentences.find((s) => s.toLowerCase().includes(med.genericName.toLowerCase()));
    if (quote) {
      evidenceLinks.push({
        id: `ev-med-${med.id}`,
        section: "medication",
        claim: `${med.genericName} ${med.strengthMg}${med.strengthUnit} — ${med.dosageInstructions}`,
        evidenceQuote: quote,
        requiresVerification: true,
        verifiedByClinician: false,
      });
    }
  }

  const medSummary =
    meds.length > 0
      ? `Your confirmed medicines are: ${meds.map((m) => `${m.genericName} ${m.strengthMg}${m.strengthUnit} (${m.dosageInstructions})`).join("; ")}.`
      : "Continue your current agreed care plan as discussed today.";

  const patientSummaryDraft = `During today's visit we reviewed your symptoms and recent measurements. ${medSummary} Please use the Pharmacy Shield before picking up or adding any over-the-counter medicines, and check your red-flag guidance if anything suddenly worsens.`;

  const followUpLetterDraft = `Clinic Visit Summary (2026-12-17)\nClinician: ${params.clinicianName ?? "Attending Clinician"}\n\nSummary: ${assessment}\n\nPlan: ${plan}\n\nMedications:\n${
    meds.length > 0
      ? meds.map((m) => `- ${m.genericName} ${m.strengthMg}${m.strengthUnit} (${m.form}): ${m.dosageInstructions}`).join("\n")
      : "- No medication changes recorded."
  }`;

  return {
    title: meds.length > 0 ? `Clinical Review & ${meds[0].genericName} Plan` : "Clinical Consultation Summary",
    soapDraft: {
      subjective,
      objective,
      assessment,
      plan,
      evidenceLinks,
    },
    patientSummaryDraft,
    followUpLetterDraft,
    medicationsDraft: meds,
    vitalsPromptsDraft: [
      "Log morning and evening home blood pressure twice this week.",
      "Note any dizziness, unusual bruising, or new side effects before your next review.",
    ],
    redFlagsDraft: [
      "Call 999 / 911 immediately for chest pain, severe breathlessness, facial/throat swelling, or sudden weakness.",
      "Call NHS 111 or your clinic urgently for fainting, severe dizziness, or accidental double-dosing.",
    ],
    preVisitQuestions: [
      "Are my home blood pressure and wearable trends moving into the target range?",
      "When should my next blood test (U&Es / HbA1c) be booked?",
      "Are any over-the-counter painkillers or cold remedies unsafe with my medicines?",
    ],
  };
}
