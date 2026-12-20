import { NextResponse } from "next/server";
import { deliverPlanToPatient } from "@/lib/accountDirectory";
import { parseKnowledgeRecord } from "@/lib/knowledgeRecord";
import { bearerToken, verifyFirebaseIdToken } from "@/lib/verifyFirebaseToken";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const token = bearerToken(request);
    if (!token) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
    const payload = await verifyFirebaseIdToken(token);
    if (!payload.sub) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
    const body = (await request.json()) as { patientEmail?: string; record?: unknown };
    if (!body.patientEmail?.includes("@")) {
      return NextResponse.json({ error: "Enter the patient's account email before sharing." }, { status: 400 });
    }
    const saved = await deliverPlanToPatient({
      clinicianUid: String(payload.sub),
      patientEmail: body.patientEmail,
      record: parseKnowledgeRecord(body.record),
    });
    return NextResponse.json({ ok: true, patientUid: saved.uid });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not share the plan";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
