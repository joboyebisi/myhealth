/** Short original notes. Retrieval uses EmbeddingGemma for Biomedicine when it is reachable. */
export interface BiomedPassage {
  id: string;
  title: string;
  text: string;
}

export const BIOMED_PASSAGES: BiomedPassage[] = [
  {
    id: "nsaid-anticoagulant",
    title: "Pain tablets with a blood thinner",
    text: "If the signed plan includes apixaban, rivaroxaban, or warfarin, do not add ibuprofen, Nurofen, naproxen, or other anti-inflammatory pain tablets. They raise the chance of bleeding. Ask a pharmacist about paracetamol instead. This does not change the signed dose.",
  },
  {
    id: "ace-kidney",
    title: "Blood pressure tablets and kidneys",
    text: "Ramipril and similar blood pressure tablets need a kidney blood test after a change and during illness. If there is severe vomiting, diarrhoea, or dehydration, skip the tablet and call the clinic. Do not add ibuprofen during that illness.",
  },
  {
    id: "apixaban-timing",
    title: "Twice-daily blood thinner",
    text: "Apixaban is usually one dose in the morning and one in the evening, about twelve hours apart. If a dose was just taken, do not take another one to catch up. Call the clinic or NHS 111 if you are unsure which dose is next.",
  },
  {
    id: "emergency",
    title: "When to call for help",
    text: "Chest pain, sudden weakness, severe breathlessness, fainting, or swelling of the face or throat needs emergency help on 999 or 911. Do not wait for a reply in the app.",
  },
  {
    id: "home-bp",
    title: "Home blood pressure",
    text: "Repeat a single high reading after sitting quietly for a few minutes, then share the average with the clinic. A high reading together with chest pain or breathlessness is an emergency.",
  },
  {
    id: "box-check",
    title: "Checking a medicine box",
    text: "Match the name and the strength printed on the box to the signed plan before taking a dose. A familiar brand can contain a different drug. If the box is an anti-inflammatory and the plan includes a blood thinner, do not take it.",
  },
];

export function passageDocument(passage: BiomedPassage): string {
  return `title: ${passage.title} | text: ${passage.text}`;
}

export function questionPrompt(question: string): string {
  return `task: question answering | query: ${question.replace(/\s+/g, " ").trim()}`;
}
