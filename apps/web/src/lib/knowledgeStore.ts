import { mkdir, readFile, readdir, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  isPatientId,
  parseKnowledgeRecord,
  type KnowledgeRecord,
} from "@/lib/knowledgeRecord";

/**
 * Local signed-visit store. Other screens read it over /api/knowledge.
 * Firebase is a later option once a HIPAA agreement covers the audio and notes.
 */
function storeDir(): string {
  return path.join(process.cwd(), "data", "knowledge");
}

function recordPath(patientId: string): string {
  if (!isPatientId(patientId)) throw new Error("Unknown patient id");
  return path.join(storeDir(), `${patientId}.json`);
}

export async function saveKnowledgeRecord(record: KnowledgeRecord): Promise<KnowledgeRecord> {
  const dir = storeDir();
  await mkdir(dir, { recursive: true });
  const target = recordPath(record.patientId);
  const temp = `${target}.${process.pid}.tmp`;
  await writeFile(temp, JSON.stringify(record, null, 2), "utf8");
  await rename(temp, target);
  return record;
}

export async function readKnowledgeRecord(patientId: string): Promise<KnowledgeRecord | null> {
  try {
    const raw = await readFile(recordPath(patientId), "utf8");
    return parseKnowledgeRecord(JSON.parse(raw));
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT") return null;
    if (error instanceof Error && error.message === "Unknown patient id") throw error;
    return null;
  }
}

export async function listKnowledgeRecords(): Promise<
  Array<{ patientId: string; patientName: string; title: string; updatedAt: string }>
> {
  try {
    const names = await readdir(storeDir());
    const rows = await Promise.all(
      names
        .filter((name) => name.endsWith(".json"))
        .map(async (name) => readKnowledgeRecord(name.replace(/\.json$/, "")))
    );
    return rows
      .filter((row): row is KnowledgeRecord => Boolean(row))
      .map((row) => ({
        patientId: row.patientId,
        patientName: row.patientName,
        title: row.plan.title,
        updatedAt: row.updatedAt,
      }));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
}
