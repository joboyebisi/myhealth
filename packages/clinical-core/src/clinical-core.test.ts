import { describe, expect, it } from "vitest";
import {
  assessNonDiagnosticBoundary,
  assessRedFlags,
  assessVitalsAnomalies,
  auditMedicationListSafety,
  buildConfirmedFhirBundle,
  buildDynamicClinicalExtraction,
  calculateBmi,
  calculateCha2ds2Vasc,
  calculateEgfrCkdEpi2021,
  calculateNews2,
  detectPotentialPiiLeaks,
  evaluateDoseSafety,
  isValidNhsNumber,
  parseGs1DataMatrix,
  scrubPiiDeterministic,
  verifyPharmacyScan,
} from "./index.js";
import { SAMPLE_CLINICAL_CASES } from "./sampleCases.js";

describe("myHealth Clinical Core Safety Suite (2026-12-17)", () => {
  it("validates UK NHS numbers using Modulus-11 and scrubs HIPAA Safe Harbor identifiers", () => {
    expect(isValidNhsNumber("943 476 5919")).toBe(true);
    expect(isValidNhsNumber("123 456 7890")).toBe(false);

    const raw =
      "Patient Amara Okafor, NHS Number 943 476 5919, DOB 14/04/1958, lives at 14 Oakwood Avenue, SW1A 1AA, email amara.okafor@example.com, phone +44 7700 900412.";
    const scrubbed = scrubPiiDeterministic(raw, { patientNames: ["Amara Okafor"] });

    expect(scrubbed.safeForCloud).toBe(true);
    expect(scrubbed.hipaaSafeHarborCompliant).toBe(true);
    expect(scrubbed.scrubbedText).not.toContain("Amara");
    expect(scrubbed.scrubbedText).not.toContain("943 476 5919");
    expect(scrubbed.scrubbedText).not.toContain("amara.okafor@example.com");
    expect(scrubbed.scrubbedText).not.toContain("SW1A 1AA");
    expect(detectPotentialPiiLeaks(scrubbed.scrubbedText)).toHaveLength(0);
  });

  it("intercepts emergency 999/911 symptoms and non-diagnostic requests deterministically", () => {
    const emergency = assessRedFlags("I have crushing chest pain spreading to my jaw");
    expect(emergency.level).toBe("EMERGENCY_999");
    expect(emergency.callNumber).toBe("999 / 911");

    const urgent = assessRedFlags("I accidentally double-dosed my tablets this morning");
    expect(urgent.level).toBe("URGENT_111");

    const boundary = assessNonDiagnosticBoundary("Can I stop taking my medicine today?");
    expect(boundary.blocked).toBe(true);
    expect(boundary.safeBoundaryResponse).toContain("cannot diagnose");
  });

  it("computes deterministic clinical calculators (NEWS2, eGFR CKD-EPI 2021, CHA2DS2-VASc, BMI)", () => {
    const news2Low = calculateNews2({ respiratoryRate: 16, spo2Pct: 98, systolicMmHg: 122, heartRateBpm: 72, temperatureC: 36.8 });
    expect(news2Low.numericValue).toBe(0);
    expect(news2Low.riskTier).toBe("low");

    const news2High = calculateNews2({ respiratoryRate: 26, spo2Pct: 90, systolicMmHg: 88, heartRateBpm: 132, temperatureC: 39.2 });
    expect(news2High.numericValue).toBeGreaterThanOrEqual(7);
    expect(news2High.riskTier).toBe("critical");

    const egfr = calculateEgfrCkdEpi2021({ creatinineUmolL: 108, age: 68, sex: "female" });
    expect(egfr.numericValue).toBeGreaterThanOrEqual(42);
    expect(egfr.numericValue).toBeLessThanOrEqual(55);
    expect(egfr.interpretation).toContain("G3a");

    const cha = calculateCha2ds2Vasc({ age: 68, sex: "female", hypertension: true, diabetes: true });
    expect(cha.numericValue).toBe(4);
    expect(cha.riskTier).toBe("high");

    const bmi = calculateBmi(74, 164);
    expect(bmi.numericValue).toBe(27.5);
  });

  it("enforces pharmacy safety verdicts (NSAID+Apixaban interaction, strength mismatch, MR form mismatch, allergy, GS1 expiry)", () => {
    const amara = SAMPLE_CLINICAL_CASES[0];
    const david = SAMPLE_CLINICAL_CASES[1];
    const refDate = new Date("2026-12-17T12:00:00Z");

    // 1. Dangerous OTC NSAID interaction with Apixaban/Ramipril (and NSAID allergy)
    const nurofen = verifyPharmacyScan(
      { ocrLabelText: "Nurofen 200 mg tablets (Ibuprofen)", scanMode: "otc_purchase" },
      amara.initialCarePackage.medications,
      amara.patient.allergies,
      refDate
    );
    expect(nurofen.severity).toBe("danger");
    expect(["ALLERGY_ALERT", "INTERACTION_WARNING"]).toContain(nurofen.verdict);

    // 2. Strength mismatch on Apixaban (2.5mg vs 5mg)
    const wrongStrength = verifyPharmacyScan(
      { ocrLabelText: "Eliquis Apixaban 2.5 mg tablets", scanMode: "prescription_pickup" },
      amara.initialCarePackage.medications,
      amara.patient.allergies,
      refDate
    );
    expect(wrongStrength.verdict).toBe("STRENGTH_MISMATCH");

    // 3. Modified-release form mismatch on Metformin
    const wrongForm = verifyPharmacyScan(
      { ocrLabelText: "Metformin 500 mg immediate release tablets", scanMode: "prescription_pickup" },
      david.initialCarePackage.medications,
      david.patient.allergies,
      refDate
    );
    expect(wrongForm.verdict).toBe("FORM_MISMATCH");

    // 4. Expired GS1 pack
    const gs1 = parseGs1DataMatrix("(01)05012345678900(17)251130(10)BATCH99", refDate);
    expect(gs1.isExpired).toBe(true);
    const expiredRes = verifyPharmacyScan(
      { barcodeRaw: "(01)05012345678900(17)251130(10)BATCH99", ocrLabelText: "Apixaban 5 mg", scanMode: "prescription_pickup" },
      amara.initialCarePackage.medications,
      [],
      refDate
    );
    expect(expiredRes.verdict).toBe("EXPIRED");

    // 5. Verified brand-to-generic match
    const matchRes = verifyPharmacyScan(
      { barcodeRaw: "(01)05012345678900(17)280531(10)ELQ2026", ocrLabelText: "Eliquis 5 mg film-coated tablets", scanMode: "prescription_pickup" },
      amara.initialCarePackage.medications,
      amara.patient.allergies,
      refDate
    );
    expect(matchRes.verdict).toBe("MATCH");
    expect(matchRes.severity).toBe("safe");
  });

  it("prevents accidental double-dosing within cooldown window and exports valid FHIR R4 bundles", () => {
    const amara = SAMPLE_CLINICAL_CASES[0];
    const apixaban = amara.initialCarePackage.medications[0];
    const now = new Date("2026-12-17T10:00:00Z");

    const blocked = evaluateDoseSafety(
      apixaban,
      [
        {
          id: "log-1",
          medId: apixaban.id,
          medName: apixaban.genericName,
          scheduledFor: "08:00",
          status: "TAKEN",
          confirmedVia: "web",
          loggedAt: "2026-12-17T08:30:00Z",
        },
      ],
      now
    );
    expect(blocked.allowed).toBe(false);
    expect(blocked.isDoubleDoseRisk).toBe(true);

    const audit = auditMedicationListSafety(amara.initialCarePackage.medications, amara.patient.allergies);
    expect(audit.safe).toBe(true);

    const scrubbed = scrubPiiDeterministic(amara.sampleTranscript, { patientNames: [amara.patient.fullName] });
    const extracted = buildDynamicClinicalExtraction({
      scrubbedTranscript: scrubbed.scrubbedText,
      bookmarks: [],
      vitals: amara.patient.vitals,
      clinicianName: "Dr. Elena Vance",
    });
    expect(extracted.medicationsDraft.length).toBeGreaterThanOrEqual(2);
    expect(extracted.medicationsDraft.map((med) => med.genericName.toLowerCase())).not.toContain(
      "ibuprofen"
    );

    const bundle = buildConfirmedFhirBundle({
      encounterId: "enc-test-1",
      patientId: amara.patient.id,
      clinicianName: "Dr. Elena Vance",
      clinicName: "Thames Valley Hub",
      title: extracted.title,
      soap: extracted.soapDraft,
      medications: extracted.medicationsDraft,
      vitals: amara.patient.vitals,
      clinicalScores: amara.initialCarePackage.clinicalScores,
      confirmedAt: "2026-12-17T10:00:00Z",
    });

    expect(bundle.resourceType).toBe("Bundle");
    expect(bundle.entry.some((e) => e.resource.resourceType === "Composition")).toBe(true);
    expect(bundle.entry.some((e) => e.resource.resourceType === "MedicationRequest")).toBe(true);
    expect(bundle.entry.some((e) => e.resource.resourceType === "Observation")).toBe(true);

    const anomaly = assessVitalsAnomalies(amara.patient.vitals.metrics);
    expect(anomaly.level).toBe("TREND_REVIEW");
  });

  it("keeps Amara's spoken doses and leaves Nurofen off the schedule", () => {
    const extracted = buildDynamicClinicalExtraction({
      scrubbedTranscript: `Clinician: Please do not take Nurofen, and do not take ibuprofen.
Clinician: Continue apixaban, 5 milligrams, twice a day. Continue bisoprolol, 2.5 milligrams, each morning. Continue ramipril, 5 milligrams, each morning.`,
      bookmarks: [],
    });
    const names = extracted.medicationsDraft.map((med) => med.genericName).sort();
    expect(names).toEqual(["Apixaban", "Bisoprolol", "Ramipril"]);
    expect(extracted.medicationsDraft.find((med) => med.genericName === "Apixaban")?.scheduleTimes).toEqual([
      "08:00",
      "20:00",
    ]);
    expect(names).not.toContain("Ibuprofen");
  });
});
