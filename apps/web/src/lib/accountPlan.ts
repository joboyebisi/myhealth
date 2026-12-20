import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseKnowledgeRecord, type KnowledgeRecord } from "@/lib/knowledgeRecord";

export interface AccountPlan {
  uid: string;
  name: string;
  record: KnowledgeRecord;
  updatedAt: string;
}

const UID = /^[A-Za-z0-9]{8,128}$/;

function accountPath(uid: string): string {
  if (!UID.test(uid)) throw new Error("Unknown account");
  return path.join(process.cwd(), "data", "accounts", `${uid}.json`);
}

function supabaseConfigured(): boolean {
  return Boolean(process.env.SUPABASE_URL?.trim() && process.env.SUPABASE_SERVICE_ROLE_KEY?.trim());
}

async function supabaseFetch(uid: string, init?: RequestInit): Promise<Response> {
  const base = process.env.SUPABASE_URL!.replace(/\/$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  return fetch(`${base}/rest/v1/patient_records?firebase_uid=eq.${encodeURIComponent(uid)}`, {
    ...init,
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
    signal: AbortSignal.timeout(12_000),
  });
}

export async function readAccountPlan(uid: string): Promise<AccountPlan | null> {
  if (supabaseConfigured()) {
    try {
      const res = await supabaseFetch(uid, { headers: { Accept: "application/json" } });
      if (res.ok) {
        const rows = (await res.json()) as Array<{
          firebase_uid: string;
          display_name: string;
          record: KnowledgeRecord;
          updated_at: string;
        }>;
        const row = rows[0];
        if (row?.record) {
          return {
            uid: row.firebase_uid,
            name: row.display_name,
            record: parseKnowledgeRecord(row.record),
            updatedAt: row.updated_at,
          };
        }
      }
    } catch {
      /* local file remains the fallback */
    }
  }
  try {
    const raw = await readFile(accountPath(uid), "utf8");
    const parsed = JSON.parse(raw) as AccountPlan;
    return { ...parsed, record: parseKnowledgeRecord(parsed.record) };
  } catch {
    return null;
  }
}

export async function saveAccountPlan(plan: AccountPlan): Promise<AccountPlan> {
  const saved = { ...plan, updatedAt: new Date().toISOString() };
  if (supabaseConfigured()) {
    const base = process.env.SUPABASE_URL!.replace(/\/$/, "");
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
    const res = await fetch(`${base}/rest/v1/patient_records?on_conflict=firebase_uid`, {
      method: "POST",
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        Prefer: "resolution=merge-duplicates,return=minimal",
      },
      body: JSON.stringify({
        firebase_uid: saved.uid,
        display_name: saved.name,
        record: saved.record,
        updated_at: saved.updatedAt,
      }),
      signal: AbortSignal.timeout(12_000),
    });
    if (!res.ok) {
      const detail = await res.text();
      throw new Error(detail.slice(0, 180) || "Could not save to Supabase");
    }
    return saved;
  }
  const target = accountPath(saved.uid);
  await mkdir(path.dirname(target), { recursive: true });
  const temp = `${target}.${process.pid}.tmp`;
  await writeFile(temp, JSON.stringify(saved, null, 2), "utf8");
  await rename(temp, target);
  return saved;
}
