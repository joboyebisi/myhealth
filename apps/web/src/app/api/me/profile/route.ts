import { NextResponse } from "next/server";
import { createProfile, readProfile, type AccountRole } from "@/lib/accountDirectory";
import { bearerToken, verifyFirebaseIdToken } from "@/lib/verifyFirebaseToken";

export const dynamic = "force-dynamic";

async function caller(request: Request) {
  const token = bearerToken(request);
  if (!token) return null;
  const payload = await verifyFirebaseIdToken(token);
  const email = typeof payload.email === "string" ? payload.email : "";
  if (!payload.sub || !email) return null;
  return { uid: String(payload.sub), email: email.toLowerCase() };
}

export async function GET(request: Request) {
  try {
    const who = await caller(request);
    if (!who) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
    const profile = await readProfile(who.uid);
    if (!profile) return NextResponse.json({ error: "Profile not created" }, { status: 404 });
    return NextResponse.json(profile);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not read the profile";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function POST(request: Request) {
  try {
    const who = await caller(request);
    if (!who) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
    const body = (await request.json()) as { displayName?: string; role?: string };
    const role: AccountRole = body.role === "clinician" ? "clinician" : "patient";
    const profile = await createProfile({
      uid: who.uid,
      email: who.email,
      displayName: body.displayName?.trim() || who.email,
      role,
    });
    return NextResponse.json(profile);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not create the profile";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
