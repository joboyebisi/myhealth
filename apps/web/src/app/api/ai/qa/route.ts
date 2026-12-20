import { NextResponse } from "next/server";
import {
  assessNonDiagnosticBoundary,
  assessRedFlags,
  assessVitalsAnomalies,
  getClinicalGuidelineCitations,
  scrubPiiDeterministic,
  SUPPORTED_LANGUAGES,
  type CarePackage,
  type SourceCitation,
  type SupportedLanguageCode,
  type VitalsSnapshot,
} from "@myhealth/clinical-core";
import { retrieveBiomedKnowledge } from "@/lib/embeddingGemma";
import { callFireworksWithFallback, getFireworksAvailability } from "@/lib/fireworksMedgemma";

interface QaBody {
  question: string;
  carePackage: CarePackage;
  targetLanguage?: SupportedLanguageCode;
  letterText?: string;
  vitals?: VitalsSnapshot | null;
  history?: Array<{ question: string; answer: string }>;
}

export async function POST(request: Request) {
  const started = Date.now();
  try {
    const body = (await request.json()) as QaBody;
    const question = String(body.question ?? "").trim();
    if (!question) {
      return NextResponse.json({ error: "Question is required." }, { status: 400 });
    }

    // 1. Synchronous Deterministic 999/911/111 Emergency Red-Flag Interceptor (BEFORE ANY LLM)
    const redFlag = assessRedFlags(question);
    if (redFlag.level !== "NONE") {
      return NextResponse.json({
        redFlag,
        answer: `${redFlag.headline}. ${redFlag.actionGuidance}`,
        citations: [{ label: "Deterministic 999 / 911 / 111 Emergency Triage Guard", type: "guideline" }],
        nonDiagnosticBoundaryTriggered: false,
        meta: {
          inferenceSource: "LOCAL_CLINICAL_ENGINE",
          modelLabel: "Deterministic Red-Flag Guard",
          latencyMs: Date.now() - started,
          zdrEnforced: true,
        },
      });
    }

    // 2. Synchronous Non-Diagnostic / Non-Prescribing Safety Boundary
    const boundary = assessNonDiagnosticBoundary(question);
    if (boundary.blocked && boundary.safeBoundaryResponse) {
      return NextResponse.json({
        redFlag,
        answer: boundary.safeBoundaryResponse,
        citations: [{ label: "myHealth Non-Diagnostic Clinical Safety Boundary", type: "guideline" }],
        nonDiagnosticBoundaryTriggered: true,
        meta: {
          inferenceSource: "LOCAL_CLINICAL_ENGINE",
          modelLabel: "Non-Diagnostic Safety Guard",
          latencyMs: Date.now() - started,
          zdrEnforced: true,
        },
      });
    }

    const pkg = body.carePackage;
    const langMeta =
      SUPPORTED_LANGUAGES.find((l) => l.code === (body.targetLanguage ?? "en")) ??
      SUPPORTED_LANGUAGES[0];
    const vitalsReport = body.vitals ? assessVitalsAnomalies(body.vitals.metrics) : null;

    const citations: SourceCitation[] = [
      { label: `Visit Summary (${pkg.visitDate})`, type: "visit_summary" },
    ];
    if (pkg.medications.length > 0) {
      citations.push({ label: "Confirmed Medication List", type: "medication_list" });
    }
    if (body.letterText?.trim()) {
      citations.push({ label: "Clinic Letter / Labs", type: "clinic_letter" });
    }
    if (body.vitals) {
      citations.push({ label: "Home Vitals", type: "vitals" });
    }
    citations.push(
      ...getClinicalGuidelineCitations(`${pkg.summaryPlain} ${question}`).slice(0, 2)
    );

    const knowledge = await retrieveBiomedKnowledge(question, 1);
    const knowledgeNote = knowledge[0];
    if (knowledgeNote) {
      citations.push({
        label: `EmbeddingGemma for Biomedicine · ${knowledgeNote.title}`,
        type: "guideline",
        excerpt: knowledgeNote.text,
      });
    }

    const availability = await getFireworksAvailability();

    if (availability.mode === "LIVE_FIREWORKS") {
      try {
        const scrubbedQuestion = scrubPiiDeterministic(question).scrubbedText;
        const scrubbedLetter = body.letterText?.trim()
          ? scrubPiiDeterministic(body.letterText).scrubbedText.slice(0, 1400)
          : "";
        const recentHistory = (body.history ?? []).slice(-4);

        const res = await callFireworksWithFallback({
          tier: "patient",
          temperature: 0.15,
          maxTokens: 450,
          messages: [
            {
              role: "system",
              content: `You are myHealth's grounded MedGemma 2 Patient Assistant.
STRICT SAFETY RULES:
- Answer ONLY using the patient's confirmed Care Plan, medication list, clinic letter, and vitals below.
- NEVER diagnose new conditions, prescribe medicines, or recommend changing doses.
- Reply warmly in ${langMeta.label} in 2–4 concise, clear sentences.
- Explicitly mention which record (Visit Summary, Confirmed Medication List, Clinic Letter, or Home Vitals) backs your answer.
- If the answer is not in their records, say so clearly and advise asking their GP or pharmacist.
- A retrieved medical note is support only. Never change a signed dose from it.`,
            },
            {
              role: "user",
              content: `Confirmed Care Plan:
${JSON.stringify({
  title: pkg.title,
  visitDate: pkg.visitDate,
  clinician: pkg.clinicianName,
  summary: pkg.summaryPlain,
  takeaways: pkg.keyTakeaways,
  medications: pkg.medications.map((m) => ({
    name: `${m.genericName} ${m.strengthMg}${m.strengthUnit} (${m.form})`,
    directions: m.dosageInstructions,
    times: m.scheduleTimes,
    warnings: m.warnings,
  })),
  redFlags: pkg.redFlags,
})}
${scrubbedLetter ? `\nClinic Letter:\n${scrubbedLetter}` : ""}
${body.vitals ? `\nHome Vitals: ${JSON.stringify(body.vitals.metrics)} (${vitalsReport?.summary ?? ""})` : ""}
${
  recentHistory.length > 0
    ? `\nRecent Conversation:\n${recentHistory.map((h) => `Patient: ${h.question}\nAssistant: ${h.answer}`).join("\n")}`
    : ""
}

Patient Question: ${scrubbedQuestion}`,
            },
          ],
        });

        const answerText = res.response.choices?.[0]?.message?.content?.trim();
        if (answerText) {
          return NextResponse.json({
            redFlag,
            answer: answerText,
            citations,
            nonDiagnosticBoundaryTriggered: false,
            meta: {
              inferenceSource: res.inferenceSource,
              modelLabel: res.modelLabel,
              latencyMs: Date.now() - started,
              zdrEnforced: true,
            },
          });
        }
      } catch (err) {
        console.warn("[myHealth] Fireworks Q&A fallback triggered:", err);
      }
    }

    // Grounded Deterministic Fallback over actual patient records
    const qLower = question.toLowerCase();
    let answer = "";

    const matchedMed = pkg.medications.find(
      (m) =>
        qLower.includes(m.genericName.toLowerCase()) ||
        m.brandNames.some((b) => qLower.includes(b.toLowerCase()))
    );

    if (/\b(ibuprofen|nurofen|naproxen|painkiller|otc|advil|st john)\b/i.test(qLower)) {
      const hasRiskMed = pkg.medications.find((m) =>
        /apixaban|rivaroxaban|warfarin|ramipril|lisinopril|dapagliflozin/i.test(m.genericName)
      );
      answer = hasRiskMed
        ? `Based on your Confirmed Medication List (${hasRiskMed.genericName} ${hasRiskMed.strengthMg}${hasRiskMed.strengthUnit}), you should avoid over-the-counter NSAIDs like ibuprofen/Nurofen or naproxen because of bleeding and kidney strain risks. Please use the Pharmacy Shield or ask your pharmacist for a safer option.`
        : "Your Visit Summary does not list specific OTC restrictions, but please scan any over-the-counter medicine in the Pharmacy Shield or confirm with your pharmacist first.";
    } else if (matchedMed) {
      answer = `According to your Confirmed Medication List (${pkg.visitDate}), ${matchedMed.genericName} ${matchedMed.strengthMg}${matchedMed.strengthUnit} (${matchedMed.form}) instructions are: "${matchedMed.dosageInstructions}" Scheduled times: ${matchedMed.scheduleTimes.join(" and ")}.${
        matchedMed.warnings[0] ? ` Safety note: ${matchedMed.warnings[0]}` : ""
      }`;
    } else if (/\b(blood pressure|bp|heart rate|pulse|vitals|oxygen|spo2|glucose|sugar)\b/i.test(qLower) && body.vitals) {
      answer = `From your Home Vitals snapshot: blood pressure averages ${body.vitals.metrics.avgSystolicMmHg ?? "—"}/${body.vitals.metrics.avgDiastolicMmHg ?? "—"} mmHg, resting heart rate ${body.vitals.metrics.restingHeartRateBpm ?? "—"} bpm, and SpO2 ${body.vitals.metrics.minSpo2Pct ?? "—"}%. ${vitalsReport?.summary ?? ""} Share any ongoing changes with ${pkg.clinicianName}.`;
    } else if (/\b(blood test|follow|next|when|test|u&e|hba1c)\b/i.test(qLower)) {
      answer = `From your Visit Summary (${pkg.visitDate}): ${pkg.keyTakeaways.join(" ")} If you haven't booked your follow-up yet, contact ${pkg.clinicName}.`;
    } else {
      answer = `Based on your Visit Summary from ${pkg.visitDate} with ${pkg.clinicianName}: ${pkg.summaryPlain} If your question goes beyond what was documented at that visit, please check with your clinic or pharmacist.`;
    }

    if (knowledgeNote) {
      answer += ` Related note (${knowledgeNote.title}): ${knowledgeNote.text}`;
    }

    return NextResponse.json({
      redFlag,
      answer,
      citations,
      nonDiagnosticBoundaryTriggered: false,
      meta: {
        inferenceSource: "LOCAL_CLINICAL_ENGINE",
        modelLabel:
          knowledgeNote?.method === "embeddinggemma-biomed"
            ? "EmbeddingGemma for Biomedicine"
            : "Grounded Care Plan Responder",
        latencyMs: Date.now() - started,
        zdrEnforced: true,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Q&A failed" },
      { status: 500 }
    );
  }
}
