/**
 * myHealth Offline Pharmacy Safety Engine & Anti-Double-Dosing Guard
 * Created: 2026-12-17
 */

import type {
  AdherenceLog,
  DoseSafetyEvaluation,
  Gs1ParsedData,
  MedicationInstruction,
  PharmacyScanInput,
  PharmacyScanResult,
} from "./types.js";

interface DrugKnowledgeEntry {
  generic: string;
  brands: string[];
  drugClass: string;
  activeIngredients: string[];
  allergyGroups: string[];
}

export const DRUG_KNOWLEDGE_CATALOG: DrugKnowledgeEntry[] = [
  {
    generic: "amlodipine",
    brands: ["istin", "amlostin", "norvasc"],
    drugClass: "calcium_channel_blocker",
    activeIngredients: ["amlodipine"],
    allergyGroups: ["dihydropyridine"],
  },
  {
    generic: "ramipril",
    brands: ["tritace", "altace"],
    drugClass: "ace_inhibitor",
    activeIngredients: ["ramipril"],
    allergyGroups: ["ace_inhibitor"],
  },
  {
    generic: "lisinopril",
    brands: ["zestril", "prinivil"],
    drugClass: "ace_inhibitor",
    activeIngredients: ["lisinopril"],
    allergyGroups: ["ace_inhibitor"],
  },
  {
    generic: "bisoprolol",
    brands: ["cardicor", "emcor", "zebeta"],
    drugClass: "beta_blocker",
    activeIngredients: ["bisoprolol"],
    allergyGroups: ["beta_blocker"],
  },
  {
    generic: "apixaban",
    brands: ["eliquis"],
    drugClass: "anticoagulant",
    activeIngredients: ["apixaban"],
    allergyGroups: ["doac"],
  },
  {
    generic: "rivaroxaban",
    brands: ["xarelto"],
    drugClass: "anticoagulant",
    activeIngredients: ["rivaroxaban"],
    allergyGroups: ["doac"],
  },
  {
    generic: "warfarin",
    brands: ["marevan", "coumadin"],
    drugClass: "anticoagulant",
    activeIngredients: ["warfarin"],
    allergyGroups: ["warfarin"],
  },
  {
    generic: "metformin",
    brands: ["glucophage", "sukkarto", "diagemet"],
    drugClass: "biguanide",
    activeIngredients: ["metformin"],
    allergyGroups: ["metformin"],
  },
  {
    generic: "dapagliflozin",
    brands: ["forxiga", "farxiga"],
    drugClass: "sglt2_inhibitor",
    activeIngredients: ["dapagliflozin"],
    allergyGroups: ["sglt2"],
  },
  {
    generic: "atorvastatin",
    brands: ["lipitor"],
    drugClass: "statin",
    activeIngredients: ["atorvastatin"],
    allergyGroups: ["statin"],
  },
  {
    generic: "sertraline",
    brands: ["lustral", "zoloft"],
    drugClass: "ssri",
    activeIngredients: ["sertraline"],
    allergyGroups: ["ssri"],
  },
  {
    generic: "omeprazole",
    brands: ["losec", "prilosec"],
    drugClass: "ppi",
    activeIngredients: ["omeprazole"],
    allergyGroups: ["ppi"],
  },
  {
    generic: "salbutamol",
    brands: ["ventolin", "salamol", "albuterol"],
    drugClass: "saba_inhaler",
    activeIngredients: ["salbutamol"],
    allergyGroups: ["beta_agonist"],
  },
  {
    generic: "amoxicillin",
    brands: ["amoxil"],
    drugClass: "penicillin_antibiotic",
    activeIngredients: ["amoxicillin"],
    allergyGroups: ["penicillin", "amoxicillin", "beta-lactam"],
  },
  {
    generic: "ibuprofen",
    brands: ["nurofen", "cuprofen", "brufen", "advil", "motrin"],
    drugClass: "nsaid",
    activeIngredients: ["ibuprofen"],
    allergyGroups: ["nsaid", "ibuprofen", "aspirin"],
  },
  {
    generic: "naproxen",
    brands: ["naprosyn", "feminax ultra", "aleve"],
    drugClass: "nsaid",
    activeIngredients: ["naproxen"],
    allergyGroups: ["nsaid", "naproxen", "aspirin"],
  },
  {
    generic: "paracetamol",
    brands: ["panadol", "calpol", "lemsip", "night nurse", "co-codamol", "tylenol"],
    drugClass: "analgesic",
    activeIngredients: ["paracetamol"],
    allergyGroups: ["paracetamol"],
  },
  {
    generic: "st john's wort",
    brands: ["hypericum", "kira", "kalms st john"],
    drugClass: "herbal_inducer",
    activeIngredients: ["st john's wort"],
    allergyGroups: ["hypericum"],
  },
];

