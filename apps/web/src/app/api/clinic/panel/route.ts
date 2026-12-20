import { NextResponse } from "next/server";
import { readClinicPanel, readProfile, saveClinicPanel } from "@/lib/accountDirectory";
import type { MyHealthState } from "@/lib/myhealthStore";
import { bearerToken, verifyFirebaseIdToken } from "@/lib/verifyFirebaseToken";

export const dynamic = "force-dynamic";

async function clinicianUid(request: Request) {
  const token = bearerToken(request);
  if (!token) return null;
  const payload = await verifyFirebaseIdToken(token);
  if (!payload.sub) return null;
  const profile = await readProfile(String(payload.sub));
  if (!profile || profile.role !== "clinician") return null;
  return profile.uid;
}

export async function GET(request: Request) {
  try {
    const uid = await clinicianUid(request);
    if (!uid) return NextResponse.json({ error: "Clinician sign-in required" }, { status: 401 });
    const panel = await readClinicPanel(uid);
    return NextResponse.json({ panel });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not read the clinic list";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function PUT(request: Request) {
  try {
    const uid = await clinicianUid(request);
    if (!uid) return NextResponse.json({ error: "Clinician sign-in required" }, { status: 401 });
    const body = (await request.json()) as { panel?: MyHealthState };
    if (!body.panel || !Array.isArray(body.panel.patients)) {
      return NextResponse.json({ error: "Clinic list is missing" }, { status: 400 });
    }
    await saveClinicPanel(uid, body.panel);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not save the clinic list";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
