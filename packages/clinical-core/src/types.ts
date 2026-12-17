/**
 * myHealth Clinical Core Types
 * Created: 2026-12-17
 */

export type UserRole = "clinician" | "patient" | "carer";

export type EncounterStatus = "DRAFT" | "IN_REVIEW" | "SIGNED" | "PUBLISHED";

export type CaptureSource = "desktop_mic" | "patient_device" | "wearable" | "upload";

export type InferenceSource = "FIREWORKS_MEDGEMMA" | "FIREWORKS_FALLBACK" | "LOCAL_CLINICAL_ENGINE";

export type SupportedLanguageCode = "en" | "yo" | "ur" | "es" | "pl" | "pa" | "ar";

export interface SupportedLanguage {
  code: SupportedLanguageCode;
  label: string;
  nativeLabel: string;
  speechLocale: string;
  dir?: "ltr" | "rtl";
}

export const SUPPORTED_LANGUAGES: SupportedLanguage[] = [
  { code: "en", label: "English (UK)", nativeLabel: "English", speechLocale: "en-GB", dir: "ltr" },
  { code: "yo", label: "Yoruba", nativeLabel: "Yorùbá", speechLocale: "yo-NG", dir: "ltr" },
  { code: "ur", label: "Urdu", nativeLabel: "اردو", speechLocale: "ur-PK", dir: "rtl" },
  { code: "es", label: "Spanish", nativeLabel: "Español", speechLocale: "es-ES", dir: "ltr" },
  { code: "pl", label: "Polish", nativeLabel: "Polski", speechLocale: "pl-PL", dir: "ltr" },
  { code: "pa", label: "Punjabi", nativeLabel: "ਪੰਜਾਬੀ", speechLocale: "pa-IN", dir: "ltr" },
  { code: "ar", label: "Arabic", nativeLabel: "العربية", speechLocale: "ar-SA", dir: "rtl" },
];

export interface ClinicalBookmark {
  id: string;
  offsetSeconds: number;
  label: string;
  source: CaptureSource;
  createdAt: string;
}

export interface EvidenceLink {
  id: string;
  section: "subjective" | "objective" | "assessment" | "plan" | "medication";
  claim: string;
  evidenceQuote: string;
  requiresVerification: boolean;
  verifiedByClinician: boolean;
}

export interface SoapDraft {
  subjective: string;
  objective: string;
  assessment: string;
  plan: string;
  evidenceLinks: EvidenceLink[];
}

export interface MedicationInstruction {
  id: string;
  genericName: string;
  brandNames: string[];
  strengthMg: number;
  strengthUnit: "mg" | "mcg" | "ml" | "units";
  form: "tablet" | "capsule" | "modified-release" | "inhaler" | "liquid" | "injection";
  dosageInstructions: string;
  scheduleTimes: string[]; // HH:mm 24h
  cooldownMinutes: number;
  packQuantity: number;
  remainingQuantity: number;
  refillAlertThreshold: number;
  isHighRisk: boolean;
  active: boolean;
  warnings: string[];
  indication?: string;
}

export interface VitalsMetricSummary {
  avgHeartRateBpm?: number;
  restingHeartRateBpm?: number;
  avgSystolicMmHg?: number;
  avgDiastolicMmHg?: number;
  minSpo2Pct?: number;
  respiratoryRate?: number;
  temperatureC?: number;
  avgBloodGlucoseMmolL?: number;
  creatinineUmolL?: number;
  weightKg?: number;
  heightCm?: number;
  avgDailySteps?: number;
  avgSleepHours?: number;
}

export interface VitalsSnapshot {
  id: string;
  patientId: string;
  recordedAt: string;
  sourceDevices: string[];
  metrics: VitalsMetricSummary;
  sharedWithClinician: boolean;
}

export interface ClinicalScoreResult {
  calculator: "NEWS2" | "eGFR_CKD_EPI_2021" | "CHA2DS2_VASc" | "BMI";
  scoreLabel: string;
  numericValue: number;
  unit?: string;
  riskTier: "low" | "moderate" | "high" | "critical";
  interpretation: string;
  clinicalNotes: string[];
  inputsUsed: Record<string, string | number | boolean>;
}

export interface AgentToolTrace {
  id: string;
  toolName: string;
  argumentsSummary: string;
  resultSummary: string;
  executedDeterministically: boolean;
  durationMs: number;
}

export interface MultimodalFinding {
  id: string;
  modality: "dermatology" | "radiology" | "lab_report" | "clinic_letter" | "medication_pack";
  fileName: string;
  summary: string;
  structuredObservations: string[];
  extractedText?: string;
  suggestedFollowUpQuestions: string[];
  requiresClinicianSignOff: boolean;
  analyzedAt: string;
  inferenceSource: InferenceSource;
  modelLabel: string;
}

