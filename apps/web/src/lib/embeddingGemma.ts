import { BIOMED_PASSAGES, passageDocument, questionPrompt, type BiomedPassage } from "@/lib/biomedPassages";

const MODEL_ID = "google/embeddinggemma-biomed";

export interface BiomedHit extends BiomedPassage {
  score: number;
  method: "embeddinggemma-biomed" | "keyword";
}

function tokens(value: string): string[] {
  return value
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 2);
}

function keywordScore(question: string, passage: BiomedPassage): number {
  const query = new Set(tokens(question));
  if (query.size === 0) return 0;
  const doc = tokens(`${passage.title} ${passage.text}`);
  let hits = 0;
  for (const word of doc) if (query.has(word)) hits += 1;
  return hits / query.size;
}

export function rankByKeyword(question: string, limit = 2): BiomedHit[] {
  return BIOMED_PASSAGES.map((passage) => ({
    ...passage,
    score: keywordScore(question, passage),
    method: "keyword" as const,
  }))
    .filter((hit) => hit.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

function cosine(a: number[], b: number[]): number {
  const n = Math.min(a.length, b.length);
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < n; i += 1) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  if (na === 0 || nb === 0) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

function asVector(value: unknown): number[] | null {
  if (!Array.isArray(value)) return null;
  if (value.every((item) => typeof item === "number")) return value as number[];
  if (value.length === 1) return asVector(value[0]);
  const flat = value.find((item) => Array.isArray(item) && typeof item[0] === "number");
  return flat ? (flat as number[]) : null;
}

async function embedBatch(texts: string[]): Promise<number[][] | null> {
  const token = process.env.HF_TOKEN?.trim();
  if (!token) return null;
  const endpoint =
    process.env.EMBEDDINGGEMMA_URL?.trim() ||
    `https://router.huggingface.co/hf-inference/models/${MODEL_ID}/pipeline/feature-extraction`;
  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ inputs: texts, parameters: { truncate: true } }),
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) return null;
    const payload = (await res.json()) as unknown;
    if (!Array.isArray(payload)) return null;
    const vectors = payload.map((row) => asVector(row));
    if (vectors.some((row) => !row || row.length < 8)) return null;
    return vectors as number[][];
  } catch {
    return null;
  }
}

/** Rank medical notes with EmbeddingGemma for Biomedicine, then keyword overlap. */
export async function retrieveBiomedKnowledge(question: string, limit = 2): Promise<BiomedHit[]> {
  const query = question.trim();
  if (query.length < 3) return [];
  const documents = BIOMED_PASSAGES.map(passageDocument);
  const vectors = await embedBatch([questionPrompt(query), ...documents]);
  if (vectors && vectors.length === documents.length + 1) {
    const ranked = BIOMED_PASSAGES.map((passage, index) => ({
      ...passage,
      score: cosine(vectors[0], vectors[index + 1]),
      method: "embeddinggemma-biomed" as const,
    }))
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);
    if (ranked[0] && ranked[0].score >= 0.2) return ranked;
  }
  return rankByKeyword(query, limit);
}
