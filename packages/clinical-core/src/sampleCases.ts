/**
 * myHealth Launch Clinical Cases & Realistic Fixtures (Dated 2026-12-17)
 * Created: 2026-12-17
 */

import { computeApplicableClinicalScores } from "./clinicalCalculators.js";
import type { CarePackage, PatientRecord } from "./types.js";

export interface ClinicalCaseFixture {
  patient: PatientRecord;
  sampleTranscript: string;
  sampleClinicLetter: string;
  initialCarePackage: CarePackage;
}

const DATE_TODAY = "2026-12-17";
const TIMESTAMP_TODAY = "2026-12-17T09:15:00Z";

const patient1: PatientRecord = {
  id: "pat-amara-okafor",
  fullName: "Amara Okafor",
  age: 68,
  sex: "female",
  dob: "1958-04-14",
  nhsNumber: "943 476 5919",
  email: "amara.okafor@example.com",
  preferredLanguage: "en",
  allergies: ["Penicillin", "Ibuprofen (NSAIDs)"],
  conditions: ["Atrial fibrillation", "Hypertension", "Chronic kidney disease stage 3a"],
  emergencyContact: {
    name: "Tunde Okafor",
    relation: "Son",
    phone: "+44 7700 900412",
  },
  bloodType: "O+",
  appointmentTime: "09:30",
  appointmentReason: "AFib & Home BP Review + Ankle Swelling Check",
  preVisitQuestions: [
    "My home blood pressure averaged 148/88 this week — do we need to adjust my Ramipril?",
    "Can I take over-the-counter Nurofen for my knee ache while on Apixaban?",
    "When is my next U&Es kidney blood test due?",
  ],
  unreadSignalsCount: 2,
  vitals: {
    id: "vit-amara-20261217",
    patientId: "pat-amara-okafor",
    recordedAt: TIMESTAMP_TODAY,
    sourceDevices: ["Omron Evolv BP", "Pixel Watch 3"],
    metrics: {
      avgSystolicMmHg: 148,
      avgDiastolicMmHg: 88,
      restingHeartRateBpm: 78,
      minSpo2Pct: 97,
      respiratoryRate: 16,
      temperatureC: 36.7,
      creatinineUmolL: 108,
      weightKg: 74,
      heightCm: 164,
      avgDailySteps: 4850,
      avgSleepHours: 6.8,
    },
    sharedWithClinician: true,
  },
  activeCarePackageId: "pkg-amara-20261217",
};

const patient2: PatientRecord = {
  id: "pat-david-patel",
  fullName: "David Patel",
  age: 57,
  sex: "male",
  dob: "1969-09-22",
  nhsNumber: "485 777 3456",
  email: "david.patel@example.com",
  preferredLanguage: "en",
  allergies: ["Sulfonamides"],
  conditions: ["Type 2 diabetes", "Hypertension", "Chronic kidney disease stage 3a"],
  emergencyContact: {
    name: "Meera Patel",
    relation: "Spouse",
    phone: "+44 7700 900811",
  },
  bloodType: "A+",
  appointmentTime: "10:15",
  appointmentReason: "HbA1c 61 mmol/mol & SGLT2 Initiation Review",
  preVisitQuestions: [
    "Why did the diabetes nurse suggest switching my Metformin to modified-release?",
    "What are the 'sick day rules' for Dapagliflozin?",
  ],
  unreadSignalsCount: 1,
  vitals: {
    id: "vit-david-20261217",
    patientId: "pat-david-patel",
    recordedAt: TIMESTAMP_TODAY,
    sourceDevices: ["Dexcom G7", "Withings BPM"],
    metrics: {
      avgSystolicMmHg: 136,
      avgDiastolicMmHg: 84,
      restingHeartRateBpm: 72,
      minSpo2Pct: 98,
      respiratoryRate: 15,
      temperatureC: 36.6,
      avgBloodGlucoseMmolL: 9.4,
      creatinineUmolL: 118,
      weightKg: 89,
      heightCm: 175,
      avgDailySteps: 6120,
      avgSleepHours: 7.1,
    },
    sharedWithClinician: true,
  },
  activeCarePackageId: "pkg-david-20261217",
};

