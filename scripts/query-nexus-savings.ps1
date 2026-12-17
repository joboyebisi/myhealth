# myHealth — Query Fireworks Nexus Usage & Estimated Savings (Windows PowerShell)
# Created: 2026-12-17
param(
  [int]$StartYear = 2026,
  [int]$StartMonth = 12,
  [int]$StartDay = 17,
  [int]$EndYear = 2026,
  [int]$EndMonth = 12,
  [int]$EndDay = 18,
  [ValidateSet("MODEL", "DAY", "USER")]
  [string]$GroupBy = "MODEL",
  [string]$OutMarkdown = ""
)

$ErrorActionPreference = "Stop"

if (-not $env:FIREWORKS_ACCOUNT_ID -or -not $env:FIREWORKS_API_KEY) {
  Write-Error "Set both `$env:FIREWORKS_ACCOUNT_ID and `$env:FIREWORKS_API_KEY before running."
}

$uri = "https://api.fireworks.ai/v1/accounts/$($env:FIREWORKS_ACCOUNT_ID)/usageSavings:query"
$payload = @{
  startDate = @{ year = $StartYear; month = $StartMonth; day = $StartDay }
  endDate   = @{ year = $EndYear; month = $EndMonth; day = $EndDay }
  groupBy   = @($GroupBy)
} | ConvertTo-Json -Depth 4

Write-Host "Querying Fireworks Nexus usage savings ($StartYear-$StartMonth-$StartDay to $EndYear-$EndMonth-$EndDay, groupBy=$GroupBy)..." -ForegroundColor Cyan

$response = Invoke-RestMethod -Method Post `
  -Uri $uri `
  -Headers @{ Authorization = "Bearer $($env:FIREWORKS_API_KEY)" } `
  -ContentType "application/json" `
  -Body $payload

$jsonOut = $response | ConvertTo-Json -Depth 8
Write-Output $jsonOut

if ($OutMarkdown) {
  $md = @(
    "# Fireworks Nexus Usage & Savings Report",
    "",
    "- **Generated:** 2026-12-17",
    "- **Window:** $StartYear-$StartMonth-$StartDay to $EndYear-$EndMonth-$EndDay",
    "- **Grouped By:** ``$GroupBy``",
    "",
    "````json",
    $jsonOut,
    "````"
  ) -join "`n"
  Set-Content -Path $OutMarkdown -Value $md -Encoding UTF8
  Write-Host "Saved report to $OutMarkdown" -ForegroundColor Green
}
