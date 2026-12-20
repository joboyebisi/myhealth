import { NextResponse } from "next/server";
import { parseKnowledgeRecord } from "@/lib/knowledgeRecord";
import { listKnowledgeRecords, saveKnowledgeRecord } from "@/lib/knowledgeStore";

export const dynamic = "force-dynamic";

export async function GET() {
  const records = await listKnowledgeRecords();
  return NextResponse.json({ records });
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const record = parseKnowledgeRecord(body);
    const saved = await saveKnowledgeRecord(record);
    return NextResponse.json(saved);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not save the care plan";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
