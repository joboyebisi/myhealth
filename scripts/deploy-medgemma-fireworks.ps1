# myHealth — Deploy MedGemma 2 to Fireworks AI (Windows PowerShell)
# Created: 2026-12-17
# Downloads gated Hugging Face weights with curl, uploads them with firectl, then
# optionally creates an on-demand deployment. GPU billing starts when a replica
# reaches PARTIAL_READY, including while a scale-to-zero deployment is awake.
param(
  [ValidateSet("26b", "e4b")]
  [string]$Variant = "26b",
  [switch]$SkipDownload,
  [switch]$SkipUpload,
  [switch]$ValidateOnly,
  [switch]$Deploy
)

$ErrorActionPreference = "Stop"

if ($ValidateOnly -and $Deploy) {
  Write-Error "Pass either -ValidateOnly or -Deploy, not both."
}

if (-not $env:FIREWORKS_ACCOUNT_ID) {
  Write-Error "Set FIREWORKS_ACCOUNT_ID before running."
}

if (-not $SkipDownload -and -not $env:HF_TOKEN) {
  Write-Error "Set HF_TOKEN before downloading. Accept the HAI-DEF license on both Hugging Face repos first."
}

if ((-not $SkipUpload -or $ValidateOnly -or $Deploy) -and -not $env:FIREWORKS_API_KEY) {
  Write-Error "Set FIREWORKS_API_KEY before uploading or deploying."
}

if ($Variant -eq "26b") {
  $HfRepo = "google/medgemma-2-26B-A4B-it"
  $ModelSlug = "medgemma-2-26b-a4b-it"
  $Accelerator = "NVIDIA_H100_80GB"
  $DisplayName = "MedGemma 2 26B A4B IT"
} else {
  $HfRepo = "google/medgemma-2-E4B-it"
  $ModelSlug = "medgemma-2-e4b-it"
  $Accelerator = "NVIDIA_A100_80GB"
  $DisplayName = "MedGemma 2 E4B IT"
}

$LocalDir = Join-Path (Join-Path (Get-Location) "weights") $ModelSlug
$ModelId = "accounts/$($env:FIREWORKS_ACCOUNT_ID)/models/$ModelSlug"
$Firectl = Join-Path (Join-Path (Get-Location) "tools") "firectl.exe"
if (-not (Test-Path $Firectl)) {
  $cmd = Get-Command firectl -ErrorAction SilentlyContinue
  if (-not $cmd) { Write-Error "firectl was not found at tools\firectl.exe or on PATH." }
  $Firectl = $cmd.Source
}

function Invoke-Firectl {
  param([Parameter(ValueFromRemainingArguments = $true)][string[]]$FirectlArgs)
  & $Firectl --api-key $env:FIREWORKS_API_KEY -a $env:FIREWORKS_ACCOUNT_ID @FirectlArgs
  if ($LASTEXITCODE -ne 0) { throw "firectl exited $LASTEXITCODE" }
}

if (-not $SkipDownload) {
  Write-Host "1/3 Downloading $HfRepo into $LocalDir" -ForegroundColor Cyan
  New-Item -ItemType Directory -Force -Path $LocalDir | Out-Null
  $tree = Invoke-RestMethod `
    -Headers @{ Authorization = "Bearer $($env:HF_TOKEN)" } `
    -Uri "https://huggingface.co/api/models/$HfRepo/tree/main"
  foreach ($item in @($tree)) {
    $name = [string]$item.path
    if (-not $name -or $item.type -eq "directory") { continue }
    $out = Join-Path $LocalDir $name
    $expected = [int64]($item.size)
    if ((Test-Path $out) -and (Get-Item $out).Length -eq $expected -and $expected -gt 0) {
      Write-Host "  skip $name ($expected bytes)" -ForegroundColor DarkGray
      continue
    }
    $parent = Split-Path $out -Parent
    if (-not (Test-Path $parent)) { New-Item -ItemType Directory -Force -Path $parent | Out-Null }
    $resume = @()
    if (Test-Path $out) { $resume = @("-C", "-") }
    Write-Host "  get $name" -ForegroundColor Cyan
    & curl.exe -L --fail --retry 8 --retry-delay 3 --retry-all-errors -sS @resume `
      -H "Authorization: Bearer $($env:HF_TOKEN)" `
      -o $out `
      "https://huggingface.co/$HfRepo/resolve/main/$name"
    if ($LASTEXITCODE -ne 0) { throw "Download failed for $name (curl $LASTEXITCODE)" }
    $actual = (Get-Item $out).Length
    if ($expected -gt 0 -and $actual -ne $expected) {
      throw "Size mismatch for $name (got $actual, expected $expected)"
    }
  }
}

if (-not (Test-Path $LocalDir)) {
  Write-Error "Weights directory is missing: $LocalDir"
}

Get-ChildItem $LocalDir -Recurse -File -Include *.log | ForEach-Object {
  Move-Item $_.FullName (Join-Path (Split-Path $LocalDir -Parent) $_.Name) -Force
}

if (-not $SkipUpload) {
  Write-Host "2/3 Uploading $ModelId" -ForegroundColor Cyan
  Invoke-Firectl model create $ModelSlug $LocalDir `
    --hugging-face-url "https://huggingface.co/$HfRepo" `
    --display-name $DisplayName `
    --supports-image-input `
    --supports-tools
}

if ($ValidateOnly) {
  Write-Host "3/3 Validating deployment shape (no GPU will be created)" -ForegroundColor Cyan
  Invoke-Firectl deployment create $ModelId `
    --accelerator-type $Accelerator `
    --accelerator-count 1 `
    --min-replica-count 0 `
    --max-replica-count 2 `
    --scale-down-window 15m `
    --scale-to-zero-window 1h `
    --validate-only
  Write-Host "Validation finished. Re-run with -Deploy to create the deployment." -ForegroundColor Green
  exit 0
}

if (-not $Deploy) {
  Write-Host "Weights are registered. Re-run with -Deploy to create the GPU deployment ($Accelerator, min 0 / max 2). That starts billing once a replica wakes." -ForegroundColor Yellow
  exit 0
}

Write-Host "3/3 Creating scale-to-zero deployment on $Accelerator" -ForegroundColor Cyan
Invoke-Firectl deployment create $ModelId `
  --accelerator-type $Accelerator `
  --accelerator-count 1 `
  --min-replica-count 0 `
  --max-replica-count 2 `
  --scale-down-window 15m `
  --scale-to-zero-window 1h `
  --wait

Write-Host "Done. App model id: $ModelId" -ForegroundColor Green