interface InteractionRule {
  classA: string;
  classB: string;
  severity: "caution" | "danger";
  summary: string;
  pharmacistPrompt: string;
}

const INTERACTION_RULES: InteractionRule[] = [
  {
    classA: "nsaid",
    classB: "anticoagulant",
    severity: "danger",
    summary:
      "NSAIDs (such as ibuprofen or naproxen) combined with an anticoagulant (Apixaban, Rivaroxaban, or Warfarin) sharply increase gastrointestinal and internal bleeding risk.",
    pharmacistPrompt:
      "I take an anticoagulant — could you recommend a safer non-NSAID pain relief option?",
  },
  {
    classA: "nsaid",
    classB: "ace_inhibitor",
    severity: "danger",
    summary:
      "NSAIDs can blunt blood pressure control from ACE inhibitors (Ramipril/Lisinopril) and strain kidney function.",
    pharmacistPrompt:
      "I take an ACE inhibitor for blood pressure — is there a kidney-safe alternative to this NSAID?",
  },
  {
    classA: "nsaid",
    classB: "sglt2_inhibitor",
    severity: "caution",
    summary:
      "Combining NSAIDs with SGLT2 inhibitors (Dapagliflozin) increases dehydration and acute kidney injury risk.",
    pharmacistPrompt:
      "I take Dapagliflozin — should I avoid this anti-inflammatory painkiller?",
  },
  {
    classA: "herbal_inducer",
    classB: "anticoagulant",
    severity: "danger",
    summary:
      "St John's Wort induces CYP3A4/P-gp and can dangerously reduce blood-thinner protection against stroke or clots.",
    pharmacistPrompt:
      "I am prescribed an anticoagulant — please confirm I should avoid St John's Wort.",
  },
  {
    classA: "herbal_inducer",
    classB: "ssri",
    severity: "danger",
    summary:
      "St John's Wort with SSRIs (e.g. Sertraline) carries a serious risk of serotonin syndrome.",
    pharmacistPrompt:
      "I take an SSRI — can we check for interactions with herbal mood supplements?",
  },
];

/**
 * Parses a GS1 DataMatrix 2D pharmacy barcode (AI 01 GTIN, AI 17 Expiry YYMMDD, AI 10 Batch, AI 21 Serial).
 */
