import { NextResponse } from "next/server";
import { readKnowledgeRecord } from "@/lib/knowledgeStore";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ patientId: string }> }
) {
  const { patientId } = await context.params;
  try {
    const record = await readKnowledgeRecord(patientId);
    if (!record) return NextResponse.json({ error: "No signed plan yet" }, { status: 404 });
    return NextResponse.json(record);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not read the care plan";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
