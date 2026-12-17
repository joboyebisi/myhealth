/**
 * myHealth Confirmed-Only FHIR R4 Document Bundle Adapter
 * Created: 2026-12-17
 */

import type {
  ClinicalScoreResult,
  FhirBundle,
  FhirResource,
  MedicationInstruction,
  MultimodalFinding,
  SoapDraft,
  VitalsSnapshot,
} from "./types.js";

export function buildConfirmedFhirBundle(params: {
  encounterId: string;
  patientId: string;
  clinicianName: string;
  clinicName: string;
  title: string;
  soap: SoapDraft;
  medications: MedicationInstruction[];
  vitals?: VitalsSnapshot;
  clinicalScores?: ClinicalScoreResult[];
  multimodalFindings?: MultimodalFinding[];
  confirmedAt: string;
}): FhirBundle {
  const entries: FhirBundle["entry"] = [];

  const composition: FhirResource = {
    resourceType: "Composition",
    id: `comp-${params.encounterId}`,
    status: "final",
    type: {
      coding: [
        {
          system: "http://loinc.org",
          code: "11488-4",
          display: "Consult note",
        },
      ],
    },
    subject: { reference: `Patient/${params.patientId}` },
    date: params.confirmedAt,
    author: [{ display: `${params.clinicianName} (${params.clinicName})` }],
    title: params.title,
    section: [
      { title: "Subjective", text: { status: "generated", div: params.soap.subjective } },
      { title: "Objective", text: { status: "generated", div: params.soap.objective } },
      { title: "Assessment", text: { status: "generated", div: params.soap.assessment } },
      { title: "Plan", text: { status: "generated", div: params.soap.plan } },
    ],
  };

  entries.push({ fullUrl: `urn:uuid:comp-${params.encounterId}`, resource: composition });

  for (const med of params.medications) {
    const medReq: FhirResource = {
      resourceType: "MedicationRequest",
      id: `medreq-${med.id}`,
      status: med.active ? "active" : "stopped",
      intent: "order",
      medicationCodeableConcept: {
        text: `${med.genericName} ${med.strengthMg}${med.strengthUnit} ${med.form}`,
      },
      subject: { reference: `Patient/${params.patientId}` },
      authoredOn: params.confirmedAt,
      dosageInstruction: [
        {
          text: med.dosageInstructions,
          timing: { repeat: { timeOfDay: med.scheduleTimes } },
        },
      ],
      note: med.warnings.map((w) => ({ text: w })),
    };
    entries.push({ fullUrl: `urn:uuid:medreq-${med.id}`, resource: medReq });
  }

  if (params.vitals?.metrics.avgSystolicMmHg && params.vitals?.metrics.avgDiastolicMmHg) {
    const bpObs: FhirResource = {
      resourceType: "Observation",
      id: `obs-bp-${params.encounterId}`,
      status: "final",
      category: [{ coding: [{ system: "http://terminology.hl7.org/CodeSystem/observation-category", code: "vital-signs" }] }],
      code: { coding: [{ system: "http://loinc.org", code: "85354-9", display: "Blood pressure panel" }] },
      subject: { reference: `Patient/${params.patientId}` },
      effectiveDateTime: params.vitals.recordedAt,
      component: [
        {
          code: { coding: [{ system: "http://loinc.org", code: "8480-6", display: "Systolic blood pressure" }] },
          valueQuantity: { value: params.vitals.metrics.avgSystolicMmHg, unit: "mmHg" },
        },
        {
          code: { coding: [{ system: "http://loinc.org", code: "8462-4", display: "Diastolic blood pressure" }] },
          valueQuantity: { value: params.vitals.metrics.avgDiastolicMmHg, unit: "mmHg" },
        },
      ],
    };
    entries.push({ fullUrl: `urn:uuid:obs-bp-${params.encounterId}`, resource: bpObs });
  }

  for (const score of params.clinicalScores ?? []) {
    const scoreObs: FhirResource = {
      resourceType: "Observation",
      id: `obs-score-${score.calculator.toLowerCase()}`,
      status: "final",
      code: { text: score.calculator },
      subject: { reference: `Patient/${params.patientId}` },
      effectiveDateTime: params.confirmedAt,
      valueQuantity: { value: score.numericValue, unit: score.unit ?? "score" },
      interpretation: [{ text: `${score.riskTier.toUpperCase()}: ${score.interpretation}` }],
    };
    entries.push({ fullUrl: `urn:uuid:obs-score-${score.calculator.toLowerCase()}`, resource: scoreObs });
  }

  for (const finding of params.multimodalFindings ?? []) {
    const report: FhirResource = {
      resourceType: "DiagnosticReport",
      id: `diag-${finding.id}`,
      status: "final",
      code: { text: `MedGemma 2 Multimodal Review (${finding.modality})` },
      subject: { reference: `Patient/${params.patientId}` },
      effectiveDateTime: finding.analyzedAt,
      conclusion: finding.summary,
    };
    entries.push({ fullUrl: `urn:uuid:diag-${finding.id}`, resource: report });
  }

  return {
    resourceType: "Bundle",
    id: `bundle-${params.encounterId}`,
    type: "document",
    timestamp: params.confirmedAt,
    meta: {
      profile: ["http://hl7.org/fhir/StructureDefinition/Bundle"],
      tag: [
        {
          system: "https://myhealth.care/fhir/verification",
          code: "clinician-signed",
          display: "Clinician Verified via myHealth + MedGemma 2",
        },
      ],
    },
    entry: entries,
  };
}
