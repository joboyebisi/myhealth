import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import type { MyHealthState } from "@/lib/myhealthStore";
import { parseKnowledgeRecord, type KnowledgeRecord } from "@/lib/knowledgeRecord";
import { readAccountPlan, saveAccountPlan, type AccountPlan } from "@/lib/accountPlan";

export type AccountRole = "patient" | "clinician";

export interface AccountProfile {
  uid: string;
  email: string;
  displayName: string;
  role: AccountRole;
  updatedAt: string;
}

const UID = /^[A-Za-z0-9]{8,128}$/;

function assertUid(uid: string) {
  if (!UID.test(uid)) throw new Error("Unknown account");
  return uid;
}

function supabaseOn(): boolean {
  return Boolean(process.env.SUPABASE_URL?.trim() && process.env.SUPABASE_SERVICE_ROLE_KEY?.trim());
}

function requireDurableStore() {
  if (!supabaseOn() && process.env.VERCEL) {
    throw new Error("Supabase is required before this app can keep accounts on Vercel.");
  }
}

async function rest(table: string, query: string, init?: RequestInit): Promise<Response> {
  const base = process.env.SUPABASE_URL!.replace(/\/$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  return fetch(`${base}/rest/v1/${table}?${query}`, {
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

function profileFile(uid: string) {
  return path.join(process.cwd(), "data", "profiles", `${assertUid(uid)}.json`);
}

function emailFile(email: string) {
  const safe = Buffer.from(email).toString("base64url");
  return path.join(process.cwd(), "data", "profiles", "email", `${safe}.json`);
}

async function writeJson(file: string, value: unknown) {
  await mkdir(path.dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.tmp`;
  await writeFile(temp, JSON.stringify(value, null, 2), "utf8");
  await rename(temp, file);
}

export async function readProfile(uid: string): Promise<AccountProfile | null> {
  assertUid(uid);
  if (supabaseOn()) {
    const res = await rest("profiles", `firebase_uid=eq.${encodeURIComponent(uid)}&select=*`, {
      headers: { Accept: "application/json" },
    });
    if (!res.ok) throw new Error("Could not read the account profile");
    const rows = (await res.json()) as Array<{
      firebase_uid: string;
      email: string;
      display_name: string;
      role: AccountRole;
      updated_at: string;
    }>;
    const row = rows[0];
    if (!row) return null;
    return {
      uid: row.firebase_uid,
      email: row.email,
      displayName: row.display_name,
      role: row.role,
      updatedAt: row.updated_at,
    };
  }
  requireDurableStore();
  try {
    return JSON.parse(await readFile(profileFile(uid), "utf8")) as AccountProfile;
  } catch {
    return null;
  }
}

export async function createProfile(input: {
  uid: string;
  email: string;
  displayName: string;
  role: AccountRole;
}): Promise<AccountProfile> {
  const existing = await readProfile(input.uid);
  if (existing) return existing;
  const email = input.email.trim().toLowerCase();
  const taken = await profileByEmail(email);
  if (taken && taken.uid !== input.uid) throw new Error("That email already belongs to an account");
  const profile: AccountProfile = {
    uid: assertUid(input.uid),
    email,
    displayName: input.displayName.trim() || email,
    role: input.role === "clinician" ? "clinician" : "patient",
    updatedAt: new Date().toISOString(),
  };
  if (supabaseOn()) {
    const res = await rest("profiles", "", {
      method: "POST",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({
        firebase_uid: profile.uid,
        email: profile.email,
        display_name: profile.displayName,
        role: profile.role,
        updated_at: profile.updatedAt,
      }),
    });
    if (!res.ok) throw new Error("Could not create the account profile");
    return profile;
  }
  requireDurableStore();
  await writeJson(profileFile(profile.uid), profile);
  await writeJson(emailFile(profile.email), { uid: profile.uid });
  return profile;
}

export async function profileByEmail(email: string): Promise<AccountProfile | null> {
  const normalised = email.trim().toLowerCase();
  if (!normalised.includes("@")) return null;
  if (supabaseOn()) {
    const res = await rest("profiles", `email=eq.${encodeURIComponent(normalised)}&select=*`, {
      headers: { Accept: "application/json" },
    });
    if (!res.ok) throw new Error("Could not look up that account");
    const rows = (await res.json()) as Array<{ firebase_uid: string }>;
    if (!rows[0]) return null;
    return readProfile(rows[0].firebase_uid);
  }
  requireDurableStore();
  try {
    const pointer = JSON.parse(await readFile(emailFile(normalised), "utf8")) as { uid: string };
    return readProfile(pointer.uid);
  } catch {
    return null;
  }
}

export async function readClinicPanel(uid: string): Promise<MyHealthState | null> {
  assertUid(uid);
  const profile = await readProfile(uid);
  if (!profile || profile.role !== "clinician") return null;
  if (supabaseOn()) {
    const res = await rest("clinician_panels", `firebase_uid=eq.${encodeURIComponent(uid)}&select=panel`, {
      headers: { Accept: "application/json" },
    });
    if (!res.ok) throw new Error("Could not read the clinic list");
    const rows = (await res.json()) as Array<{ panel: MyHealthState }>;
    return rows[0]?.panel ?? null;
  }
  requireDurableStore();
  try {
    return JSON.parse(
      await readFile(path.join(process.cwd(), "data", "clinics", `${uid}.json`), "utf8")
    ) as MyHealthState;
  } catch {
    return null;
  }
}

export async function saveClinicPanel(uid: string, panel: MyHealthState): Promise<void> {
  assertUid(uid);
  const profile = await readProfile(uid);
  if (!profile || profile.role !== "clinician") throw new Error("Only a clinician account can keep a clinic list");
  const updatedAt = new Date().toISOString();
  if (supabaseOn()) {
    const res = await rest("clinician_panels", "on_conflict=firebase_uid", {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify({ firebase_uid: uid, panel, updated_at: updatedAt }),
    });
    if (!res.ok) throw new Error("Could not save the clinic list");
    return;
  }
  requireDurableStore();
  await writeJson(path.join(process.cwd(), "data", "clinics", `${uid}.json`), panel);
}

export async function deliverPlanToPatient(input: {
  clinicianUid: string;
  patientEmail: string;
  record: KnowledgeRecord;
}): Promise<AccountPlan> {
  const clinician = await readProfile(input.clinicianUid);
  if (!clinician || clinician.role !== "clinician") {
    throw new Error("Only the clinician who signed the plan can share it");
  }
  const patient = await profileByEmail(input.patientEmail);
  if (!patient || patient.role !== "patient") {
    throw new Error("Ask the patient to create an account with this email, then share again.");
  }
  const record = parseKnowledgeRecord(input.record);
  return saveAccountPlan({
    uid: patient.uid,
    name: patient.displayName,
    record,
    updatedAt: new Date().toISOString(),
  });
}
