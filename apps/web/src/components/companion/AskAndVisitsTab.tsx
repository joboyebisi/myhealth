"use client";

import { useState } from "react";
import {
  SUPPORTED_LANGUAGES,
  type CarePackage,
  type ClinicalTermExplanation,
  type InferenceMeta,
  type PatientRecord,
  type RedFlagAssessment,
  type SourceCitation,
  type SupportedLanguageCode,
} from "@myhealth/clinical-core";
import {
  AlertOctagon,
  BookOpen,
  Check,
  FileText,
  Globe,
  Mic,
  PhoneCall,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
  Volume2,
} from "lucide-react";

interface SimplifyResponse {
  plainSummary: string;
  keyTakeaways: string[];
  translatedSummary: string;
  preVisitQuestions: string[];
  clinicalTerms: ClinicalTermExplanation[];
  citations: SourceCitation[];
  piiRedactedCount: number;
  meta: InferenceMeta;
}

interface QaResponse {
  redFlag: RedFlagAssessment;
  answer: string;
  citations: SourceCitation[];
  nonDiagnosticBoundaryTriggered?: boolean;
  meta: InferenceMeta;
}

export function VisitsLettersTab({
  patient,
  carePackage,
  initialLetter,
  language,
  onLanguageChange,
  onAddPreVisitQuestion,
  onSpeak,
}: {
  patient: PatientRecord;
  carePackage: CarePackage;
  initialLetter: string;
  language: SupportedLanguageCode;
  onLanguageChange: (code: SupportedLanguageCode) => void;
  onAddPreVisitQuestion: (q: string) => void;
  onSpeak: (text: string, lang?: SupportedLanguageCode) => void;
}) {
  const [letterText, setLetterText] = useState(initialLetter);
  const [isSimplifying, setIsSimplifying] = useState(false);
  const [result, setResult] = useState<SimplifyResponse | null>(null);
  const [addedQs, setAddedQs] = useState<Record<string, boolean>>({});

  const langMeta =
    SUPPORTED_LANGUAGES.find((l) => l.code === language) ?? SUPPORTED_LANGUAGES[0];

  const handleSimplify = async () => {
    if (!letterText.trim()) return;
    setIsSimplifying(true);
    try {
      const res = await fetch("/api/ai/simplify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          letterText,
          targetLanguage: language,
          patientNames: [patient.fullName],
          vitals: patient.vitals,
        }),
      });
      const data = (await res.json()) as SimplifyResponse & { error?: string };
      if (!data.error) setResult(data);
    } finally {
      setIsSimplifying(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Latest Confirmed Visit Card */}
      <section className="rounded-2xl border border-[var(--mh-border)] bg-white p-5 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="rounded-full bg-[var(--mh-tint)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--mh-primary)]">
              Clinician-Verified · {carePackage.visitDate}
            </span>
            <h2 className="mt-1.5 text-lg font-bold text-[var(--mh-ink)]">{carePackage.title}</h2>
            <p className="text-xs text-[var(--mh-muted)]">
              {carePackage.clinicianName} · {carePackage.clinicName}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onSpeak(carePackage.summaryPlain, "en")}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--mh-border)] bg-[var(--mh-canvas)] px-3.5 py-2 text-xs font-bold text-[var(--mh-ink)] hover:border-[var(--mh-primary)]"
          >
            <Volume2 className="h-4 w-4 text-[var(--mh-primary)]" />
            <span>Read Summary</span>
          </button>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-[var(--mh-ink)]">
          {carePackage.summaryPlain}
        </p>
      </section>

      {/* Clinic Letter Simplifier & 7-Language Translator */}
      <section className="rounded-2xl border border-[var(--mh-border)] bg-white p-5 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 text-base font-bold text-[var(--mh-ink)]">
              <FileText className="h-4 w-4 text-[var(--mh-primary)]" />
              <span>Clinic Letter &amp; Lab Report Simplifier</span>
            </h3>
            <p className="text-xs text-[var(--mh-muted)]">
              Paste any hospital letter or lab result. Personal identifiers scrub automatically before
              MedGemma 2 explains every term in plain language.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Globe className="h-4 w-4 text-[var(--mh-primary)]" />
            <select
              value={language}
              onChange={(e) => onLanguageChange(e.target.value as SupportedLanguageCode)}
              aria-label="Choose explanation language"
              className="rounded-xl border border-[var(--mh-border)] bg-[var(--mh-canvas)] px-3 py-2 text-xs font-bold text-[var(--mh-ink)] outline-none focus:border-[var(--mh-primary)]"
            >
              {SUPPORTED_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.nativeLabel} ({l.label})
                </option>
              ))}
            </select>
          </div>
        </div>

        <textarea
          rows={5}
          value={letterText}
          onChange={(e) => setLetterText(e.target.value)}
          placeholder="Paste a hospital clinic letter or lab report..."
          className="mt-3 w-full rounded-xl border border-[var(--mh-border)] bg-[var(--mh-canvas)]/50 p-3.5 text-sm leading-relaxed outline-none focus:border-[var(--mh-primary)] focus:bg-white"
        />

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setLetterText(initialLetter)}
            className="text-xs font-semibold text-[var(--mh-primary)] hover:underline"
          >
            Load sample clinic letter
          </button>
          <button
            type="button"
            disabled={isSimplifying || !letterText.trim()}
            onClick={handleSimplify}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[var(--mh-primary)] px-5 py-2 text-sm font-bold text-white hover:bg-[var(--mh-primary-hover)] disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4" />
            <span>
              {isSimplifying ? "Simplifying..." : `Explain Simply in ${langMeta.nativeLabel}`}
            </span>
          </button>
        </div>

        {result && (
          <div className="mt-5 space-y-4 border-t border-[var(--mh-border)] pt-5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--mh-muted)]">
              <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700">
                <ShieldCheck className="h-4 w-4" />
                {result.piiRedactedCount} personal identifiers stripped · {result.meta.modelLabel}
              </span>
              <button
                type="button"
                onClick={() => onSpeak(result.translatedSummary, language)}
                className="inline-flex items-center gap-1 font-bold text-[var(--mh-primary)] hover:underline"
              >
                <Volume2 className="h-3.5 w-3.5" />
                Listen in {langMeta.nativeLabel}
              </button>
            </div>

            <div
              dir={langMeta.dir}
              className="rounded-2xl bg-[var(--mh-tint)]/65 p-4 text-sm leading-relaxed text-[var(--mh-ink)]"
            >
              <p className="text-[11px] font-bold uppercase tracking-wide text-[var(--mh-primary)]">
                Plain-Language Explanation ({langMeta.nativeLabel})
              </p>
              <p className="mt-1.5 whitespace-pre-wrap">{result.translatedSummary}</p>
            </div>

            {result.clinicalTerms.length > 0 && (
              <div>
                <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[var(--mh-muted)]">
                  <BookOpen className="h-4 w-4 text-[var(--mh-primary)]" />
                  <span>Medical Words Explained</span>
                </h4>
                <div className="mt-2 grid gap-2.5 sm:grid-cols-2">
                  {result.clinicalTerms.map((term) => (
                    <div
                      key={term.clinicalTerm}
                      className="rounded-xl border border-[var(--mh-border)] bg-[var(--mh-canvas)]/60 p-3 text-xs"
                    >
                      <p className="font-bold text-[var(--mh-primary)]">{term.clinicalTerm}</p>
                      <p className="mt-1 leading-relaxed text-[var(--mh-ink)]">
                        {term.plainMeaning}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {result.preVisitQuestions.length > 0 && (
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wide text-[var(--mh-muted)]">
                  Suggested Questions for Your Next Appointment
                </h4>
                <div className="mt-2 space-y-2">
                  {result.preVisitQuestions.map((q) => (
                    <div
                      key={q}
                      className="flex items-center justify-between gap-3 rounded-xl border border-[var(--mh-border)] bg-white p-3 text-xs"
                    >
                      <span className="font-medium text-[var(--mh-ink)]">{q}</span>
                      <button
                        type="button"
                        onClick={() => {
                          onAddPreVisitQuestion(q);
                          setAddedQs((prev) => ({ ...prev, [q]: true }));
                        }}
                        className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold ${
                          addedQs[q]
                            ? "bg-emerald-600 text-white"
                            : "bg-[var(--mh-tint)] text-[var(--mh-primary)] hover:bg-teal-100"
                        }`}
                      >
                        {addedQs[q] ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                        {addedQs[q] ? "Sent to Doctor" : "Add to Brief"}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

export function AskMyHealthTab({
  patient,
  carePackage,
  letterText,
  language,
  onSpeak,
}: {
  patient: PatientRecord;
  carePackage: CarePackage;
  letterText: string;
  language: SupportedLanguageCode;
  onSpeak: (text: string, lang?: SupportedLanguageCode) => void;
}) {
  const [question, setQuestion] = useState("");
  const [isAsking, setIsAsking] = useState(false);
  const [thread, setThread] = useState<Array<{ id: string; q: string; res: QaResponse }>>([]);

  const submitQuestion = async (overrideQ?: string) => {
    const q = (overrideQ ?? question).trim();
    if (!q) return;
    setIsAsking(true);
    setQuestion("");

    try {
      const response = await fetch("/api/ai/qa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: q,
          carePackage,
          targetLanguage: language,
          letterText,
          vitals: patient.vitals,
          history: thread.slice(-4).map((t) => ({ question: t.q, answer: t.res.answer })),
        }),
      });
      const data = (await response.json()) as QaResponse & { error?: string };
      if (!data.error) {
        setThread((prev) => [...prev, { id: `qa-${Date.now()}`, q, res: data }]);
      }
    } finally {
      setIsAsking(false);
    }
  };

  const startVoiceInput = () => {
    const w = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        onresult: (ev: { results: { 0: { 0: { transcript: string } } } }) => void;
        start: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        onresult: (ev: { results: { 0: { 0: { transcript: string } } } }) => void;
        start: () => void;
      };
    };
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Ctor) return;
    const rec = new Ctor();
    rec.lang = "en-GB";
    rec.onresult = (ev) => {
      const spoken = ev.results[0][0].transcript;
      setQuestion(spoken);
    };
    rec.start();
  };

  const starterPrompts = [
    "Can I take Nurofen or ibuprofen for pain with my current tablets?",
    "When should I take my medicines today and are there warnings?",
    "What did my doctor say about my next blood test?",
    "I have crushing chest pain spreading to my jaw",
  ];

  return (
    <section className="rounded-2xl border border-[var(--mh-border)] bg-white p-5 shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-[var(--mh-ink)]">
            Ask myHealth — Grounded in Your Care Plan
          </h2>
          <p className="text-xs text-[var(--mh-muted)]">
            Powered by MedGemma 2 with strict non-diagnostic guardrails and instant 999 / 911 / 111
            emergency protection.
          </p>
        </div>
      </div>

      {/* Starter Prompt Pills */}
      <div className="mt-4 flex flex-wrap gap-2">
        {starterPrompts.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => submitQuestion(p)}
            className="rounded-xl border border-[var(--mh-border)] bg-[var(--mh-canvas)] px-3 py-2 text-left text-xs font-semibold text-[var(--mh-ink)] transition-colors hover:border-[var(--mh-primary)] hover:bg-[var(--mh-tint)]"
          >
            {p}
          </button>
        ))}
      </div>

      {/* Conversation Thread */}
      <div className="mt-5 space-y-4">
        {thread.length === 0 && (
          <div className="rounded-2xl border border-dashed border-[var(--mh-border)] bg-[var(--mh-canvas)]/45 p-6 text-center text-xs text-[var(--mh-muted)]">
            Ask anything about your confirmed visit summary, medicines, or home vitals — every
            answer cites the exact record it came from.
          </div>
        )}

        {thread.map(({ id, q, res }) => {
          const isEmergency = res.redFlag.level === "EMERGENCY_999";
          const isUrgent = res.redFlag.level === "URGENT_111";
          return (
            <div key={id} className="space-y-2.5">
              <div className="flex justify-end">
                <div className="max-w-xl rounded-2xl rounded-tr-sm bg-[var(--mh-primary)] px-4 py-2.5 text-sm font-medium text-white">
                  {q}
                </div>
              </div>

              <div
                className={`rounded-2xl rounded-tl-sm border p-4 ${
                  isEmergency
                    ? "border-rose-400 bg-rose-50 text-rose-950"
                    : isUrgent
                    ? "border-amber-300 bg-amber-50 text-amber-950"
                    : "border-[var(--mh-border)] bg-[var(--mh-canvas)]/70 text-[var(--mh-ink)]"
                }`}
              >
                {(isEmergency || isUrgent) && (
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-rose-700">
                      <AlertOctagon className="h-4 w-4" />
                      {res.redFlag.headline}
                    </span>
                    <a
                      href={`tel:${isEmergency ? "999" : "111"}`}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-rose-700 px-3.5 py-1.5 text-xs font-bold text-white"
                    >
                      <PhoneCall className="h-3.5 w-3.5" />
                      Call {res.redFlag.callNumber} Now
                    </a>
                  </div>
                )}

                <p className="text-sm leading-relaxed">{res.answer}</p>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-black/5 pt-2.5">
                  <div className="flex flex-wrap gap-1.5">
                    {res.citations.map((c, idx) => (
                      <span
                        key={idx}
                        className="rounded-full bg-white px-2.5 py-0.5 text-[10px] font-semibold text-[var(--mh-muted)] shadow-2xs"
                      >
                        {c.label}
                      </span>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => onSpeak(res.answer, language)}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[var(--mh-primary)] hover:underline"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                    Listen
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Input Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submitQuestion();
        }}
        className="mt-5 flex items-center gap-2"
      >
        <button
          type="button"
          onClick={startVoiceInput}
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--mh-border)] bg-[var(--mh-canvas)] text-[var(--mh-ink)] hover:border-[var(--mh-primary)] hover:text-[var(--mh-primary)]"
          title="Speak your question"
          aria-label="Speak your question"
        >
          <Mic className="h-5 w-5" />
        </button>
        <input
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask about your medicines, visit instructions, or vitals..."
          className="h-11 flex-1 rounded-xl border border-[var(--mh-border)] bg-[var(--mh-canvas)]/50 px-4 text-sm outline-none focus:border-[var(--mh-primary)] focus:bg-white"
        />
        <button
          type="submit"
          disabled={isAsking || !question.trim()}
          className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-[var(--mh-primary)] px-5 text-sm font-bold text-white hover:bg-[var(--mh-primary-hover)] disabled:opacity-50"
        >
          <Send className="h-4 w-4" />
          <span>{isAsking ? "Checking..." : "Ask"}</span>
        </button>
      </form>
    </section>
  );
}
