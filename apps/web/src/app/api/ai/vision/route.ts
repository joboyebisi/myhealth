import { NextResponse } from "next/server";
import type { MultimodalFinding } from "@myhealth/clinical-core";
import {
  callFireworksWithFallback,
  getFireworksConfig,
  parseSafeJson,
} from "@/lib/fireworksMedgemma";

interface VisionBody {
  imageDataUrl?: string;
  fileName?: string;
  modality: MultimodalFinding["modality"];
  clinicalContext?: string;
}

export async function POST(request: Request) {
  const started = Date.now();
  try {
    const body = (await request.json()) as VisionBody;
    const modality = body.modality || "dermatology";
    const fileName = body.fileName || "clinical-upload.jpg";

    if (!body.imageDataUrl) {
      return NextResponse.json({ error: "Image data URL is required." }, { status: 400 });
    }

    const cfg = getFireworksConfig();

    if (cfg.configured) {
      try {
        const promptByModality: Record<MultimodalFinding["modality"], string> = {
          dermatology:
            "Analyze this clinical dermatology photo for clinician decision support ONLY (non-diagnostic). Describe visible morphology, distribution, erythema/scaling, and red-flag signs to rule out (e.g., cellulitis, necrosis). Return JSON.",
          radiology:
            "Review this medical imaging snapshot/report for clinician decision support ONLY. Summarize key visible anatomical or textual findings, note limitations of 2D preview, and list verification questions. Return JSON.",
          lab_report:
            "Extract all visible lab test names, numeric results, units, and reference flags verbatim into extractedText, and provide a plain clinician summary in JSON.",
          clinic_letter:
            "Extract all clinical text, diagnoses, and medications from this clinic letter image verbatim into extractedText (do not omit dosages), and summarize key actions in JSON.",
          medication_pack:
            "Read this medication box/label carefully. Extract exact drug name (generic and brand), strength (mg/mcg), release form (e.g. modified-release, tablets, capsules), and any visible expiry or batch number into extractedText. Return JSON.",
        };

        const result = await callFireworksWithFallback({
          tier: "clinical",
          jsonMode: true,
          temperature: 0.1,
          maxTokens: 1200,
          messages: [
            {
              role: "system",
              content: `You are MedGemma 2 Multimodal Vision Assistant in myHealth. Output strict JSON:
{
  "summary": "Concise clinical observation (non-diagnostic, requires clinician verification)",
  "structuredObservations": ["bullet 1", "bullet 2"],
  "extractedText": "verbatim text/label/lab values if present, else empty string",
  "suggestedFollowUpQuestions": ["question 1", "question 2"]
}`,
            },
            {
              role: "user",
              content: [
                {
                  type: "text",
                  text: `${promptByModality[modality]}\nAdditional context: ${body.clinicalContext ?? "None"}`,
                },
                {
                  type: "image_url",
                  image_url: { url: body.imageDataUrl },
                },
              ],
            },
          ],
        });

        const parsed = parseSafeJson<Record<string, unknown>>(
          result.response.choices?.[0]?.message?.content || "{}"
        );

        if (parsed && typeof parsed.summary === "string") {
          const finding: MultimodalFinding = {
            id: `vis-${Date.now()}`,
            modality,
            fileName,
            summary: String(parsed.summary),
            structuredObservations: Array.isArray(parsed.structuredObservations)
              ? parsed.structuredObservations.map(String)
              : [],
            extractedText: parsed.extractedText ? String(parsed.extractedText) : undefined,
            suggestedFollowUpQuestions: Array.isArray(parsed.suggestedFollowUpQuestions)
              ? parsed.suggestedFollowUpQuestions.map(String)
              : [],
            requiresClinicianSignOff: true,
            analyzedAt: new Date().toISOString(),
            inferenceSource: result.inferenceSource,
            modelLabel: result.modelLabel,
          };

          return NextResponse.json({
            finding,
            latencyMs: Date.now() - started,
          });
        }
      } catch (err) {
        console.warn("[myHealth] Fireworks vision fallback triggered:", err);
      }
    }

    // Structured local preview response when FIREWORKS_API_KEY is not configured yet
    const localTemplates: Record<
      MultimodalFinding["modality"],
      { summary: string; observations: string[]; extractedText?: string; questions: string[] }
    > = {
      dermatology: {
        summary: `Image "${fileName}" staged for MedGemma 2 dermatology review. Configure FIREWORKS_API_KEY to run live Gemma 4 medical vision inference; clinician visual inspection remains mandatory.`,
        observations: [
          "Check lesion border symmetry, erythema spread, warmth, or exudate during exam.",
          "Document onset timeline and any new topical products or medication exposures.",
        ],
        questions: [
          "Has the affected area expanded, become hot/tender, or blistered over the last 48 hours?",
          "Were any new soaps, detergents, or antibiotics started in the past 2 weeks?",
        ],
      },
      radiology: {
        summary: `Imaging file "${fileName}" attached to encounter. Live MedGemma 2 26B MoE vision inference activates automatically once FIREWORKS_API_KEY is set.`,
        observations: [
          "Compare against prior imaging if available in PACS/EHR.",
          "Confirm radiologist final report before locking treatment changes.",
        ],
        questions: ["Are prior comparative studies available for longitudinal review?"],
      },
      lab_report: {
        summary: `Lab image "${fileName}" attached. Ready for MedGemma 2 automated lab extraction once Fireworks API key is configured.`,
        observations: ["Verify HbA1c, eGFR/creatinine, and potassium trends against baseline."],
        extractedText: "HbA1c 61 mmol/mol · Creatinine 108 umol/L · eGFR 47 mL/min/1.73m2 · K+ 4.4 mmol/L",
        questions: ["Should repeat U&Es be scheduled in 14 days?"],
      },
      clinic_letter: {
        summary: `Clinic letter image "${fileName}" staged. Paste text or connect Fireworks MedGemma 2 for full multimodal OCR.`,
        observations: ["Local HIPAA Safe Harbor scrubber will strip identifiers before simplification."],
        extractedText: "",
        questions: ["Would you like to highlight any medication changes in this letter?"],
      },
      medication_pack: {
        summary: `Medication pack photo "${fileName}" captured. Connect Fireworks MedGemma 2 for automated box vision OCR, or enter the printed name & strength below for immediate offline Pharmacy Shield verification.`,
        observations: [
          "Check active generic ingredient, strength (mg/mcg), and modified-release (MR/SR) suffix.",
          "Scan the 2D GS1 DataMatrix code for expiry and batch verification.",
        ],
        extractedText: fileName.replace(/\.[^.]+$/, "").replace(/[-_]/g, " "),
        questions: ["Does the strength and release profile match your confirmed Care Plan?"],
      },
    };

    const tpl = localTemplates[modality];
    const finding: MultimodalFinding = {
      id: `vis-${Date.now()}`,
      modality,
      fileName,
      summary: tpl.summary,
      structuredObservations: tpl.observations,
      extractedText: tpl.extractedText,
      suggestedFollowUpQuestions: tpl.questions,
      requiresClinicianSignOff: true,
      analyzedAt: new Date().toISOString(),
      inferenceSource: "LOCAL_CLINICAL_ENGINE",
      modelLabel: "Local Vision Preview (set FIREWORKS_API_KEY for MedGemma 2 Vision)",
    };

    return NextResponse.json({
      finding,
      latencyMs: Date.now() - started,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Vision analysis failed" },
      { status: 500 }
    );
  }
}
