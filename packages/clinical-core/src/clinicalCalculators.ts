/**
 * myHealth Deterministic Clinical Calculators (Invoked by MedGemma 2 Agentic Tool Calling)
 * Created: 2026-12-17
 *
 * All clinical formulas execute deterministically in TypeScript—never approximated by LLM tokens.
 */

import type { ClinicalScoreResult, VitalsMetricSummary } from "./types.js";

/**
 * UK Royal College of Physicians NEWS2 (National Early Warning Score 2)
 */
export function calculateNews2(params: {
  respiratoryRate?: number;
  spo2Pct?: number;
  systolicMmHg?: number;
  heartRateBpm?: number;
  temperatureC?: number;
  onSupplementalOxygen?: boolean;
  confused?: boolean;
}): ClinicalScoreResult {
  const rr = params.respiratoryRate ?? 16;
  const spo2 = params.spo2Pct ?? 97;
  const sbp = params.systolicMmHg ?? 124;
  const hr = params.heartRateBpm ?? 74;
  const temp = params.temperatureC ?? 36.8;
  const o2 = Boolean(params.onSupplementalOxygen);
  const confused = Boolean(params.confused);

  let score = 0;
  let singleParamThree = false;
  const add = (pts: number) => {
    score += pts;
    if (pts === 3) singleParamThree = true;
  };

  // Respiratory rate
  if (rr <= 8 || rr >= 25) add(3);
  else if (rr >= 21) add(2);
  else if (rr <= 11) add(1);

  // SpO2 Scale 1
  if (spo2 <= 91) add(3);
  else if (spo2 <= 93) add(2);
  else if (spo2 <= 95) add(1);

  // Supplemental O2
  if (o2) add(2);

  // Systolic BP
  if (sbp <= 90 || sbp >= 220) add(3);
  else if (sbp <= 100) add(2);
  else if (sbp <= 110) add(1);

  // Pulse
  if (hr <= 40 || hr >= 131) add(3);
  else if (hr >= 111) add(2);
  else if (hr <= 50 || hr >= 91) add(1);

  // Consciousness (ACVPU)
  if (confused) add(3);

  // Temperature
  if (temp <= 35.0) add(3);
  else if (temp >= 39.1) add(2);
  else if (temp <= 36.0 || temp >= 38.1) add(1);

  let riskTier: ClinicalScoreResult["riskTier"] = "low";
  let interpretation = "Low clinical risk — routine monitoring.";
  if (score >= 7) {
    riskTier = "critical";
    interpretation = "High clinical risk (NEWS2 ≥ 7) — urgent/emergency clinical review indicated.";
  } else if (score >= 5) {
    riskTier = "high";
    interpretation = "Medium clinical risk (NEWS2 5–6) — urgent clinician assessment threshold.";
  } else if (singleParamThree) {
    riskTier = "moderate";
    interpretation = "Low-medium risk (single parameter = 3) — prompt bedside review recommended.";
  }

  return {
    calculator: "NEWS2",
    scoreLabel: `NEWS2: ${score}`,
    numericValue: score,
    unit: "pts",
    riskTier,
    interpretation,
    clinicalNotes: [
      `RR ${rr}/min · SpO2 ${spo2}% · SBP ${sbp} mmHg · HR ${hr} bpm · Temp ${temp.toFixed(1)}°C`,
      "RCP NEWS2 Scale 1 computed deterministically.",
    ],
    inputsUsed: { rr, spo2, sbp, hr, temp, o2, confused },
  };
}

/**
 * CKD-EPI 2021 Race-Free eGFR Equation
 * Accepts creatinine in µmol/L (UK/NHS standard) or mg/dL.
 */
