"use client";

import { useEffect, useRef } from "react";

export function AudioWaveform({
  stream,
  active,
}: {
  stream: MediaStream | null;
  active: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let audioCtx: AudioContext | null = null;
    let analyser: AnalyserNode | null = null;
    let data: Uint8Array<ArrayBuffer> | null = null;

    if (stream && active && typeof AudioContext !== "undefined") {
      try {
        audioCtx = new AudioContext();
        const src = audioCtx.createMediaStreamSource(stream);
        analyser = audioCtx.createAnalyser();
        analyser.fftSize = 64;
        src.connect(analyser);
        data = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
      } catch {
        analyser = null;
      }
    }

    let phase = 0;
    const draw = () => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const bars = 28;
      const gap = 3;
      const barW = (w - gap * (bars - 1)) / bars;

      if (analyser && data) {
        analyser.getByteFrequencyData(data);
      }

      for (let i = 0; i < bars; i++) {
        let level = 0.14;
        if (active) {
          if (data) {
            level = Math.max(0.15, (data[i % data.length] ?? 40) / 255);
          } else {
            level = 0.25 + 0.55 * Math.abs(Math.sin(phase + i * 0.45));
          }
        }
        const barH = Math.max(4, level * (h - 8));
        const x = i * (barW + gap);
        const y = (h - barH) / 2;

        ctx.fillStyle = active ? "#0b6b63" : "#cbd8d5";
        ctx.beginPath();
        ctx.roundRect(x, y, barW, barH, 3);
        ctx.fill();
      }

      phase += 0.08;
      if (active) {
        rafId = requestAnimationFrame(draw);
      }
    };

    draw();

    return () => {
      cancelAnimationFrame(rafId);
      audioCtx?.close().catch(() => {});
    };
  }, [stream, active]);

  return (
    <canvas
      ref={canvasRef}
      width={260}
      height={40}
      className="h-10 w-full max-w-[260px]"
      aria-label={active ? "Live consultation audio waveform" : "Idle audio waveform"}
    />
  );
}