const patient3: PatientRecord = {
  id: "pat-sofia-morales",
  fullName: "Sofia Morales",
  age: 34,
  sex: "female",
  dob: "1992-02-11",
  nhsNumber: "943 476 5870",
  email: "sofia.morales@example.com",
  preferredLanguage: "es",
  allergies: ["Amoxicillin (Penicillin)"],
  conditions: ["Mild persistent asthma", "Contact dermatitis"],
  emergencyContact: {
    name: "Carlos Morales",
    relation: "Brother",
    phone: "+44 7700 900199",
  },
  bloodType: "B+",
  appointmentTime: "11:00",
  appointmentReason: "Forearm Rash Photo Review & Winter Asthma Plan",
  preVisitQuestions: [
    "I uploaded a photo of the itchy red patch on my forearm — could it be from my new detergent?",
    "When should I step up my Salbutamol inhaler in cold weather?",
  ],
  unreadSignalsCount: 1,
  vitals: {
    id: "vit-sofia-20261217",
    patientId: "pat-sofia-morales",
    recordedAt: TIMESTAMP_TODAY,
    sourceDevices: ["Apple Watch"],
    metrics: {
      avgSystolicMmHg: 116,
      avgDiastolicMmHg: 74,
      restingHeartRateBpm: 66,
      minSpo2Pct: 99,
      respiratoryRate: 14,
      temperatureC: 36.8,
      weightKg: 62,
      heightCm: 166,
      avgDailySteps: 8900,
      avgSleepHours: 7.5,
    },
    sharedWithClinician: true,
  },
  activeCarePackageId: "pkg-sofia-20261217",
};

