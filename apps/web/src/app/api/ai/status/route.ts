import { NextResponse } from "next/server";
import { getFireworksAvailability, getFireworksConfig } from "@/lib/fireworksMedgemma";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET() {
  const cfg = getFireworksConfig();
  const availability = await getFireworksAvailability();
  return NextResponse.json({
    provider: "Fireworks AI",
    configured: cfg.configured,
    mode: availability.mode,
    modelsCallable: availability.mode === "LIVE_FIREWORKS",
    clinicalModel: cfg.clinicalModel,
    patientModel: cfg.patientModel,
    fallbackModel: cfg.fallbackModel,
    whisperModel: cfg.whisperModel,
    clinicalDeploymentState: availability.clinical.deploymentState,
    patientDeploymentState: availability.patient.deploymentState,
    clinicalListed: availability.clinical.listedForInference,
    patientListed: availability.patient.listedForInference,
    fallbackListed: availability.fallback.listedForInference,
    probeError: availability.probeError ?? null,
    zdrEnforced: cfg.zdrEnforced,
    hipaaFirewall: "HIPAA Safe Harbor 18-ID + UK NHS Mod-11 (Client + Server)",
    projectDate: "2026-12-17",
  });
}
