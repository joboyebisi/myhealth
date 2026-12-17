# Deploying MedGemma 2 on Fireworks AI for myHealth

**Created:** 2026-12-17  
**Models:** `google/medgemma-2-26B-A4B-it` (Primary Clinical Reasoning & Vision) · `google/medgemma-2-E4B-it` (Fast Patient Companion & Audio)

---

## Why Fireworks AI + MedGemma 2

Google released **MedGemma 2** (December 3, 2026) under the Health AI Developer Foundations (HAI-DEF) open-weight license, built on Gemma 4 with native medical multimodal vision, agentic tool calling, inline citations, and 128K context.

Because healthcare workloads require HIPAA compliance, dedicated isolation, and Zero Data Retention (ZDR), **MedGemma 2** is deployed to your private Fireworks AI account as an **on-demand deployment** via `firectl` and consumed through Fireworks' OpenAI-compatible API (`https://api.fireworks.ai/inference/v1/chat/completions`).

---

## Prerequisites

1. **Accept Google HAI-DEF Terms on Hugging Face:**
   - Visit [`https://huggingface.co/google/medgemma-2-26B-A4B-it`](https://huggingface.co/google/medgemma-2-26B-A4B-it) and [`https://huggingface.co/google/medgemma-2-E4B-it`](https://huggingface.co/google/medgemma-2-E4B-it) and accept the license terms.
   - Generate a Hugging Face read token (`HF_TOKEN`).
2. **Fireworks AI Account & CLI (`firectl`):**
   - Sign in at [fireworks.ai](https://fireworks.ai), create an API key (`FIREWORKS_API_KEY`), and note your `FIREWORKS_ACCOUNT_ID`.
   - For production PHI workloads, execute a **HIPAA Business Associate Agreement (BAA)** with Fireworks AI and enable **Account-Wide Zero Data Retention (ZDR)** + **US Inference Location** in Fireworks Enterprise Controls.
   - Install `firectl` and authenticate: `firectl signin`.

---

## Quick Deployment (Automated Scripts)

### Windows (PowerShell)
```powershell
$env:FIREWORKS_ACCOUNT_ID = "your-account-id"
$env:HF_TOKEN = "hf_..."
.\scripts\deploy-medgemma-fireworks.ps1 -Variant 26b
```

### macOS / Linux
```bash
export FIREWORKS_ACCOUNT_ID="your-account-id"
export HF_TOKEN="hf_..."
bash scripts/deploy-medgemma-fireworks.sh 26b
```

---

## Manual Step-by-Step Deployment

### 1. Download MedGemma 2 Weights from Hugging Face
```bash
huggingface-cli download google/medgemma-2-26B-A4B-it --local-dir ./weights/medgemma-2-26b-a4b-it
```

### 2. Upload & Register the Custom Model on Fireworks AI
```bash
firectl model create accounts/$FIREWORKS_ACCOUNT_ID/models/medgemma-2-26b-a4b-it \
  ./weights/medgemma-2-26b-a4b-it \
  --hugging-face-url https://huggingface.co/google/medgemma-2-26B-A4B-it
```

### 3. Wait for Validation (`READY`)
```bash
firectl model get accounts/$FIREWORKS_ACCOUNT_ID/models/medgemma-2-26b-a4b-it
```

### 4. Create an On-Demand Deployment (Dedicated GPU, US Region)
```bash
firectl deployment create accounts/$FIREWORKS_ACCOUNT_ID/models/medgemma-2-26b-a4b-it \
  --accelerator-type NVIDIA_H100_80GB \
  --accelerator-count 1 \
  --min-replica-count 0 \
  --max-replica-count 2 \
  --scale-down-window 15m
```
*(Setting `--min-replica-count 0` enables scale-to-zero during off-peak hours while waking on demand.)*

### 5. Configure `apps/web/.env.local`
```env
FIREWORKS_API_KEY=fw_your_key_here
FIREWORKS_ACCOUNT_ID=your-account-id
FIREWORKS_BASE_URL=https://api.fireworks.ai/inference/v1
FIREWORKS_AUDIO_URL=https://audio-turbo.us-virginia-1.direct.fireworks.ai/v1/audio/transcriptions

# Primary MedGemma 2 deployed models
FIREWORKS_MEDGEMMA_CLINICAL_MODEL=accounts/your-account-id/models/medgemma-2-26b-a4b-it
FIREWORKS_MEDGEMMA_PATIENT_MODEL=accounts/your-account-id/models/medgemma-2-e4b-it
FIREWORKS_WHISPER_MODEL=whisper-v3-turbo

# Optional serverless fallback during local development before on-demand GPU is spun up
FIREWORKS_FALLBACK_MODEL=accounts/fireworks/models/gemma-3-27b-it
```

---

## HIPAA & Zero Data Retention Verification Checklist

- [x] `FIREWORKS_API_KEY` stored strictly server-side (never `NEXT_PUBLIC_*`).
- [x] Stage-1 deterministic HIPAA Safe Harbor scrubber runs client-side before upload.
- [x] Server route handlers run fail-closed PII verification before invoking Fireworks.
- [x] All Fireworks calls use stateless `/inference/v1/chat/completions` (ZDR by default; Responses API `store=true` is never used).
- [x] Deterministic safety guards (`assessRedFlags`, `assessNonDiagnosticBoundary`, `verifyPharmacyScan`, `calculateClinicalScores`) execute locally in TypeScript and cannot be overridden by model outputs.