export const SAMPLE_CLINICAL_CASES: ClinicalCaseFixture[] = [
  {
    patient: patient1,
    sampleTranscript: `Clinician: Good morning Amara Okafor, confirming your NHS Number 943 476 5919 and DOB 14/04/1958 at 14 Oakwood Avenue, SW1A 1AA. How have you been since last month?
Patient: Morning doctor. My watch and home cuff showed blood pressure around 148 over 88 this week, and I've had mild aching in my right knee. I was thinking about buying Nurofen from the pharmacy.
Clinician: I'm very glad you asked first. Because you take Apixaban 5 mg twice a day for atrial fibrillation and Ramipril 5 mg once daily for hypertension, you must strictly avoid ibuprofen, Nurofen, and other NSAIDs as they increase bleeding risk and can strain your kidneys.
Patient: Thank you, I will avoid Nurofen completely. What about my blood pressure reading?
Clinician: Your heart rate is nicely controlled at 78 bpm on Bisoprolol 2.5 mg once daily, and your latest creatinine is 108 umol/L giving an eGFR around 47. Let's continue Apixaban 5 mg twice daily at 8am and 8pm, keep Bisoprolol 2.5 mg in the morning, and increase Ramipril to 5 mg once daily with a repeat U&Es kidney blood test in 2 weeks.
Patient: Got it. Any warning signs I should look out for?
Clinician: Call 999 immediately for chest pain, severe shortness of breath, or sudden facial weakness. Call NHS 111 if you feel faint, notice unusual bruising or black stools, or accidentally take an extra tablet.`,
    sampleClinicLetter: `St Thomas' Cardiology Outpatient Clinic — Date: 17/12/2026
Patient: Amara Okafor | DOB: 14/04/1958 | NHS No: 943 476 5919 | Email: amara.okafor@example.com
Diagnosis: Paroxysmal atrial fibrillation (CHA2DS2-VASc 4), essential hypertension, CKD Stage 3a (eGFR 47 mL/min/1.73m2, Creatinine 108 umol/L).
Current Plan:
1. Continue Apixaban 5 mg BD (stroke prophylaxis — strictly avoid OTC NSAIDs).
2. Continue Bisoprolol 2.5 mg OD for rate control (resting HR 78 bpm).
3. Titrate Ramipril to 5 mg OD for home BP 148/88 mmHg; repeat U&Es in 14 days to monitor potassium and renal function.`,
    initialCarePackage: {
      id: "pkg-amara-20261217",
      encounterId: "enc-amara-20261217",
      patientId: patient1.id,
      clinicianName: "Dr. Elena Vance, MRCGP",
      clinicName: "Thames Valley Primary Care & Cardiology Hub",
      visitDate: DATE_TODAY,
      title: "Atrial Fibrillation & Blood Pressure Review",
      summaryPlain:
        "Your heart rhythm rate is steady on Bisoprolol, and we reviewed your home blood pressure (148/88 mmHg) and kidney blood test (eGFR 47). Keep taking Apixaban twice daily to protect against stroke, continue Bisoprolol and Ramipril 5 mg in the morning, and book a quick kidney blood test (U&Es) in 2 weeks. Strictly avoid ibuprofen or Nurofen.",
      keyTakeaways: [
        "Take Apixaban 5 mg twice a day (08:00 & 20:00) — never skip doses.",
        "Avoid ibuprofen, Nurofen, naproxen, and St John's Wort due to bleeding & kidney risk.",
        "Book your repeat U&Es kidney blood test in 2 weeks.",
      ],
      followUpLetter:
        "Dear Amara,\n\nThank you for attending your review on 17 December 2026. Your heart rate is well controlled at 78 bpm. Please continue Apixaban 5 mg twice daily, Bisoprolol 2.5 mg once daily, and Ramipril 5 mg once daily. Book a repeat U&Es blood test in 2 weeks and keep logging home BP readings twice weekly.",
      medications: [
        {
          id: "med-apixaban-5",
          genericName: "Apixaban",
          brandNames: ["Eliquis"],
          strengthMg: 5,
          strengthUnit: "mg",
          form: "tablet",
          dosageInstructions: "Take 1 tablet twice daily (morning and evening), with or without food.",
          scheduleTimes: ["08:00", "20:00"],
          cooldownMinutes: 360,
          packQuantity: 56,
          remainingQuantity: 18,
          refillAlertThreshold: 10,
          isHighRisk: true,
          active: true,
          indication: "Stroke prevention in atrial fibrillation",
          warnings: [
            "Strictly avoid OTC ibuprofen, Nurofen, or naproxen (bleeding risk).",
            "Seek urgent advice for unusual bleeding, blood in urine, or black stools.",
          ],
        },
        {
          id: "med-ramipril-5",
          genericName: "Ramipril",
          brandNames: ["Tritace"],
          strengthMg: 5,
          strengthUnit: "mg",
          form: "capsule",
          dosageInstructions: "Take 1 capsule once daily in the morning.",
          scheduleTimes: ["08:00"],
          cooldownMinutes: 720,
          packQuantity: 28,
          remainingQuantity: 9,
          refillAlertThreshold: 7,
          isHighRisk: false,
          active: true,
          indication: "Blood pressure & kidney protection",
          warnings: [
            "Avoid NSAIDs (ibuprofen/naproxen) which can strain kidneys.",
            "Report any persistent dry cough or lip/face swelling.",
          ],
        },
        {
          id: "med-bisoprolol-2p5",
          genericName: "Bisoprolol",
          brandNames: ["Cardicor", "Emcor"],
          strengthMg: 2.5,
          strengthUnit: "mg",
          form: "tablet",
          dosageInstructions: "Take 1 tablet once daily in the morning.",
          scheduleTimes: ["08:00"],
          cooldownMinutes: 720,
          packQuantity: 28,
          remainingQuantity: 22,
          refillAlertThreshold: 7,
          isHighRisk: false,
          active: true,
          indication: "Heart rate control",
          warnings: ["Do not stop suddenly without clinician advice."],
        },
      ],
      vitalsPrompts: [
        "Record seated morning & evening blood pressure twice this week.",
        "Share any dizziness when standing up via Side-Effect Quick Log.",
      ],
      redFlags: [
        "Call 999 / 911 immediately for chest pain, severe breathing difficulty, or sudden face/arm weakness.",
        "Call NHS 111 urgently for fainting, severe dizziness, black tarry stools, or an accidental extra Apixaban dose.",
      ],
      preVisitQuestions: [
        "Have my home blood pressure readings dropped below 135/85 mmHg?",
        "Did my 2-week repeat U&Es kidney blood test remain stable?",
        "What is a safe pain relief option for my right knee?",
      ],
      clinicalScores: computeApplicableClinicalScores({
        age: patient1.age,
        sex: patient1.sex,
        conditions: patient1.conditions,
        vitals: patient1.vitals.metrics,
      }),
      citations: [
        { label: "NICE NG196 — Atrial fibrillation", type: "guideline" },
        { label: "NICE NG136 — Hypertension in adults", type: "guideline" },
      ],
      publishedAt: TIMESTAMP_TODAY,
      status: "PUBLISHED",
    },
  },
  {
    patient: patient2,
    sampleTranscript: `Clinician: Hello David Patel, NHS Number 485 777 3456. Your recent HbA1c came back at 61 mmol/mol and creatinine 118 umol/L (eGFR 58). How are you tolerating your tablets?
Patient: Standard Metformin has been upsetting my stomach most mornings, and my CGM average glucose is 9.4 mmol/L.
Clinician: Let's switch you to Metformin 500 mg modified-release twice daily with meals—it is much gentler on the stomach—and start Dapagliflozin 10 mg once daily in the morning to lower blood sugar and protect your kidneys. Keep taking Atorvastatin 20 mg at night.
Patient: Are there any special rules for Dapagliflozin?
Clinician: Yes—stay well hydrated and pause Dapagliflozin and Metformin temporarily if you have vomiting, diarrhoea, or high fever (sick day rules), and contact the clinic.`,
    sampleClinicLetter: `Diabetes & Renal Care Clinic — Date: 17/12/2026
Patient: David Patel | DOB: 22/09/1969 | NHS No: 485 777 3456
Labs: HbA1c 61 mmol/mol (7.7%), eGFR 58 mL/min/1.73m2, BP 136/84 mmHg.
Plan: Convert to Metformin 500 mg modified-release BD with food; initiate Dapagliflozin 10 mg OD; continue Atorvastatin 20 mg nocte. Repeat HbA1c in 3 months.`,
    initialCarePackage: {
      id: "pkg-david-20261217",
      encounterId: "enc-david-20261217",
      patientId: patient2.id,
      clinicianName: "Dr. Elena Vance, MRCGP",
      clinicName: "Thames Valley Primary Care & Cardiology Hub",
      visitDate: DATE_TODAY,
      title: "Type 2 Diabetes & Kidney Protection Plan",
      summaryPlain:
        "Your average blood sugar (HbA1c 61 mmol/mol) is slightly above target. We switched your Metformin to the gentler modified-release form and added Dapagliflozin 10 mg each morning to help protect your kidneys and heart.",
      keyTakeaways: [
        "Swallow Metformin 500 mg modified-release whole with breakfast and dinner.",
        "Take Dapagliflozin 10 mg each morning and stay well hydrated.",
        "Remember 'sick day rules': pause both if you have severe vomiting or diarrhoea and call the clinic.",
      ],
      followUpLetter:
        "Dear David,\n\nFollowing your review on 17 December 2026, please switch to Metformin 500 mg modified-release twice daily with food, start Dapagliflozin 10 mg once daily, and continue Atorvastatin 20 mg at night.",
      medications: [
        {
          id: "med-metformin-mr-500",
          genericName: "Metformin",
          brandNames: ["Glucophage SR", "Sukkarto SR"],
          strengthMg: 500,
          strengthUnit: "mg",
          form: "modified-release",
          dosageInstructions: "Swallow 1 modified-release tablet whole twice daily with meals.",
          scheduleTimes: ["08:00", "19:00"],
          cooldownMinutes: 360,
          packQuantity: 56,
          remainingQuantity: 42,
          refillAlertThreshold: 10,
          isHighRisk: true,
          active: true,
          indication: "Blood glucose control",
          warnings: ["Must be Modified-Release (MR/SR) — do not crush or chew.", "Follow sick-day rules during dehydration."],
        },
        {
          id: "med-dapagliflozin-10",
          genericName: "Dapagliflozin",
          brandNames: ["Forxiga", "Farxiga"],
          strengthMg: 10,
          strengthUnit: "mg",
          form: "tablet",
          dosageInstructions: "Take 1 tablet once daily in the morning.",
          scheduleTimes: ["08:00"],
          cooldownMinutes: 720,
          packQuantity: 28,
          remainingQuantity: 28,
          refillAlertThreshold: 7,
          isHighRisk: false,
          active: true,
          indication: "Type 2 diabetes & renal protection",
          warnings: ["Drink plenty of water; seek advice for nausea, abdominal pain, or unusual thirst."],
        },
        {
          id: "med-atorvastatin-20",
          genericName: "Atorvastatin",
          brandNames: ["Lipitor"],
          strengthMg: 20,
          strengthUnit: "mg",
          form: "tablet",
          dosageInstructions: "Take 1 tablet once daily at bedtime.",
          scheduleTimes: ["21:00"],
          cooldownMinutes: 720,
          packQuantity: 28,
          remainingQuantity: 14,
          refillAlertThreshold: 7,
          isHighRisk: false,
          active: true,
          indication: "Cholesterol & cardiovascular protection",
          warnings: ["Report unexplained muscle aches or weakness."],
        },
      ],
      vitalsPrompts: ["Track fasting morning glucose 3 times weekly.", "Check BP weekly."],
      redFlags: [
        "Call 999 / 911 for chest pain, severe breathlessness, or confusion.",
        "Call NHS 111 urgently for persistent vomiting, fruity breath, or severe stomach pain (DKA warning).",
      ],
      preVisitQuestions: [
        "Has my stomach settled on modified-release Metformin?",
        "When should we recheck HbA1c and kidney function?",
      ],
      clinicalScores: computeApplicableClinicalScores({
        age: patient2.age,
        sex: patient2.sex,
        conditions: patient2.conditions,
        vitals: patient2.vitals.metrics,
      }),
      citations: [
        { label: "NICE NG28 — Type 2 diabetes in adults", type: "guideline" },
        { label: "NICE NG203 — Chronic kidney disease", type: "guideline" },
      ],
      publishedAt: TIMESTAMP_TODAY,
      status: "PUBLISHED",
    },
  },
  {
    patient: patient3,
    sampleTranscript: `Clinician: Hi Sofia Morales, thanks for uploading your forearm photo ahead of today's visit. The well-demarcated erythematous itchy patch fits mild allergic contact dermatitis rather than infection, and your chest sounds clear with SpO2 99%.
Patient: That's a relief! I started using a new scented laundry detergent last week. Also, cold winter mornings make my chest slightly tight.
Clinician: Switch back to fragrance-free detergent and apply a plain emollient twice daily. For your asthma, keep your Salbutamol 100 mcg inhaler with you and remember your Penicillin allergy is flagged in your ICE card.`,
    sampleClinicLetter: `Primary Care Review — Date: 17/12/2026
Patient: Sofia Morales | DOB: 11/02/1992 | Preferred Language: Spanish (Español)
Assessment: Mild contact dermatitis on volar forearm (no cellulitis). Well-controlled mild persistent asthma (SpO2 99%).
Plan: Fragrance-free emollient BD; continue Salbutamol 100 mcg PRN reliever inhaler; avoid Penicillin/Amoxicillin (documented allergy).`,
    initialCarePackage: {
      id: "pkg-sofia-20261217",
      encounterId: "enc-sofia-20261217",
      patientId: patient3.id,
      clinicianName: "Dr. Elena Vance, MRCGP",
      clinicName: "Thames Valley Primary Care & Cardiology Hub",
      visitDate: DATE_TODAY,
      title: "Skin Rash Review & Winter Asthma Plan",
      summaryPlain:
        "Your forearm rash looks like mild irritation from the new laundry detergent (contact dermatitis) with no signs of skin infection. Your lungs sound clear and oxygen is 99%. Switch back to fragrance-free soap/detergent and keep your blue Salbutamol inhaler handy in cold air.",
      keyTakeaways: [
        "Use fragrance-free detergent and apply plain emollient cream twice daily.",
        "Keep Salbutamol 100 mcg inhaler accessible during cold weather.",
        "Penicillin / Amoxicillin allergy is locked in your Pharmacy Shield & ICE Card.",
      ],
      followUpLetter:
        "Dear Sofia,\n\nYour forearm rash appears to be mild contact dermatitis. Use fragrance-free emollient twice daily and keep your Salbutamol 100 mcg reliever inhaler handy.",
      medications: [
        {
          id: "med-salbutamol-100",
          genericName: "Salbutamol",
          brandNames: ["Ventolin", "Salamol"],
          strengthMg: 100,
          strengthUnit: "mcg",
          form: "inhaler",
          dosageInstructions: "Take 1–2 puffs when needed for wheeze or chest tightness.",
          scheduleTimes: ["08:00"],
          cooldownMinutes: 240,
          packQuantity: 200,
          remainingQuantity: 140,
          refillAlertThreshold: 30,
          isHighRisk: false,
          active: true,
          indication: "Asthma reliever",
          warnings: ["If you need your blue inhaler more than 3 times a week, book an asthma review."],
        },
      ],
      vitalsPrompts: ["Upload a follow-up forearm photo in 7 days if redness persists."],
      redFlags: [
        "Call 999 / 911 immediately for severe wheezing, inability to speak full sentences, or lip/throat swelling.",
        "Call NHS 111 if the rash spreads rapidly, becomes hot/painful, or you develop a fever.",
      ],
      preVisitQuestions: [
        "Has my forearm rash cleared after stopping the scented detergent?",
        "How often did I need my Salbutamol reliever over winter?",
      ],
      clinicalScores: computeApplicableClinicalScores({
        age: patient3.age,
        sex: patient3.sex,
        conditions: patient3.conditions,
        vitals: patient3.vitals.metrics,
      }),
      citations: [{ label: "NICE NG245 — Asthma management", type: "guideline" }],
      publishedAt: TIMESTAMP_TODAY,
      status: "PUBLISHED",
    },
  },
];