export interface ClinicalTermExplanation {
  clinicalTerm: string;
  plainMeaning: string;
  source?: string;
}

export interface SourceCitation {
  label: string;
  type: "visit_summary" | "medication_list" | "clinic_letter" | "vitals" | "guideline" | "calculator";
  excerpt?: string;
}

export interface InferenceMeta {
  inferenceSource: InferenceSource;
  modelLabel: string;
  latencyMs: number;
  zdrEnforced: boolean;
  toolCallsExecuted?: AgentToolTrace[];
}

export interface PatientRecord {
  id: string;
  fullName: string;
  age: number;
  sex: "female" | "male";
  dob: string;
  nhsNumber: string;
  email: string;
  preferredLanguage: SupportedLanguageCode;
  allergies: string[];
  conditions: string[];
  emergencyContact: {
    name: string;
    relation: string;
    phone: string;
  };
  bloodType?: string;
  appointmentTime?: string;
  appointmentReason?: string;
  preVisitQuestions: string[];
  unreadSignalsCount: number;
  vitals: VitalsSnapshot;
  activeCarePackageId?: string;
}

export interface CarePackage {
  id: string;
  encounterId: string;
  patientId: string;
  clinicianName: string;
  clinicName: string;
  visitDate: string;
  title: string;
  summaryPlain: string;
  keyTakeaways: string[];
  followUpLetter: string;
  medications: MedicationInstruction[];
  vitalsPrompts: string[];
  redFlags: string[];
  preVisitQuestions: string[];
  clinicalScores: ClinicalScoreResult[];
  citations: SourceCitation[];
  publishedAt: string;
  status: "PUBLISHED" | "REVOKED";
}

export interface AdherenceLog {
  id: string;
  medId: string;
  medName: string;
  scheduledFor: string;
  status: "TAKEN" | "SNOOZED" | "SKIPPED";
  confirmedVia: "phone_tap" | "pack_scan" | "web" | "watch_haptic";
  skipReason?: string;
  loggedAt: string;
}

export interface SideEffectLog {
  id: string;
  patientId: string;
  symptomText: string;
  severity: "mild" | "moderate" | "severe";
  linkedMedIds: string[];
  sharedWithClinician: boolean;
  loggedAt: string;
}

export interface Gs1ParsedData {
  raw: string;
  gtin?: string;
  expiryIso?: string;
  batchLot?: string;
  serial?: string;
  isExpired: boolean;
  daysUntilExpiry?: number;
}

export interface PharmacyScanInput {
  barcodeRaw?: string;
  ocrLabelText: string;
  scanMode: "prescription_pickup" | "otc_purchase" | "dose_confirm";
}

export type PharmacyVerdict =
  | "MATCH"
  | "STRENGTH_MISMATCH"
  | "FORM_MISMATCH"
  | "INTERACTION_WARNING"
  | "DUPLICATE_INGREDIENT"
  | "ALLERGY_ALERT"
  | "EXPIRED"
  | "UNRECOGNIZED";

export interface PharmacyScanResult {
  verdict: PharmacyVerdict;
  severity: "safe" | "caution" | "danger";
  detectedGenericName?: string;
  detectedBrandName?: string;
  detectedStrengthMg?: number;
  detectedForm?: string;
  matchedMedicationId?: string;
  gs1?: Gs1ParsedData;
  headline: string;
  explanation: string;
  pharmacistQuestion: string;
  warnings: string[];
  checkedAt: string;
}

export interface DoseSafetyEvaluation {
  allowed: boolean;
  isDoubleDoseRisk: boolean;
  minutesSinceLastDose?: number;
  nextSafeAtIso?: string;
  remainingQuantity: number;
  needsRepeatPrescription: boolean;
  message: string;
}

export interface RedFlagAssessment {
  level: "NONE" | "URGENT_111" | "EMERGENCY_999";
  matchedTriggers: string[];
  headline: string;
  actionGuidance: string;
  callNumber?: "999 / 911" | "111";
}

export interface VitalsAnomalyReport {
  level: "NORMAL" | "TREND_REVIEW" | "URGENT_111" | "EMERGENCY_999";
  alerts: string[];
  summary: string;
  callNumber?: "999 / 911" | "111";
}

export interface NonDiagnosticCheckResult {
  blocked: boolean;
  reason?: string;
  safeBoundaryResponse?: string;
}

export interface FhirResource {
  resourceType: string;
  id: string;
  [key: string]: unknown;
}

export interface FhirBundle {
  resourceType: "Bundle";
  id: string;
  type: "document";
  timestamp: string;
  meta: {
    profile: string[];
    tag: Array<{ system: string; code: string; display: string }>;
  };
  entry: Array<{
    fullUrl: string;
    resource: FhirResource;
  }>;
}