export function parseGs1DataMatrix(raw: string, referenceDate: Date = new Date("2026-12-17T12:00:00Z")): Gs1ParsedData {
  const cleaned = raw.trim();
  const gtin =
    cleaned.match(/\(01\)(\d{14})/)?.[1] ??
    cleaned.match(/^01(\d{14})/)?.[1];

  const expiryRaw =
    cleaned.match(/\(17\)(\d{6})/)?.[1] ??
    cleaned.match(/(?:^|\u001d|01\d{14})17(\d{6})/)?.[1];

  const batchLot =
    cleaned.match(/\(10\)([A-Z0-9-]+)/i)?.[1] ??
    cleaned.match(/10([A-Z0-9]{4,12})(?:\u001d|\(|$)/i)?.[1];

  const serial = cleaned.match(/\(21\)([A-Z0-9-]+)/i)?.[1];

  let expiryIso: string | undefined;
  let isExpired = false;
  let daysUntilExpiry: number | undefined;

  if (expiryRaw && expiryRaw.length === 6) {
    const yy = Number(expiryRaw.slice(0, 2));
    const mm = Number(expiryRaw.slice(2, 4));
    const dd = Number(expiryRaw.slice(4, 6));
    const fullYear = 2000 + yy;
    const resolvedDay = dd === 0 ? new Date(Date.UTC(fullYear, mm, 0)).getUTCDate() : dd;
    const expDate = new Date(Date.UTC(fullYear, mm - 1, resolvedDay));
    expiryIso = expDate.toISOString().slice(0, 10);
    daysUntilExpiry = Math.floor((expDate.getTime() - referenceDate.getTime()) / 86_400_000);
    isExpired = daysUntilExpiry < 0;
  }

  return {
    raw: cleaned,
    gtin,
    expiryIso,
    batchLot,
    serial,
    isExpired,
    daysUntilExpiry,
  };
}

function findDrugInText(text: string): { entry?: DrugKnowledgeEntry; matchedName?: string } {
  const lower = text.toLowerCase();
  for (const entry of DRUG_KNOWLEDGE_CATALOG) {
    if (lower.includes(entry.generic)) {
      return { entry, matchedName: entry.generic };
    }
    for (const brand of entry.brands) {
      if (lower.includes(brand)) {
        return { entry, matchedName: brand };
      }
    }
  }
  return {};
}

function extractStrengthMg(text: string): number | undefined {
  const match = text.match(/(\d+(?:\.\d+)?)\s*(mg|mcg|ug)\b/i);
  if (!match) return undefined;
  const val = Number(match[1]);
  return Number.isFinite(val) ? val : undefined;
}

function detectReleaseForm(text: string): string | undefined {
  if (/\b(mr|m\/r|sr|xl|cr|er|modified[\s-]release|slow[\s-]release|prolonged[\s-]release|extended[\s-]release)\b/i.test(text)) {
    return "modified-release";
  }
  if (/\b(inhalers?|evohaler|accuhaler|puffer)\b/i.test(text)) return "inhaler";
  if (/\b(capsules?|caps)\b/i.test(text)) return "capsule";
  if (/\b(liquid|solution|suspension|syrup)\b/i.test(text)) return "liquid";
  if (/\b(tablets?|tabs|caplets?|immediate[\s-]release|standard[\s-]release)\b/i.test(text)) return "tablet";
  return undefined;
}

/**
 * Checks a scanned/photographed medication pack or OTC medicine against the patient's confirmed medications & allergies.
 */
export function verifyPharmacyScan(
  input: PharmacyScanInput,
  activeMeds: MedicationInstruction[],
  patientAllergies: string[] = [],
  referenceDate: Date = new Date("2026-12-17T12:00:00Z")
): PharmacyScanResult {
  const checkedAt = referenceDate.toISOString();
  const gs1 = input.barcodeRaw?.trim()
    ? parseGs1DataMatrix(input.barcodeRaw, referenceDate)
    : undefined;

  const combinedText = `${input.ocrLabelText} ${input.barcodeRaw ?? ""}`.trim();
  const { entry: detectedDrug, matchedName } = findDrugInText(combinedText);
  const detectedStrengthMg = extractStrengthMg(combinedText);
  const detectedForm = detectReleaseForm(combinedText);
  const warnings: string[] = [];

  if (gs1?.isExpired) {
    return {
      verdict: "EXPIRED",
      severity: "danger",
      detectedGenericName: detectedDrug?.generic,
      detectedBrandName: matchedName,
      detectedStrengthMg,
      detectedForm,
      gs1,
      headline: `Expired Medicine Pack (Expired ${gs1.expiryIso})`,
      explanation:
        "The GS1 DataMatrix 2D code shows this pack is past its expiry date. Do not take expired medication.",
      pharmacistQuestion:
        "The 2D barcode shows this pack expired on " +
        gs1.expiryIso +
        " — could you replace it with an in-date pack?",
      warnings: ["Pack is expired per GS1 AI (17)."],
      checkedAt,
    };
  }

  if (!detectedDrug) {
    return {
      verdict: "UNRECOGNIZED",
      severity: "caution",
      detectedStrengthMg,
      detectedForm,
      gs1,
      headline: "Could Not Match Medicine Name Automatically",
      explanation:
        "Please photograph the front of the box clearly or type the generic drug name and strength (e.g. 'Apixaban 5 mg tablets') so myHealth can check it.",
      pharmacistQuestion:
        "Could you double-check this medicine's active ingredient and strength against my current prescription?",
      warnings: ["No recognized medicine found in label text."],
      checkedAt,
    };
  }

  // 1. Cross-Class Allergy Check
  const normalizedAllergies = patientAllergies.map((a) => a.toLowerCase());
  const allergyHit = detectedDrug.allergyGroups.find((grp) =>
    normalizedAllergies.some((a) => a.includes(grp) || grp.includes(a))
  );
  if (allergyHit) {
    return {
      verdict: "ALLERGY_ALERT",
      severity: "danger",
      detectedGenericName: detectedDrug.generic,
      detectedBrandName: matchedName,
      detectedStrengthMg,
      detectedForm,
      gs1,
      headline: `Allergy Alert — ${detectedDrug.generic.toUpperCase()}`,
      explanation: `Your health record lists an allergy matching "${allergyHit}", which cross-reacts with ${detectedDrug.generic}. Do not take this medicine.`,
      pharmacistQuestion: `My record lists a ${allergyHit} allergy — could you confirm this is unsafe and contact my prescriber for an alternative?`,
      warnings: [`Recorded allergy conflict: ${allergyHit}`],
      checkedAt,
    };
  }

  // 2. Match against patient's active prescriptions
  const activeMatch = activeMeds.find(
    (m) =>
      m.active &&
      (m.genericName.toLowerCase() === detectedDrug.generic ||
        m.brandNames.some((b) => b.toLowerCase() === matchedName?.toLowerCase()))
  );

  // 3. Check Dangerous Drug-Drug Interactions against ALL active meds
  for (const med of activeMeds.filter((m) => m.active)) {
    const medInfo = findDrugInText(med.genericName).entry;
    if (!medInfo) continue;
    if (medInfo.generic === detectedDrug.generic) continue;

    const rule = INTERACTION_RULES.find(
      (r) =>
        (r.classA === detectedDrug.drugClass && r.classB === medInfo.drugClass) ||
        (r.classB === detectedDrug.drugClass && r.classA === medInfo.drugClass)
    );

    if (rule) {
      return {
        verdict: "INTERACTION_WARNING",
        severity: rule.severity,
        detectedGenericName: detectedDrug.generic,
        detectedBrandName: matchedName,
        detectedStrengthMg,
        detectedForm,
        gs1,
        headline: `Interaction Warning: ${detectedDrug.generic} + ${med.genericName}`,
        explanation: rule.summary,
        pharmacistQuestion: rule.pharmacistPrompt,
        warnings: [`Interacts with your active prescription: ${med.genericName} ${med.strengthMg}${med.strengthUnit}.`],
        checkedAt,
      };
    }
  }

  // 4. Duplicate Active Ingredient check on OTC mode
  if (input.scanMode === "otc_purchase" && activeMatch) {
    return {
      verdict: "DUPLICATE_INGREDIENT",
      severity: "danger",
      detectedGenericName: detectedDrug.generic,
      detectedBrandName: matchedName,
      detectedStrengthMg,
      detectedForm,
      matchedMedicationId: activeMatch.id,
      gs1,
      headline: `Duplicate Active Ingredient (${detectedDrug.generic})`,
      explanation: `This OTC product contains ${detectedDrug.generic}, which is already in your active care plan. Taking both risks accidental overdose.`,
      pharmacistQuestion: `Does this product contain ${detectedDrug.generic}? I already take it in my regular prescription.`,
      warnings: ["Duplicate active ingredient detected."],
      checkedAt,
    };
  }

  if (activeMatch) {
    // 5. Strength Mismatch Check
    if (
      detectedStrengthMg !== undefined &&
      activeMatch.strengthMg > 0 &&
      Math.abs(detectedStrengthMg - activeMatch.strengthMg) > 0.01
    ) {
      return {
        verdict: "STRENGTH_MISMATCH",
        severity: "danger",
        detectedGenericName: detectedDrug.generic,
        detectedBrandName: matchedName,
        detectedStrengthMg,
        detectedForm,
        matchedMedicationId: activeMatch.id,
        gs1,
        headline: `Strength Mismatch: Pack is ${detectedStrengthMg}${activeMatch.strengthUnit} (Expected ${activeMatch.strengthMg}${activeMatch.strengthUnit})`,
        explanation: `Your clinician confirmed ${activeMatch.genericName} ${activeMatch.strengthMg}${activeMatch.strengthUnit}, but this box reads ${detectedStrengthMg}${activeMatch.strengthUnit}. Do not take until verified.`,
        pharmacistQuestion: `My care plan says ${activeMatch.genericName} ${activeMatch.strengthMg}${activeMatch.strengthUnit}, but this box is ${detectedStrengthMg}${activeMatch.strengthUnit} — could you check my prescription?`,
        warnings: [
          `Expected ${activeMatch.strengthMg}${activeMatch.strengthUnit}, scanned ${detectedStrengthMg}${activeMatch.strengthUnit}.`,
        ],
        checkedAt,
      };
    }

    // 6. Modified-Release / Form Mismatch Check
    if (
      detectedForm &&
      ((activeMatch.form === "modified-release" && detectedForm !== "modified-release") ||
        (activeMatch.form !== "modified-release" && detectedForm === "modified-release"))
    ) {
      return {
        verdict: "FORM_MISMATCH",
        severity: "caution",
        detectedGenericName: detectedDrug.generic,
        detectedBrandName: matchedName,
        detectedStrengthMg,
        detectedForm,
        matchedMedicationId: activeMatch.id,
        gs1,
        headline: `Release-Profile Mismatch (${detectedForm} vs ${activeMatch.form})`,
        explanation: `Your prescription specifies ${activeMatch.form} ${activeMatch.genericName}, whereas this box appears to be ${detectedForm}. Modified-release and standard tablets release at different speeds.`,
        pharmacistQuestion: `Should this ${activeMatch.genericName} be ${activeMatch.form}? This box looks like ${detectedForm}.`,
        warnings: [`Form mismatch: expected ${activeMatch.form}, scanned ${detectedForm}.`],
        checkedAt,
      };
    }

    // 7. Verified Safe Match
    if (gs1?.daysUntilExpiry !== undefined && gs1.daysUntilExpiry <= 60) {
      warnings.push(`Pack expires in ${gs1.daysUntilExpiry} days (${gs1.expiryIso}).`);
    }

    return {
      verdict: "MATCH",
      severity: "safe",
      detectedGenericName: detectedDrug.generic,
      detectedBrandName: matchedName,
      detectedStrengthMg: detectedStrengthMg ?? activeMatch.strengthMg,
      detectedForm: detectedForm ?? activeMatch.form,
      matchedMedicationId: activeMatch.id,
      gs1,
      headline: `Verified Match — ${activeMatch.genericName} ${activeMatch.strengthMg}${activeMatch.strengthUnit}`,
      explanation: `Matches your clinician-confirmed prescription (${activeMatch.dosageInstructions}).${
        matchedName && matchedName.toLowerCase() !== activeMatch.genericName.toLowerCase()
          ? ` "${matchedName}" is an equivalent brand of ${activeMatch.genericName}.`
          : ""
      }`,
      pharmacistQuestion: "No discrepancies found — ask your pharmacist if you have any questions about food timing.",
      warnings,
      checkedAt,
    };
  }

  // OTC with no detected interaction or allergy
  return {
    verdict: "MATCH",
    severity: "safe",
    detectedGenericName: detectedDrug.generic,
    detectedBrandName: matchedName,
    detectedStrengthMg,
    detectedForm,
    gs1,
    headline: `No Known Major Interaction Found (${detectedDrug.generic})`,
    explanation: `No allergy conflicts or major interactions were detected between ${detectedDrug.generic} and your active care plan. Always follow pack dosing limits.`,
    pharmacistQuestion: `I'd like to confirm ${detectedDrug.generic} is appropriate alongside my current prescriptions.`,
    warnings,
    checkedAt,
  };
}

/**
 * Deterministic Anti-Double-Dosing Guard & Refill Alert Evaluator.
 */
export function evaluateDoseSafety(
  med: MedicationInstruction,
  logs: AdherenceLog[],
  now: Date = new Date()
): DoseSafetyEvaluation {
  const takenLogs = logs
    .filter((l) => l.medId === med.id && l.status === "TAKEN")
    .sort((a, b) => new Date(b.loggedAt).getTime() - new Date(a.loggedAt).getTime());

  const latest = takenLogs[0];
  const remainingAfter = Math.max(0, med.remainingQuantity - 1);
  const needsRepeatPrescription = remainingAfter <= med.refillAlertThreshold;

  if (latest) {
    const minutesSince = Math.floor((now.getTime() - new Date(latest.loggedAt).getTime()) / 60_000);
    if (minutesSince < med.cooldownMinutes) {
      const nextSafeAt = new Date(new Date(latest.loggedAt).getTime() + med.cooldownMinutes * 60_000);
      return {
        allowed: false,
        isDoubleDoseRisk: true,
        minutesSinceLastDose: minutesSince,
        nextSafeAtIso: nextSafeAt.toISOString(),
        remainingQuantity: med.remainingQuantity,
        needsRepeatPrescription: med.remainingQuantity <= med.refillAlertThreshold,
        message: `Double-dose protection active: you logged ${med.genericName} ${minutesSince} min ago. Next safe window is after ${nextSafeAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}.`,
      };
    }
  }

  return {
    allowed: true,
    isDoubleDoseRisk: false,
    remainingQuantity: remainingAfter,
    needsRepeatPrescription,
    message: needsRepeatPrescription
      ? `Dose logged. Only ${remainingAfter} left — consider requesting a repeat prescription soon.`
      : `Dose logged safely (${remainingAfter} remaining in pack).`,
  };
}

/**
 * Batch medication-list interaction & allergy checker for MedGemma 2 Agentic Tool Calling.
 */
export function auditMedicationListSafety(
  meds: MedicationInstruction[],
  patientAllergies: string[] = []
): {
  safe: boolean;
  alerts: Array<{ severity: "caution" | "danger"; title: string; detail: string }>;
} {
  const alerts: Array<{ severity: "caution" | "danger"; title: string; detail: string }> = [];
  const active = meds.filter((m) => m.active);
  const normAllergies = patientAllergies.map((a) => a.toLowerCase());

  for (const med of active) {
    const info = findDrugInText(med.genericName).entry;
    if (!info) continue;
    const hit = info.allergyGroups.find((g) =>
      normAllergies.some((a) => a.includes(g) || g.includes(a))
    );
    if (hit) {
      alerts.push({
        severity: "danger",
        title: `Allergy Conflict: ${med.genericName}`,
        detail: `Patient has recorded "${hit}" allergy which conflicts with ${med.genericName}.`,
      });
    }
    if (info.drugClass === "anticoagulant") {
      alerts.push({
        severity: "caution",
        title: `High-Risk Anticoagulant: ${med.genericName}`,
        detail: "Verify renal function (eGFR), bleeding signs, and advise avoiding OTC NSAIDs.",
      });
    }
  }

  for (let i = 0; i < active.length; i++) {
    for (let j = i + 1; j < active.length; j++) {
      const a = findDrugInText(active[i].genericName).entry;
      const b = findDrugInText(active[j].genericName).entry;
      if (!a || !b) continue;
      const rule = INTERACTION_RULES.find(
        (r) =>
          (r.classA === a.drugClass && r.classB === b.drugClass) ||
          (r.classB === a.drugClass && r.classA === b.drugClass)
      );
      if (rule) {
        alerts.push({
          severity: rule.severity,
          title: `Drug Interaction: ${active[i].genericName} + ${active[j].genericName}`,
          detail: rule.summary,
        });
      }
    }
  }

  return {
    safe: !alerts.some((a) => a.severity === "danger"),
    alerts,
  };
}
