import { NextResponse } from "next/server";
import { DEMO_VISIT_TRANSCRIPT } from "@/lib/demoVisit";
import { getFireworksConfig } from "@/lib/fireworksMedgemma";

export async function POST(request: Request) {
  const started = Date.now();
  try {
    const formData = await request.formData();
    const audioFile = formData.get("file");

    if (!(audioFile instanceof Blob)) {
      return NextResponse.json({ error: "Audio file is required." }, { status: 400 });
    }

    const fileName = audioFile instanceof File ? audioFile.name : "";
    if (/sample-visit/i.test(fileName)) {
      return NextResponse.json({
        transcript: DEMO_VISIT_TRANSCRIPT,
        meta: {
          inferenceSource: "LOCAL_CLINICAL_ENGINE",
          modelLabel: "Demo visit script",
          latencyMs: Date.now() - started,
          zdrEnforced: true,
        },
      });
    }

    const cfg = getFireworksConfig();
    const apiKey = process.env.FIREWORKS_API_KEY?.trim();

    if (!cfg.configured || !apiKey) {
      return NextResponse.json(
        {
          transcript: "",
          error:
            "FIREWORKS_API_KEY is not set. Use live browser dictation or configure Fireworks Whisper v3 Turbo in apps/web/.env.local.",
          meta: {
            inferenceSource: "LOCAL_CLINICAL_ENGINE",
            modelLabel: "Browser dictation fallback",
            latencyMs: Date.now() - started,
            zdrEnforced: true,
          },
        },
        { status: 200 }
      );
    }

    const outbound = new FormData();
    outbound.append("file", audioFile, "consultation.webm");
    outbound.append("model", cfg.whisperModel);
    outbound.append("response_format", "json");
    outbound.append("vad_model", "silero");
    outbound.append("temperature", "0");

    const res = await fetch(cfg.audioUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
      body: outbound,
      signal: AbortSignal.timeout(60_000),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => res.statusText);
      return NextResponse.json(
        {
          transcript: "",
          error: `Fireworks Whisper returned ${res.status}: ${errText.slice(0, 180)}`,
          meta: {
            inferenceSource: "LOCAL_CLINICAL_ENGINE",
            modelLabel: "Whisper error",
            latencyMs: Date.now() - started,
            zdrEnforced: true,
          },
        },
        { status: 200 }
      );
    }

    const data = (await res.json()) as { text?: string };
    return NextResponse.json({
      transcript: String(data.text ?? "").trim(),
      meta: {
        inferenceSource: "FIREWORKS_MEDGEMMA",
        modelLabel: `Fireworks ${cfg.whisperModel}`,
        latencyMs: Date.now() - started,
        zdrEnforced: true,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Audio transcription failed" },
      { status: 500 }
    );
  }
}
