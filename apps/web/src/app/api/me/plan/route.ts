import { NextResponse } from "next/server";
import { readAccountPlan, saveAccountPlan } from "@/lib/accountPlan";
import { parseKnowledgeRecord } from "@/lib/knowledgeRecord";
import { bearerToken, verifyFirebaseIdToken } from "@/lib/verifyFirebaseToken";

export const dynamic = "force-dynamic";

async function owner(request: Request) {
  const token = bearerToken(request);
  if (!token) return null;
  const payload = await verifyFirebaseIdToken(token);
  return {
    uid: String(payload.sub),
    name: typeof payload.name === "string" ? payload.name : "Patient",
  };
}

export async function GET(request: Request) {
  try {
    const who = await owner(request);
    if (!who) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
    const plan = await readAccountPlan(who.uid);
    if (!plan) return NextResponse.json({ error: "No plan saved yet" }, { status: 404 });
    return NextResponse.json(plan);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not read the plan";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function POST(request: Request) {
  try {
    const who = await owner(request);
    if (!who) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
    const body = (await request.json()) as { record?: unknown; name?: string };
    const record = parseKnowledgeRecord(body.record);
    const saved = await saveAccountPlan({
      uid: who.uid,
      name: body.name?.trim() || who.name,
      record,
      updatedAt: new Date().toISOString(),
    });
    return NextResponse.json(saved);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not save the plan";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
