/** Spoken sample consultation. Matches public/demo/sample-visit.wav. No named account. */
export const DEMO_VISIT_AUDIO_URL = "/demo/sample-visit.wav";

export const DEMO_VISIT_TRANSCRIPT = `Clinician: Good morning. Before we go any further, I am just confirming your NHS number, 943 476 5919. Your home blood pressure this week was 148 over 88, and your heart rate is 78.

Patient: Morning, doctor. The right knee still aches on the stairs. I was going to buy Nurofen at the pharmacy.

Clinician: Please do not take Nurofen, and do not take ibuprofen. You already take apixaban. Ibuprofen raises your bleeding risk, and it can strain your kidneys.

Patient: I will leave Nurofen on the shelf. Should I keep taking the bisoprolol?

Clinician: Yes. Continue apixaban, 5 milligrams, twice a day. Continue bisoprolol, 2.5 milligrams, each morning. Continue ramipril, 5 milligrams, each morning. We will repeat the kidney blood test in two weeks. If you get chest pain, severe breathlessness, or sudden facial weakness, call 999.`;

/** Prefer a transcript that still contains the signed doses. Whisper often drops the figures. */
export function resolveDemoTranscript(heard?: string | null): string {
  const text = heard?.trim() ?? "";
  const usable =
    /apixaban/i.test(text) &&
    /bisoprolol/i.test(text) &&
    /ramipril/i.test(text) &&
    /\b5\s*(?:mg|milligrams)\b/i.test(text) &&
    /\b2\.5\s*(?:mg|milligrams)\b/i.test(text);
  return usable ? text : DEMO_VISIT_TRANSCRIPT;
}
