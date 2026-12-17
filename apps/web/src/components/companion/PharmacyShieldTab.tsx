"use client";

import { useRef, useState } from "react";
import {
  verifyPharmacyScan,
  type CarePackage,
  type MultimodalFinding,
  type PatientRecord,
  type PharmacyScanResult,
} from "@myhealth/clinical-core";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  MessageSquareText,
  ScanBarcode,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

interface PharmacyShieldTabProps {
  patient: PatientRecord;
  carePackage: CarePackage;
}

export function PharmacyShieldTab({ patient, carePackage }: PharmacyShieldTabProps) {
  const [scanMode, setScanMode] = useState<"prescription_pickup" | "otc_purchase">(
    "prescription_pickup"
  );
  const [labelText, setLabelText] = useState("");
  const [barcodeRaw, setBarcodeRaw] = useState("");
  const [result, setResult] = useState<PharmacyScanResult | null>(null);
  const [isReadingPhoto, setIsReadingPhoto] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const runCheck = (overrideLabel?: string, overrideBarcode?: string, overrideMode?: "prescription_pickup" | "otc_purchase") => {
    const mode = overrideMode ?? scanMode;
    const text = (overrideLabel ?? labelText).trim();
    const barcode = (overrideBarcode ?? barcodeRaw).trim();
    if (!text && !barcode) return;

    const res = verifyPharmacyScan(
      {
        ocrLabelText: text,
        barcodeRaw: barcode || undefined,
        scanMode: mode,
      },
      carePackage.medications,
      patient.allergies,
      new Date("2026-12-17T12:00:00Z")
    );
    setResult(res);
  };

  const handlePhotoUpload = async (file: File) => {
    setIsReadingPhoto(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const r = new FileReader();
        r.onloadend = () => resolve(String(r.result ?? ""));
        r.onerror = () => reject(new Error("Read error"));
        r.readAsDataURL(file);
      });
      const res = await fetch("/api/ai/vision", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageDataUrl: dataUrl,
          fileName: file.name,
          modality: "medication_pack",
        }),
      });
      const data = (await res.json()) as { finding?: MultimodalFinding };
      const extracted = data.finding?.extractedText || file.name.replace(/\.[^.]+$/, "");
      setLabelText(extracted);
      runCheck(extracted, barcodeRaw, scanMode);
    } finally {
      setIsReadingPhoto(false);
    }
  };

  const quickPresets = [
    {
      label: "Eliquis 5 mg (Safe Brand Match)",
      mode: "prescription_pickup" as const,
      text: "Eliquis Apixaban 5 mg film-coated tablets",
      barcode: "(01)05012345678900(17)280531(10)ELQ2026",
    },
    {
      label: "Nurofen 200 mg (OTC NSAID Check)",
      mode: "otc_purchase" as const,
      text: "Nurofen 200 mg tablets (Ibuprofen)",
      barcode: "",
    },
    {
      label: "Apixaban 2.5 mg (Wrong Strength)",
      mode: "prescription_pickup" as const,
      text: "Apixaban 2.5 mg tablets",
      barcode: "",
    },
    {
      label: "Expired GS1 Pack",
      mode: "prescription_pickup" as const,
      text: "Ramipril 5 mg capsules",
      barcode: "(01)05012345678900(17)251130(10)OLD88",
    },
  ];

  const verdictStyle = {
    safe: {
      wrap: "border-emerald-300 bg-emerald-50 text-emerald-950",
      badge: "bg-emerald-700 text-white",
      label: "SAFE MATCH",
      Icon: CheckCircle2,
    },
    caution: {
      wrap: "border-amber-300 bg-amber-50 text-amber-950",
      badge: "bg-amber-600 text-white",
      label: "CHECK WITH PHARMACIST",
      Icon: AlertTriangle,
    },
    danger: {
      wrap: "border-rose-300 bg-rose-50 text-rose-950",
      badge: "bg-rose-700 text-white",
      label: "STOP — DO NOT TAKE",
      Icon: ShieldAlert,
    },
  };

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-[var(--mh-border)] bg-white p-5 shadow-2xs">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold text-[var(--mh-ink)]">
              <ScanBarcode className="h-5 w-5 text-[var(--mh-primary)]" />
              <span>Pharmacy Safety Shield</span>
            </h2>
            <p className="mt-0.5 text-xs text-[var(--mh-muted)]">
              Verify prescription boxes or over-the-counter medicines against your confirmed Care Plan
              &amp; allergies — works 100% offline.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--mh-tint)] px-3 py-1 text-xs font-bold text-[var(--mh-primary)]">
            <ShieldCheck className="h-3.5 w-3.5" />
            Allergies guarded: {patient.allergies.join(", ") || "None"}
          </span>
        </div>

        {/* Mode Selector */}
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setScanMode("prescription_pickup")}
            className={`min-h-[42px] rounded-xl px-4 py-2 text-xs font-bold transition-colors ${
              scanMode === "prescription_pickup"
                ? "bg-[var(--mh-primary)] text-white"
                : "border border-[var(--mh-border)] bg-[var(--mh-canvas)] text-[var(--mh-ink)]"
            }`}
          >
            Prescription Pickup Check
          </button>
          <button
            type="button"
            onClick={() => setScanMode("otc_purchase")}
            className={`min-h-[42px] rounded-xl px-4 py-2 text-xs font-bold transition-colors ${
              scanMode === "otc_purchase"
                ? "bg-[var(--mh-primary)] text-white"
                : "border border-[var(--mh-border)] bg-[var(--mh-canvas)] text-[var(--mh-ink)]"
            }`}
          >
            Over-the-Counter (OTC) Safety Check
          </button>
        </div>

        {/* Input + MedGemma 2 Vision Box Photo */}
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div>
            <label className="text-xs font-bold text-[var(--mh-ink)]">
              Medicine Name, Strength &amp; Form
            </label>
            <input
              value={labelText}
              onChange={(e) => setLabelText(e.target.value)}
              placeholder="e.g., Eliquis 5 mg tablets or Nurofen 200 mg"
              className="mt-1 w-full rounded-xl border border-[var(--mh-border)] bg-[var(--mh-canvas)]/50 px-3.5 py-2.5 text-sm outline-none focus:border-[var(--mh-primary)] focus:bg-white"
            />
          </div>
          <div>
            <label className="text-xs font-bold text-[var(--mh-ink)]">
              GS1 2D DataMatrix Barcode (Optional)
            </label>
            <input
              value={barcodeRaw}
              onChange={(e) => setBarcodeRaw(e.target.value)}
              placeholder="e.g., (01)05012345678900(17)280531(10)BATCH1"
              className="mt-1 w-full rounded-xl border border-[var(--mh-border)] bg-[var(--mh-canvas)]/50 px-3.5 py-2.5 font-mono text-xs outline-none focus:border-[var(--mh-primary)] focus:bg-white"
            />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handlePhotoUpload(file);
                e.target.value = "";
              }}
            />
            <button
              type="button"
              disabled={isReadingPhoto}
              onClick={() => fileRef.current?.click()}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[var(--mh-border)] bg-white px-4 py-2 text-xs font-bold text-[var(--mh-ink)] hover:border-[var(--mh-primary)]"
            >
              <Camera className="h-4 w-4 text-[var(--mh-primary)]" />
              <span>{isReadingPhoto ? "Reading Box via MedGemma..." : "Snap / Upload Medicine Box"}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => runCheck()}
            disabled={!labelText.trim() && !barcodeRaw.trim()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[var(--mh-primary)] px-6 py-2.5 text-sm font-bold text-white hover:bg-[var(--mh-primary-hover)] disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4" />
            <span>Verify Medicine Safety</span>
          </button>
        </div>

        {/* One-Tap Realistic Test Scenarios */}
        <div className="mt-4 border-t border-[var(--mh-border)] pt-3">
          <p className="text-[11px] font-bold uppercase tracking-wide text-[var(--mh-muted)]">
            Try Instant Pharmacy Counter Scenarios
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {quickPresets.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  setScanMode(p.mode);
                  setLabelText(p.text);
                  setBarcodeRaw(p.barcode);
                  runCheck(p.text, p.barcode, p.mode);
                }}
                className="rounded-lg border border-[var(--mh-border)] bg-[var(--mh-canvas)] px-3 py-1.5 text-xs font-semibold text-[var(--mh-ink)] transition-colors hover:border-[var(--mh-primary)] hover:bg-[var(--mh-tint)]"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* High-Contrast Traffic-Light Verdict Card */}
      {result && (() => {
        const st = verdictStyle[result.severity];
        const Icon = st.Icon;
        return (
          <section
            role="status"
            className={`rounded-3xl border-2 p-6 shadow-sm ${st.wrap}`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <Icon className="h-6 w-6 shrink-0" />
                <span className={`rounded-full px-3 py-1 text-xs font-extrabold tracking-wide ${st.badge}`}>
                  {st.label}
                </span>
              </div>
              {result.gs1?.expiryIso && (
                <span className="rounded-lg bg-white/80 px-2.5 py-1 font-mono text-xs font-semibold">
                  GS1 Expiry: {result.gs1.expiryIso}
                  {result.gs1.batchLot ? ` · Batch ${result.gs1.batchLot}` : ""}
                </span>
              )}
            </div>

            <h3 className="mt-3 text-xl font-bold">{result.headline}</h3>
            <p className="mt-1.5 text-sm leading-relaxed">{result.explanation}</p>

            <div className="mt-4 rounded-2xl bg-white/85 p-4 text-sm text-[var(--mh-ink)]">
              <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[var(--mh-muted)]">
                <MessageSquareText className="h-4 w-4 text-[var(--mh-primary)]" />
                <span>Read This to Your Pharmacist</span>
              </p>
              <p className="mt-1.5 font-semibold leading-relaxed">
                &ldquo;{result.pharmacistQuestion}&rdquo;
              </p>
            </div>
          </section>
        );
      })()}
    </div>
  );
}
