# myHealth — Deploy MedGemma 2 to Fireworks AI (Windows PowerShell)
# Created: 2026-12-17
param(
  [ValidateSet("26b", "e4b")]
  [string]$Variant = "26b"
)

$ErrorActionPreference = "Stop"

if (-not $env:FIREWORKS_ACCOUNT_ID) {
  Write-Error "Please set `$env:FIREWORKS_ACCOUNT_ID before running this script."
}

if ($Variant -eq "26b") {
  $HfRepo = "google/medgemma-2-26B-A4B-it"
  $ModelSlug = "medgemma-2-26b-a4b-it"
  $Accelerator = "NVIDIA_H100_80GB"
} else {
  $HfRepo = "google/medgemma-2-E4B-it"
  $ModelSlug = "medgemma-2-e4b-it"
  $Accelerator = "NVIDIA_A100_80GB"
}

$LocalDir = ".\weights\$ModelSlug"
$ModelId = "accounts/$($env:FIREWORKS_ACCOUNT_ID)/models/$ModelSlug"

Write-Host "1/3 Downloading $HfRepo from Hugging Face..." -ForegroundColor Cyan
huggingface-cli download $HfRepo --local-dir $LocalDir

Write-Host "2/3 Uploading & registering $ModelId on Fireworks AI..." -ForegroundColor Cyan
firectl model create $ModelId $LocalDir --hugging-face-url "https://huggingface.co/$HfRepo"

Write-Host "3/3 Creating HIPAA/ZDR scale-to-zero on-demand deployment..." -ForegroundColor Cyan
firectl deployment create $ModelId `
  --accelerator-type $Accelerator `
  --accelerator-count 1 `
  --min-replica-count 0 `
  --max-replica-count 2 `
  --scale-down-window 15m

Write-Host "Done! Set FIREWORKS_MEDGEMMA_CLINICAL_MODEL=$ModelId in apps/web/.env.local" -ForegroundColor Green
