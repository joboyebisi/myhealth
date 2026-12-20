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
   - Visit [`https://huggingface.co/google/medgemma-2-26B-A4B-it`](https://huggingface.co/google/medgemma-2-26B-A4B-it) and [`https://huggingface.co/google/medgemma-2-E4B-it`](https://huggingface.co/google/medgemma-2-E4B-it) and accept the license terms. Both repos are gated.
   - Put a Hugging Face read token in `apps/web/.env.local` as `HF_TOKEN`. Do not paste the token into chat or commit it.
2. **Disk:** E4B is about 15 GB (`model.safetensors`). 26B is about 48 GB across two safetensors shards. Download E4B first.
3. **Fireworks runtime account:**
   - `FIREWORKS_API_KEY` and `FIREWORKS_ACCOUNT_ID` belong to the inference account, not the Nexus coding-agent account.
   - For production PHI workloads, execute a **HIPAA Business Associate Agreement (BAA)** with Fireworks AI and enable **Account-Wide Zero Data Retention (ZDR)** + **US Inference Location** in Fireworks Enterprise Controls.
   - `firectl` 1.8.x can authenticate with `--api-key` and `-a`. A browser `firectl signin` is not required. On this repo the binary lives at `tools/firectl.exe` (gitignored).
4. **GPU spend:** creating a deployment bills once a replica reaches `PARTIAL_READY`, including a scale-to-zero deployment while it is awake. The scripts refuse to create a deployment unless you pass `-Deploy` / `--deploy`.

There is no direct Hugging Face import. `firectl model create` uploads local files (or S3 / Azure). `--hugging-face-url` is metadata only.

---

## Quick Deployment (Automated Scripts)

Load `FIREWORKS_API_KEY`, `FIREWORKS_ACCOUNT_ID`, and `HF_TOKEN` into the process environment first. The scripts never print those values.

### Windows (PowerShell)
```powershell
.\scripts\deploy-medgemma-fireworks.ps1 -Variant e4b
.\scripts\deploy-medgemma-fireworks.ps1 -Variant e4b -SkipDownload -ValidateOnly
.\scripts\deploy-medgemma-fireworks.ps1 -Variant e4b -SkipDownload -Deploy
```

### macOS / Linux / Git Bash
```bash
bash scripts/deploy-medgemma-fireworks.sh e4b
bash scripts/deploy-medgemma-fireworks.sh e4b --skip-download --validate-only
bash scripts/deploy-medgemma-fireworks.sh e4b --skip-download --deploy
```

`-Variant 26b` / `26b` uses `NVIDIA_H100_80GB`. `e4b` uses `NVIDIA_A100_80GB`. Both use one accelerator, `min-replica-count 0`, `max-replica-count 2`, a 15 minute scale-down window, and a 1 hour scale-to-zero window.

---

## Manual Step-by-Step Deployment

### 1. Download MedGemma 2 Weights from Hugging Face
`huggingface-cli` is not required. With `HF_TOKEN` set, download each file from `https://huggingface.co/<repo>/resolve/main/<file>` using `curl -L` and `Authorization: Bearer $HF_TOKEN`. From PowerShell, pass JSON bodies to `curl.exe` through a file (`--data-binary "@file"`); inline quoting gets mangled.

E4B files land in `weights/medgemma-2-e4b-it`. 26B files land in `weights/medgemma-2-26b-a4b-it`. `weights/` is gitignored. Keep helper logs outside the weight directory so `firectl` does not upload them.

### 2. Upload & Register the Custom Model on Fireworks AI
```powershell
.\tools\firectl.exe --api-key $env:FIREWORKS_API_KEY -a $env:FIREWORKS_ACCOUNT_ID model create `
  medgemma-2-e4b-it `
  .\weights\medgemma-2-e4b-it `
  --hugging-face-url "https://huggingface.co/google/medgemma-2-E4B-it" `
  --display-name "MedGemma 2 E4B IT" `
  --supports-image-input --supports-tools
```
`model create` takes the short id only (`medgemma-2-e4b-it`). The account flag supplies the rest, and the stored resource name is still `accounts/<account>/models/medgemma-2-e4b-it`. Slashes in the id are rejected. Resumable upload is on by default. `--dry-run` prints the request and does not upload.

### 3. Wait for Validation (`READY`)
```powershell
.\tools\firectl.exe --api-key $env:FIREWORKS_API_KEY -a $env:FIREWORKS_ACCOUNT_ID model get `
  "accounts/$($env:FIREWORKS_ACCOUNT_ID)/models/medgemma-2-e4b-it"
```

### 4. Create an On-Demand Deployment (Dedicated GPU)
Confirm the GPU spend, then:
```powershell
.\tools\firectl.exe --api-key $env:FIREWORKS_API_KEY -a $env:FIREWORKS_ACCOUNT_ID deployment create `
  "accounts/$($env:FIREWORKS_ACCOUNT_ID)/models/medgemma-2-e4b-it" `
  --accelerator-type NVIDIA_A100_80GB --accelerator-count 1 `
  --min-replica-count 0 --max-replica-count 2 `
  --scale-down-window 15m --scale-to-zero-window 1h --wait
```
Use `--validate-only` first. It returns the deployment that would be created and does not start a GPU. 26B uses `NVIDIA_H100_80GB` and the model id `medgemma-2-26b-a4b-it`.

`--min-replica-count 0` scales to zero after the scale-to-zero window. States run `CREATING` → `PARTIAL_READY` (billing has started) → `READY`.

The public Fireworks catalog does not currently list MedGemma 2, and `accounts/fireworks/models/gemma-3-27b-it` is not callable with this account's key. Until a private deployment is `READY` or `PARTIAL_READY`, the app serves the deterministic local engine. `GET /api/ai/status` reports `LOCAL_FALLBACK` in that case and `LIVE_FIREWORKS` only when a configured model can actually serve.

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
