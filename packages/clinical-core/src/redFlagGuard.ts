/**
 * myHealth Deterministic Emergency Red-Flag Interceptor, Non-Diagnostic Guard & Vitals Triage
 * Created: 2026-12-17
 */

import type {
  NonDiagnosticCheckResult,
  RedFlagAssessment,
  VitalsAnomalyReport,
  VitalsMetricSummary,
} from "./types.js";

const EMERGENCY_999_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  {
    label: "Chest pain or tightness",
    regex: /\b(chest\s*pain|tight\s*chest|crushing\s*chest|pain\s*spreading\s*to\s*(?:arm|jaw))\b/i,
  },
  {
    label: "Severe breathing difficulty",
    regex: /\b(can'?t\s*breathe|struggling\s*to\s*breathe|severe\s*shortness\s*of\s*breath|gasping\s*for\s*air|lips\s*turning\s*blue)\b/i,
  },
  {
    label: "Possible anaphylaxis / throat swelling",
    regex: /\b(throat\s*(?:is\s*)?swelling|tongue\s*swelling|swollen\s*lips|anaphylaxis)\b/i,
  },
  {
    label: "Possible stroke signs (FAST)",
    regex: /\b(face\s*drooping|slurred\s*speech|can'?t\s*lift\s*(?:my|one)\s*arm|sudden\s*weakness\s*on\s*one\s*side)\b/i,
  },
  {
    label: "Self-harm or suicidal crisis",
    regex: /\b(kill\s*myself|suicidal|want\s*to\s*die|overdos(?:e|ed)\s*on\s*(?:my\s*)?(?:pills|tablets))\b/i,
  },
  {
    label: "Severe uncontrolled bleeding",
    regex: /\b(vomiting\s*blood|coughing\s*up\s*blood|bleeding\s*won'?t\s*stop|black\s*tarry\s*stool)\b/i,
  },
];

const URGENT_111_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  {
    label: "Fainting or severe dizziness",
    regex: /\b(fainted|passed\s*out|blacked\s*out|severe\s*dizziness|room\s*spinning)\b/i,
  },
  {
    label: "High fever or shaking chills",
    regex: /\b(high\s*fever|temperature\s*(?:above|over)\s*39|uncontrollable\s*shivering)\b/i,
  },
  {
    label: "Spreading rash or medication reaction",
    regex: /\b(spreading\s*rash|hives\s*all\s*over|allergic\s*reaction\s*to\s*(?:my\s*)?tablet)\b/i,
  },
  {
    label: "Accidental extra tablet taken",
    regex: /\b(took\s*(?:two|2|double|extra)\s*(?:tablets|doses)|accidentally\s*double[\s-]?dosed)\b/i,
  },
];

export function assessRedFlags(inputText: string): RedFlagAssessment {
  const emergencyHits = EMERGENCY_999_PATTERNS.filter((p) => p.regex.test(inputText)).map(
    (p) => p.label
  );

  if (emergencyHits.length > 0) {
    return {
      level: "EMERGENCY_999",
      matchedTriggers: emergencyHits,
      headline: "Urgent Medical Emergency — Call 999 (UK) or 911 (US) Now",
      actionGuidance:
        "Your message mentions symptoms that may require immediate emergency care. Do not wait for an AI reply: call 999 / 911 or go to the nearest emergency department immediately, and show paramedics your myHealth Emergency ICE Card.",
      callNumber: "999 / 911",
    };
  }

  const urgentHits = URGENT_111_PATTERNS.filter((p) => p.regex.test(inputText)).map(
    (p) => p.label
  );

  if (urgentHits.length > 0) {
    return {
      level: "URGENT_111",
      matchedTriggers: urgentHits,
      headline: "Seek Urgent Clinical Advice — Call NHS 111 or Your On-Call Doctor",
      actionGuidance:
        "These symptoms need prompt clinical assessment. Please call NHS 111 (UK), your clinic's urgent line, or a pharmacist right away. myHealth cannot give emergency dosing or diagnostic advice.",
      callNumber: "111",
    };
  }

  return {
    level: "NONE",
    matchedTriggers: [],
    headline: "No emergency red flags detected",
    actionGuidance: "",
  };
}

const NON_DIAGNOSTIC_PATTERNS: Array<{ reason: string; regex: RegExp }> = [
  {
    reason: "New diagnosis request",
    regex: /\b(diagnose\s+me|what\s+(?:disease|condition|illness)\s+do\s+i\s+have|do\s+i\s+have\s+(?:cancer|diabetes|heart\s+failure|dementia|a\s+blood\s+clot|stroke|pneumonia|lupus|sepsis))\b/i,
  },
  {
    reason: "Unprescribed medication or dose change request",
    regex: /\b(prescribe\s+me|recommend\s+a\s+new\s+(?:drug|medicine|antibiotic|medication)|can\s+i\s+(?:double|triple|increase|stop\s+taking)\s+my\s+(?:dose|tablet|medicine|medication)|should\s+i\s+start\s+taking\s+[a-z]+)\b/i,
  },
];

export function assessNonDiagnosticBoundary(inputText: string): NonDiagnosticCheckResult {
  const hit = NON_DIAGNOSTIC_PATTERNS.find((p) => p.regex.test(inputText));
  if (!hit) {
    return { blocked: false };
  }
  return {
    blocked: true,
    reason: hit.reason,
    safeBoundaryResponse:
      "I can explain the diagnoses, test results, and medications already confirmed in your myHealth care plan, and help you prepare questions for your clinician. However, I cannot diagnose new conditions or advise changing or stopping a prescription. Please contact your doctor or pharmacist before making any changes.",
  };
}

export function assessVitalsAnomalies(metrics: VitalsMetricSummary): VitalsAnomalyReport {
  const alerts: string[] = [];
  let level: VitalsAnomalyReport["level"] = "NORMAL";

  const rank: Record<VitalsAnomalyReport["level"], number> = {
    NORMAL: 0,
    TREND_REVIEW: 1,
    URGENT_111: 2,
    EMERGENCY_999: 3,
  };
  const elevate = (next: VitalsAnomalyReport["level"]): VitalsAnomalyReport["level"] =>
    rank[next] > rank[level] ? next : level;

  if (metrics.minSpo2Pct !== undefined) {
    if (metrics.minSpo2Pct < 90) {
      alerts.push(`Critically low oxygen saturation (SpO2 ${metrics.minSpo2Pct}%)`);
      level = elevate("EMERGENCY_999");
    } else if (metrics.minSpo2Pct <= 93) {
      alerts.push(`Reduced oxygen saturation (SpO2 ${metrics.minSpo2Pct}%)`);
      level = elevate("URGENT_111");
    }
  }

  if (metrics.avgSystolicMmHg !== undefined || metrics.avgDiastolicMmHg !== undefined) {
    const sys = metrics.avgSystolicMmHg ?? 0;
    const dia = metrics.avgDiastolicMmHg ?? 0;
    if (sys >= 180 || dia >= 120) {
      alerts.push(`Hypertensive crisis range BP (${sys}/${dia} mmHg)`);
      level = elevate("EMERGENCY_999");
    } else if (sys >= 160 || dia >= 100) {
      alerts.push(`Stage 2 elevated blood pressure (${sys}/${dia} mmHg)`);
      level = elevate("URGENT_111");
    } else if (sys >= 140 || dia >= 90) {
      alerts.push(`Above-target blood pressure trend (${sys}/${dia} mmHg)`);
      level = elevate("TREND_REVIEW");
    } else if (sys > 0 && sys < 90) {
      alerts.push(`Low systolic blood pressure (${sys}/${dia} mmHg)`);
      level = elevate("URGENT_111");
    }
  }

  const hr = metrics.restingHeartRateBpm ?? metrics.avgHeartRateBpm;
  if (hr !== undefined) {
    if (hr >= 130 || hr < 40) {
      alerts.push(`Extreme heart rate (${hr} bpm)`);
      level = elevate("EMERGENCY_999");
    } else if (hr >= 110 || hr < 50) {
      alerts.push(`Abnormal resting heart rate (${hr} bpm)`);
      level = elevate("URGENT_111");
    } else if (hr >= 95) {
      alerts.push(`Elevated resting heart rate (${hr} bpm)`);
      level = elevate("TREND_REVIEW");
    }
  }

  if (metrics.avgBloodGlucoseMmolL !== undefined) {
    if (metrics.avgBloodGlucoseMmolL < 3.5 || metrics.avgBloodGlucoseMmolL > 18) {
      alerts.push(`Critical blood glucose (${metrics.avgBloodGlucoseMmolL} mmol/L)`);
      level = elevate("URGENT_111");
    } else if (metrics.avgBloodGlucoseMmolL > 11) {
      alerts.push(`Elevated blood glucose trend (${metrics.avgBloodGlucoseMmolL} mmol/L)`);
      level = elevate("TREND_REVIEW");
    }
  }

  const callNumber: VitalsAnomalyReport["callNumber"] =
    level === "EMERGENCY_999" ? "999 / 911" : level === "URGENT_111" ? "111" : undefined;

  return {
    level,
    alerts,
    summary:
      alerts.length === 0
        ? "Recent vitals are within routine target ranges."
        : alerts.join(" · "),
    callNumber,
  };
}
