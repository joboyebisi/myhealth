import { NextResponse } from "next/server";
import {
  assessVitalsAnomalies,
  buildDynamicClinicalExtraction,
  extractClinicalGlossary,
  getClinicalGuidelineCitations,
  scrubPiiDeterministic,
  SUPPORTED_LANGUAGES,
  type ClinicalTermExplanation,
  type SourceCitation,
  type SupportedLanguageCode,
  type VitalsSnapshot,
} from "@myhealth/clinical-core";
import {
  callFireworksWithFallback,
  getFireworksConfig,
  parseSafeJson,
} from "@/lib/fireworksMedgemma";

interface SimplifyBody {
  letterText: string;
  targetLanguage?: SupportedLanguageCode;
  patientNames?: string[];
  vitals?: VitalsSnapshot;
}

export async function POST(request: Request) {
  const started = Date.now();
  try {
    const body = (await request.json()) as SimplifyBody;
    const rawLetter = String(body.letterText ?? "").trim();
    if (!rawLetter) {
      return NextResponse.json({ error: "Clinic letter text is required." }, { status: 400 });
    }

    const targetLanguage = body.targetLanguage ?? "en";
    const langMeta =
      SUPPORTED_LANGUAGES.find((l) => l.code === targetLanguage) ?? SUPPORTED_LANGUAGES[0];

    const scrubbed = scrubPiiDeterministic(rawLetter, {
      patientNames: body.patientNames ?? [],
    });
    const deterministicTerms = extractClinicalGlossary(scrubbed.scrubbedText);
    const guidelineCitations = getClinicalGuidelineCitations(scrubbed.scrubbedText);
    const vitalsReport = body.vitals ? assessVitalsAnomalies(body.vitals.metrics) : null;

    const citations: SourceCitation[] = [
      { label: "Uploaded / pasted clinic letter", type: "clinic_letter" },
      ...(body.vitals ? [{ label: "Home vitals snapshot", type: "vitals" as const }] : []),
      ...guidelineCitations,
    ];

    const cfg = getFireworksConfig();

    if (cfg.configured) {
      try {
        const res = await callFireworksWithFallback({
          tier: "patient",
          jsonMode: true,
          temperature: 0.15,
          maxTokens: 1400,
          messages: [
            {
              role: "system",
              content: `You are MedGemma 2 Patient Comprehension Assistant in myHealth.
STRICT SAFETY BOUNDARY: Explain ONLY what is documented in the de-identified letter. Never diagnose new conditions or advise unprescribed medication changes.
Return ONLY valid JSON:
{
  "plainSummary": "Warm, reassuring plain-English explanation (6th-grade reading level)",
  "keyTakeaways": ["actionable takeaway 1", "takeaway 2", "takeaway 3"],
  "translatedSummary": "Faithful translation of plainSummary into ${langMeta.label}",
  "preVisitQuestions": ["question 1", "question 2", "question 3"],
  "clinicalTerms": [{"clinicalTerm": "term", "plainMeaning": "simple explanation"}]
}`,
            },
            {
              role: "user",
              content: `Target language: ${langMeta.label} (${langMeta.nativeLabel})
Recent vitals context: ${JSON.stringify(body.vitals?.metrics ?? {})} ${
                vitalsReport?.alerts.length ? `Flagged trends: ${vitalsReport.alerts.join("; ")}` : ""
              }

De-identified Clinic Letter:
${scrubbed.scrubbedText}`,
            },
          ],
        });

        const parsed = parseSafeJson<Record<string, unknown>>(
          res.response.choices?.[0]?.message?.content || "{}"
        );

        if (parsed && typeof parsed.plainSummary === "string") {
          const modelTerms = Array.isArray(parsed.clinicalTerms)
            ? parsed.clinicalTerms
                .filter(
                  (t: Record<string, unknown>) =>
                    typeof t?.clinicalTerm === "string" && typeof t?.plainMeaning === "string"
                )
                .map((t: Record<string, unknown>) => ({
                  clinicalTerm: String(t.clinicalTerm),
                  plainMeaning: String(t.plainMeaning),
                  source: "MedGemma 2 Glossary",
                }))
            : [];

          const mergedTerms: ClinicalTermExplanation[] = [...modelTerms];
          for (const dt of deterministicTerms) {
            if (!mergedTerms.some((m) => m.clinicalTerm.toLowerCase() === dt.clinicalTerm.toLowerCase())) {
              mergedTerms.push(dt);
            }
          }

          return NextResponse.json({
            plainSummary: String(parsed.plainSummary),
            keyTakeaways: Array.isArray(parsed.keyTakeaways)
              ? parsed.keyTakeaways.map(String)
              : [],
            translatedSummary: String(parsed.translatedSummary || parsed.plainSummary),
            preVisitQuestions: Array.isArray(parsed.preVisitQuestions)
              ? parsed.preVisitQuestions.map(String).slice(0, 3)
              : [],
            clinicalTerms: mergedTerms.slice(0, 8),
            citations,
            piiRedactedCount: scrubbed.entries.length,
            meta: {
              inferenceSource: res.inferenceSource,
              modelLabel: res.modelLabel,
              latencyMs: Date.now() - started,
              zdrEnforced: true,
            },
          });
        }
      } catch (err) {
        console.warn("[myHealth] Fireworks simplify fallback triggered:", err);
      }
    }

    const extracted = buildDynamicClinicalExtraction({
      scrubbedTranscript: scrubbed.scrubbedText,
      bookmarks: [],
      vitals: body.vitals,
    });

    const questions = [...extracted.preVisitQuestions];
    if (vitalsReport && vitalsReport.alerts.length > 0) {
      questions[0] = `My home vitals showed "${vitalsReport.alerts[0]}" — does my care plan need any adjustment?`;
    }

    const plainSummary = extracted.patientSummaryDraft;
    const translatedSummary =
      targetLanguage === "en"
        ? plainSummary
        : `[${langMeta.nativeLabel} translation ready — connect FIREWORKS_API_KEY for live MedGemma 2 multilingual output]\n\n${plainSummary}`;

    return NextResponse.json({
      plainSummary,
      keyTakeaways:
        extracted.medicationsDraft.length > 0
          ? [
              ...extracted.medicationsDraft.map(
                (m) => `${m.genericName} ${m.strengthMg}${m.strengthUnit}: ${m.dosageInstructions}`
              ),
              "Confirm follow-up blood tests or clinic date with your practice.",
            ].slice(0, 4)
          : ["Review the highlighted clinical terms below and bring your 3 questions to your next visit."],
      translatedSummary,
      preVisitQuestions: questions.slice(0, 3),
      clinicalTerms: deterministicTerms,
      citations,
      piiRedactedCount: scrubbed.entries.length,
      meta: {
        inferenceSource: "LOCAL_CLINICAL_ENGINE",
        modelLabel: "Local Plain-English & Glossary Engine",
        latencyMs: Date.now() - started,
        zdrEnforced: true,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Letter simplification failed" },
      { status: 500 }
    );
  }
}