export function calculateEgfrCkdEpi2021(params: {
  creatinineUmolL?: number;
  creatinineMgDl?: number;
  age: number;
  sex: "female" | "male";
}): ClinicalScoreResult {
  const scrMgDl =
    params.creatinineMgDl ??
    (params.creatinineUmolL !== undefined ? params.creatinineUmolL / 88.4 : 0.95);

  const kappa = params.sex === "female" ? 0.7 : 0.9;
  const alpha = params.sex === "female" ? -0.241 : -0.302;
  const sexMultiplier = params.sex === "female" ? 1.012 : 1.0;

  const ratio = scrMgDl / kappa;
  const minPart = Math.pow(Math.min(ratio, 1), alpha);
  const maxPart = Math.pow(Math.max(ratio, 1), -1.2);
  const agePart = Math.pow(0.9938, params.age);

  const egfr = Math.round(142 * minPart * maxPart * agePart * sexMultiplier);

  let stage = "G1 (Normal or high)";
  let riskTier: ClinicalScoreResult["riskTier"] = "low";
  const clinicalNotes: string[] = [
    `CKD-EPI 2021 race-free formula (SCr ${scrMgDl.toFixed(2)} mg/dL, age ${params.age}, ${params.sex}).`,
  ];

  if (egfr < 15) {
    stage = "G5 (Kidney failure)";
    riskTier = "critical";
    clinicalNotes.push("Contraindication review: Metformin & many DOACs require specialist nephrology dosing.");
  } else if (egfr < 30) {
    stage = "G4 (Severely decreased)";
    riskTier = "high";
    clinicalNotes.push("Renal dosing alert: Metformin contraindicated (<30); review Apixaban/Ramipril dosing per BNF.");
  } else if (egfr < 45) {
    stage = "G3b (Moderately to severely decreased)";
    riskTier = "moderate";
    clinicalNotes.push("Renal caution: Review Metformin max dose (eGFR 30–44) and monitor U&Es after ACEi titration.");
  } else if (egfr < 60) {
    stage = "G3a (Mildly to moderately decreased)";
    riskTier = "moderate";
    clinicalNotes.push("Monitor annual/6-monthly renal function & avoid nephrotoxic OTC NSAIDs (ibuprofen/naproxen).");
  } else if (egfr < 90) {
    stage = "G2 (Mildly decreased)";
    riskTier = "low";
  }

  return {
    calculator: "eGFR_CKD_EPI_2021",
    scoreLabel: `eGFR ${egfr} mL/min/1.73m²`,
    numericValue: egfr,
    unit: "mL/min/1.73m²",
    riskTier,
    interpretation: `CKD Stage ${stage}`,
    clinicalNotes,
    inputsUsed: {
      creatinineMgDl: Number(scrMgDl.toFixed(2)),
      age: params.age,
      sex: params.sex,
    },
  };
}

/**
 * CHA2DS2-VASc Score for Atrial Fibrillation Stroke Risk Stratification
 */
export function calculateCha2ds2Vasc(params: {
  age: number;
  sex: "female" | "male";
  congestiveHeartFailure?: boolean;
  hypertension?: boolean;
  diabetes?: boolean;
  strokeOrTia?: boolean;
  vascularDisease?: boolean;
}): ClinicalScoreResult {
  let score = 0;
  const factors: string[] = [];

  if (params.congestiveHeartFailure) {
    score += 1;
    factors.push("CHF (+1)");
  }
  if (params.hypertension) {
    score += 1;
    factors.push("Hypertension (+1)");
  }
  if (params.age >= 75) {
    score += 2;
    factors.push("Age ≥75 (+2)");
  } else if (params.age >= 65) {
    score += 1;
    factors.push("Age 65–74 (+1)");
  }
  if (params.diabetes) {
    score += 1;
    factors.push("Diabetes (+1)");
  }
  if (params.strokeOrTia) {
    score += 2;
    factors.push("Prior Stroke/TIA (+2)");
  }
  if (params.vascularDisease) {
    score += 1;
    factors.push("Vascular disease (+1)");
  }
  if (params.sex === "female") {
    score += 1;
    factors.push("Female sex category (+1)");
  }

  const thresholdMet =
    (params.sex === "male" && score >= 2) || (params.sex === "female" && score >= 3);
  const riskTier: ClinicalScoreResult["riskTier"] =
    score >= 4 ? "high" : thresholdMet ? "moderate" : "low";

  return {
    calculator: "CHA2DS2_VASc",
    scoreLabel: `CHA₂DS₂-VASc: ${score}`,
    numericValue: score,
    unit: "pts",
    riskTier,
    interpretation: thresholdMet
      ? "Anticoagulation therapy generally recommended per NICE NG196 / ACC-AHA (verify bleeding risk e.g. ORBIT/HAS-BLED)."
      : "Low-to-borderline thromboembolic risk — review individual anticoagulation benefit.",
    clinicalNotes: [
      factors.length > 0 ? `Contributing factors: ${factors.join(", ")}.` : "No risk factors scored.",
    ],
    inputsUsed: {
      age: params.age,
      sex: params.sex,
      hypertension: Boolean(params.hypertension),
      diabetes: Boolean(params.diabetes),
      chf: Boolean(params.congestiveHeartFailure),
      strokeOrTia: Boolean(params.strokeOrTia),
      vascularDisease: Boolean(params.vascularDisease),
    },
  };
}

