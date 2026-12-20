"use client";

import { createEmailAccount, patientIdToken, signInWithEmail, signOutPatient } from "@/lib/firebaseClient";

export type AppRole = "patient" | "clinician";

export type EmailSession = {
  uid: string;
  email: string;
  name: string;
  role: AppRole;
};

const STORAGE_KEY = "myhealth.accountSession.v2";
const EVENT_NAME = "myhealth-account-session";

export function readEmailSession(): EmailSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as EmailSession;
    if (!parsed?.uid || !parsed.email || (parsed.role !== "patient" && parsed.role !== "clinician")) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeEmailSession(session: EmailSession | null) {
  if (typeof window === "undefined") return;
  if (session) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  else window.localStorage.removeItem(STORAGE_KEY);
  window.dispatchEvent(new Event(EVENT_NAME));
}

export function subscribeEmailSession(onChange: (session: EmailSession | null) => void): () => void {
  if (typeof window === "undefined") return () => {};
  const notify = () => onChange(readEmailSession());
  window.addEventListener(EVENT_NAME, notify);
  window.addEventListener("storage", notify);
  return () => {
    window.removeEventListener(EVENT_NAME, notify);
    window.removeEventListener("storage", notify);
  };
}

export async function signOutEmail() {
  writeEmailSession(null);
  await signOutPatient();
}

async function profileForToken(token: string): Promise<EmailSession | null> {
  const res = await fetch("/api/me/profile", { headers: { Authorization: `Bearer ${token}` } });
  if (res.status === 404) return null;
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error || "Could not open this account");
  }
  const profile = (await res.json()) as { uid: string; email: string; displayName: string; role: AppRole };
  return {
    uid: profile.uid,
    email: profile.email,
    name: profile.displayName,
    role: profile.role,
  };
}

export async function signInAccount(email: string, password: string): Promise<EmailSession | null> {
  const user = await signInWithEmail(email, password);
  const token = await user.getIdToken();
  const session = await profileForToken(token);
  if (session) writeEmailSession(session);
  return session;
}

export async function createAccount(input: {
  email: string;
  password: string;
  name: string;
  role: AppRole;
}): Promise<EmailSession> {
  const user = await createEmailAccount(input.email, input.password);
  const token = await user.getIdToken();
  const res = await fetch("/api/me/profile", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ displayName: input.name, role: input.role }),
  });
  const body = (await res.json().catch(() => ({}))) as {
    uid?: string;
    email?: string;
    displayName?: string;
    role?: AppRole;
    error?: string;
  };
  if (!res.ok || !body.uid || !body.role) {
    throw new Error(body.error || "Could not create the account");
  }
  const session: EmailSession = {
    uid: body.uid,
    email: body.email || input.email.trim().toLowerCase(),
    name: body.displayName || input.name,
    role: body.role,
  };
  writeEmailSession(session);
  return session;
}

export async function refreshAccount(): Promise<EmailSession | null> {
  const token = await patientIdToken();
  if (!token) return readEmailSession();
  const session = await profileForToken(token);
  if (session) writeEmailSession(session);
  return session;
}
