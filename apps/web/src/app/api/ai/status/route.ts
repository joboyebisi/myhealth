import { NextResponse } from "next/server";
import { getFireworksConfig } from "@/lib/fireworksMedgemma";

export async function GET() {
  const cfg = getFireworksConfig();
  return NextResponse.json({
    provider: "Fireworks AI",
    configured: cfg.configured,
    mode: cfg.configured ? "LIVE_FIREWORKS" : "DETERMINISTIC_SANDBOX",
    clinicalModel: cfg.clinicalModel,
    patientModel: cfg.patientModel,
    whisperModel: cfg.whisperModel,
    zdrEnforced: cfg.zdrEnforced,
    hipaaFirewall: "HIPAA Safe Harbor 18-ID + UK NHS Mod-11 (Client + Server)",
    projectDate: "2026-12-17",
  });
}