/**
 * Body Mass Index (BMI)
 */
export function calculateBmi(weightKg: number, heightCm: number): ClinicalScoreResult {
  const hM = heightCm / 100;
  const bmi = Number((weightKg / (hM * hM)).toFixed(1));
  let category = "Healthy weight";
  let riskTier: ClinicalScoreResult["riskTier"] = "low";

  if (bmi < 18.5) {
    category = "Underweight";
    riskTier = "moderate";
  } else if (bmi >= 30) {
    category = "Obesity range";
    riskTier = "moderate";
  } else if (bmi >= 25) {
    category = "Overweight range";
    riskTier = "low";
  }

  return {
    calculator: "BMI",
    scoreLabel: `BMI ${bmi} kg/m²`,
    numericValue: bmi,
    unit: "kg/m²",
    riskTier,
    interpretation: category,
    clinicalNotes: [`Weight ${weightKg} kg, Height ${heightCm} cm.`],
    inputsUsed: { weightKg, heightCm },
  };
}

/**
 * Convenience aggregator used when evaluating a patient encounter deterministically.
 */
export function computeApplicableClinicalScores(params: {
  age: number;
  sex: "female" | "male";
  conditions: string[];
  vitals?: VitalsMetricSummary;
}): ClinicalScoreResult[] {
  const scores: ClinicalScoreResult[] = [];
  const condLower = params.conditions.join(" ").toLowerCase();

  if (params.vitals) {
    scores.push(
      calculateNews2({
        respiratoryRate: params.vitals.respiratoryRate,
        spo2Pct: params.vitals.minSpo2Pct,
        systolicMmHg: params.vitals.avgSystolicMmHg,
        heartRateBpm: params.vitals.restingHeartRateBpm ?? params.vitals.avgHeartRateBpm,
        temperatureC: params.vitals.temperatureC,
      })
    );

    if (params.vitals.creatinineUmolL !== undefined) {
      scores.push(
        calculateEgfrCkdEpi2021({
          creatinineUmolL: params.vitals.creatinineUmolL,
          age: params.age,
          sex: params.sex,
        })
      );
    }

    if (params.vitals.weightKg && params.vitals.heightCm) {
      scores.push(calculateBmi(params.vitals.weightKg, params.vitals.heightCm));
    }
  }

  if (/\b(atrial fibrillation|afib|af\b)/i.test(condLower)) {
    scores.push(
      calculateCha2ds2Vasc({
        age: params.age,
        sex: params.sex,
        hypertension: /hypertension|high blood pressure/i.test(condLower),
        diabetes: /diabetes/i.test(condLower),
        congestiveHeartFailure: /heart failure|chf|hfref/i.test(condLower),
        strokeOrTia: /stroke|tia/i.test(condLower),
        vascularDisease: /coronary|mi\b|pad\b|vascular/i.test(condLower),
      })
    );
  }

  return scores;
}
