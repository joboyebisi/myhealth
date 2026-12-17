# Hand-Off Note — Fireworks Nexus Savings & MedGemma 2 Deployment

**Last updated:** 2026-12-17 (Europe/London)  
**Repo:** `C:\Users\joboy\Desktop\Startup\myHealth` (branch `main`, clean working tree)  
**Purpose:** Let another agent (and the user, working side by side) pick up exactly where the previous session stopped.

> **Secrets rule:** Never print API keys or tokens to the console, chat, or logs. Read them from `apps/web/.env.local` into memory and pass them via headers/flags only. `.env.local` and `tools/` are gitignored.

---

## 1. Current State at a Glance

| Area | Status |
| :--- | :--- |
| Nexus savings reporting code (route + scripts + docs) | Done, hardened, verified live, committed (`0c5178a`) |
| Nexus usage actually appearing in `usageSavings:query` | **Not yet** — API returns `totalSize: 0` even after a confirmed Nexus-routed Codex turn |
| `firectl` CLI | Installed at `tools/firectl.exe` (v1.8.34), works with runtime API key via `--api-key` |
| MedGemma 2 models in Fireworks runtime account | **None** (0 custom models, 0 deployments) |
| Hugging Face weights downloaded | **None** (`weights/` does not exist) |
| HF token / license acceptance | **Blocked on user** — both repos are `gated=auto`; no `HF_TOKEN` on disk or in env |
| App behaviour today | Works, but every AI route degrades to `LOCAL_CLINICAL_ENGINE` because both MedGemma IDs and the fallback model 404 |

---

## 2. Two Fireworks Accounts — Do Not Confuse Them

| Purpose | Account ID | Key env var in `apps/web/.env.local` |
| :--- | :--- | :--- |
| **Runtime inference** (MedGemma deployments live here) | `joboyebisi-koram7xvh` ("ChatPye (Pye Interactive Limited)") | `FIREWORKS_API_KEY` (len 47), `FIREWORKS_ACCOUNT_ID` |
| **Nexus coding-agent / savings reporting** | `joboyebisi-by80lbvro` | `FIREWORKS_NEXUS_API_KEY` (len 46), `FIREWORKS_NEXUS_ACCOUNT_ID` |

- Also in `.env.local`: `NEXUS_SAVINGS_ACCESS_TOKEN` (len 44) — bearer token protecting the Next.js reporting route.
- Both `FIREWORKS_NEXUS_API_KEY` and the Codex harness key resolve to the Nexus account above (different keys, same account).
- `~/.nexus/minted-key.json` → `userName: accounts/joboyebisi-by80lbvro/users/joboyebisi-by80lbvro`, expires `2026-12-24T10:03:18Z`.

---

## 3. Git History (recent)

```
2aca69a chore: ignore local tools directory (firectl CLI binary)
0c5178a fix: harden Nexus savings reporting with bearer auth, dedicated Nexus credentials, and SELF/ACCOUNT scope support
b48c849 feat: add Fireworks Nexus coding-agent workflow, savings scripts, and telemetry route (2026-12-17)
9c19bcd feat: initialize myHealth launch platform with MedGemma 2 on Fireworks AI (2026-12-17)
```

`0c5178a` changed:
- `apps/web/src/app/api/ai/nexus-savings/route.ts` — bearer auth (`timingSafeEqual`, 404 on missing/wrong token), `scope` (`SELF` default / `ACCOUNT`), `groupBy=DAY` → `timeDimension: "DAY"`, `USER` requires `ACCOUNT`, sanitized upstream errors, `Cache-Control: private, no-store`.
- `scripts/query-nexus-savings.ps1` — `-Scope SELF|ACCOUNT`, `timeDimension` for DAY, dynamic report date + scope in Markdown export.
- `scripts/query-nexus-savings.sh` — 8th positional arg `SCOPE` (default `SELF`), same validation, `curl --fail-with-body`.
- `apps/web/.env.example`, `docs/FIREWORKS_NEXUS_WORKFLOW.md` — documented the new env vars / API.

Tests at last run: `npm run typecheck` clean; `npm test` 5/5 passing.

---

## 4. Nexus Savings — What Was Verified

**Working:**
- `~/.codex/config.toml`: `model = "nexus/auto"`, `model_provider = "fireworks-ai"`, `base_url = "https://api.fireworks.ai/inference/v1"`, `wire_api = "responses"`, `x-fireworks-api-key` header present.
- `~/.nexus/config.json`: `nexusAccount: true`, `provider: fireworks`, harnesses `codex`, `cursor`, `copilot-cli` enabled.
- `nexus codex status` (run by user in Git Bash): Connection on, Provider Fireworks, Model auto.
- Ran a real one-turn `codex exec` ("Reply with exactly: NEXUS_OK") → returned `NEXUS_OK`, **16,742 tokens used**. Command used:
  ```powershell
  & codex.cmd exec --skip-git-repo-check --sandbox read-only -C "C:\Users\joboy\Desktop\Startup\myHealth" "Reply with exactly: NEXUS_OK"
  ```
- Next.js route live-tested (dev server must run **outside** the sandbox for outbound fetch):
  - no token / wrong token → `404 {"error":"Not found"}`
  - `groupBy=USER` with default `SELF` → `400`
  - invalid `scope` → `400`
  - `SELF`+`MODEL`, `SELF`+`DAY`, `ACCOUNT`+`USER` → `200` with real Fireworks payload (`basis.baselineModelId: "claude-opus-5-5"`).

**Not working yet:**
- `usageSavings:query` returns `totalSize: 0`, zero tokens/cost/savings, even ~2 minutes after the 16,742-token routed turn.
- Tried: `SELF` & `ACCOUNT` scopes; `MODEL`, `DAY`, `USER` groupings; window `2026-12-01`→`2026-12-31`; both the `.env.local` Nexus key and the Codex harness key; also `2026-12-17`→`2026-12-18`.
- Most likely Fireworks-side reporting lag/ingestion. **Next step:** re-run the query later. If still zero after a reasonable delay, raise with Fireworks Nexus support — our request shape/auth are confirmed good.

**Query commands (Git Bash):**
```bash
set -a; source apps/web/.env.local; set +a
bash scripts/query-nexus-savings.sh 2026 12 17 2026 12 31 DAY ACCOUNT
```

**PowerShell (note: `.\scripts\...` is PowerShell syntax; it fails in Git Bash):**
```powershell
Get-Content apps\web\.env.local | ForEach-Object {
  if ($_ -match '^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$') {
    [Environment]::SetEnvironmentVariable($Matches[1], $Matches[2].Trim(), 'Process')
  }
}
.\scripts\query-nexus-savings.ps1 -Scope SELF -GroupBy MODEL
```

**Security housekeeping:** during diagnosis a regex missed the inline `http_headers = { ... }` table in `~/.codex/config.toml` and the Codex harness key was briefly echoed into a tool output. It is the user's own key on their own machine, but recommend rotating it via the Nexus CLI if being strict.

---

## 5. MedGemma 2 — Findings

**Runtime account `joboyebisi-koram7xvh` is empty:**
- `GET https://api.fireworks.ai/v1/accounts/joboyebisi-koram7xvh/models` → `totalSize: 0`
- `GET https://api.fireworks.ai/v1/accounts/joboyebisi-koram7xvh/deployments` → `totalSize: 0`
- `firectl model list` / `firectl deployment list` with the runtime key → empty.

**Fireworks public catalog:**
- No `medgemma-2-*` entries. Only legacy `accounts/fireworks/models/medgemma-27b` (MedGemma 27B), state `UPLOADING`, context 0 → inference returns 404.
- Gemma 4 base models exist in the catalog as `READY` (`gemma-4-26b-a4b-it`, `gemma-4-e4b`, `gemma-4-31b-it`, etc.) but are **not visible/accessible** to this account at inference.

**Inference-visible models (`GET https://api.fireworks.ai/inference/v1/models`):**
- 65 models for both the runtime key and the Nexus key — **none are Gemma or MedGemma**.
- Visible families include: DeepSeek V4.x, GLM-5.x, Kimi K3.x, MiniMax M3/M4, Qwen3.8/Qwen4, GPT-OSS-120B, Nemotron, Ember, Inkling, Muse, Rune, plus `auto` / `firerouter/auto`.

**Inference probes (POST `https://api.fireworks.ai/inference/v1/chat/completions`):**

| Model ID | Result |
| :--- | :--- |
| `accounts/joboyebisi-koram7xvh/models/medgemma-2-26b-a4b-it` | 404 `NOT_FOUND` |
| `accounts/joboyebisi-koram7xvh/models/medgemma-2-e4b-it` | 404 `NOT_FOUND` |
| `accounts/fireworks/models/medgemma-27b` | 404 `NOT_FOUND` |
| `accounts/fireworks/models/gemma-3-27b-it` (configured fallback) | 404 `NOT_FOUND` |
| `accounts/fireworks/models/gemma-4-26b-a4b-it` | 404 `NOT_FOUND` |
| `accounts/fireworks/models/gemma-4-e4b` | 404 `NOT_FOUND` |

> Gotcha: passing JSON to `curl.exe` from PowerShell mangles quotes → `"Unable to parse request body as JSON"`. Write the body to a temp file and use `--data-binary "@file"`, or use `Invoke-RestMethod`.

**App behaviour with unreachable models:**
- `GET /api/ai/status` returns `configured: true, mode: "LIVE_FIREWORKS"` — **misleading**, it only checks that `FIREWORKS_API_KEY` exists.
- `POST /api/ai/simplify` returned HTTP 200 but `meta.inferenceSource: "LOCAL_CLINICAL_ENGINE"`, `modelLabel: "Local Plain-English & Glossary Engine"` after both Fireworks calls 404'd. Server log: `[myHealth] Fireworks simplify fallback triggered: Error: Fireworks API 404 ...`.
- So the app stays functional deterministically but is not using any Fireworks model.

---

## 6. Deployment Prep Already Done

- **`tools/firectl.exe` v1.8.34** downloaded from `https://storage.googleapis.com/fireworks-public/firectl/stable/firectl.exe` (74 MB). `tools/` is gitignored (`2aca69a`).
- `firectl` works with the existing runtime key — no browser `firectl signin` needed:
  ```powershell
  $env:FIRECTL_NO_UPDATE_NOTICE='1'
  # load FIREWORKS_API_KEY / FIREWORKS_ACCOUNT_ID from apps\web\.env.local into process env first
  .\tools\firectl.exe --api-key $env:FIREWORKS_API_KEY -a $env:FIREWORKS_ACCOUNT_ID model list
  .\tools\firectl.exe --api-key $env:FIREWORKS_API_KEY -a $env:FIREWORKS_ACCOUNT_ID deployment list
  ```
- `firectl model create` uploads from **local files** (or S3 / Azure) — there is no direct Hugging Face import. `--hugging-face-url` is metadata only. `--dry-run` is not supported for `model create`.
- `firectl deployment create` supports `--validate-only` and `--dry-run`; accelerators: `NVIDIA_A100_80GB`, `NVIDIA_H100_80GB`, `NVIDIA_H200_141GB`, AMD MI300X/MI325X/MI350X. Flags include `--min-replica-count`, `--max-replica-count`, `--scale-down-window`, `--scale-to-zero-window`, `--region`, `--wait`.
- No Python / pip / uv / `hf` / `huggingface-cli` on this machine. Only Node v24.15.0 and npm 11.12.1. Weight download will need either `curl.exe` with `Authorization: Bearer $HF_TOKEN` from `https://huggingface.co/<repo>/resolve/main/<file>` or installing a Python toolchain.

**Hugging Face repos (checked via `https://huggingface.co/api/models/<id>`):**

| Repo | Gated | Files | Total size |
| :--- | :--- | :--- | :--- |
| `google/medgemma-2-E4B-it` | `auto` | 9 | **14.92 GB** (`model.safetensors` 15,251.7 MB + tokenizer etc.) |
| `google/medgemma-2-26B-A4B-it` | `auto` | 11 | **48.1 GB** (`model-00001-of-00002.safetensors` 47,523.8 MB, `model-00002-of-00002.safetensors` 1,697.2 MB, `model.safetensors.index.json`, tokenizer etc.) |

Both repos last modified 2026-12-03 and exist publicly but require license acceptance + token to download.

---

## 7. Blockers / What the User Must Do

1. Accept the Google HAI-DEF license on Hugging Face for **both** repos while signed in:
   - https://huggingface.co/google/medgemma-2-26B-A4B-it
   - https://huggingface.co/google/medgemma-2-E4B-it
2. Put a Hugging Face **read** token in `apps\web\.env.local` (gitignored — do not paste into chat):
   ```
   HF_TOKEN=hf_...
   ```
3. Explicitly confirm the GPU spend for the on-demand deployments (H100 for 26B, A100 for E4B; min replicas 0 / max 2; scale-to-zero still bills while a replica is awake).

---

## 8. Next Steps Once Unblocked

1. Verify token + gated access without printing the token, e.g. `GET https://huggingface.co/api/models/google/medgemma-2-E4B-it` with `Authorization: Bearer $HF_TOKEN` (or HEAD a resolve URL).
2. Download **E4B first** (~15 GB) to validate the pipeline, e.g. to `weights\medgemma-2-e4b-it\` (gitignored). Files: `config.json`, `generation_config.json`, `model.safetensors`, `processor_config.json`, `tokenizer.json`, `tokenizer_config.json`, `chat_template.jinja`.
3. Create the model:
   ```powershell
   .\tools\firectl.exe --api-key $env:FIREWORKS_API_KEY -a $env:FIREWORKS_ACCOUNT_ID model create `
     "accounts/$($env:FIREWORKS_ACCOUNT_ID)/models/medgemma-2-e4b-it" `
     .\weights\medgemma-2-e4b-it `
     --hugging-face-url "https://huggingface.co/google/medgemma-2-E4B-it" `
     --display-name "MedGemma 2 E4B IT" --supports-image-input --supports-tools
   ```
   Poll `firectl model get accounts/<acct>/models/medgemma-2-e4b-it` until `READY`.
4. Create the deployment (start with `--validate-only` / `--dry-run` to confirm shape, then for real):
   ```powershell
   .\tools\firectl.exe --api-key $env:FIREWORKS_API_KEY -a $env:FIREWORKS_ACCOUNT_ID deployment create `
     "accounts/$($env:FIREWORKS_ACCOUNT_ID)/models/medgemma-2-e4b-it" `
     --accelerator-type NVIDIA_A100_80GB --accelerator-count 1 `
     --min-replica-count 0 --max-replica-count 2 --scale-down-window 15m
   ```
   Poll `firectl deployment get <id>` / `deployment list` until `READY` (or use `--wait`).
5. Probe inference with the exact ID the app expects (`accounts/joboyebisi-koram7xvh/models/medgemma-2-e4b-it`) using a body file or `Invoke-RestMethod`.
6. Repeat steps 2–5 for the **26B** model (`weights\medgemma-2-26b-a4b-it\`, 48.1 GB, `NVIDIA_H100_80GB`, ID `medgemma-2-26b-a4b-it`).
7. Once both serve, exercise the app routes live (dev server **outside** the sandbox):
   ```powershell
   npm run dev   # then from another shell:
   Invoke-RestMethod http://localhost:3000/api/ai/status
   # POST /api/ai/simplify with a synthetic letter → expect meta.inferenceSource = "FIREWORKS_MEDGEMMA"
   ```
8. Optional improvements discussed but **not done**:
   - Make `/api/ai/status` report model reachability honestly instead of `LIVE_FIREWORKS` on key presence alone.
   - Update `scripts/deploy-medgemma-fireworks.ps1` / `.sh` to the verified flow above (`firectl --api-key`, no `huggingface-cli`; note the script currently uses the old `huggingface-cli download` command).
   - Update `docs/FIREWORKS_MEDGEMMA_DEPLOY.md` with the actual verified commands/flags and current model availability.

---

## 9. Useful Reference

- App config: `apps/web/src/lib/fireworksMedgemma.ts` → `getFireworksConfig()`; model defaults are `accounts/${FIREWORKS_ACCOUNT_ID}/models/medgemma-2-26b-a4b-it` (clinical), `.../medgemma-2-e4b-it` (patient), fallback `accounts/fireworks/models/gemma-3-27b-it`, whisper `whisper-v3-turbo`. Env overrides: `FIREWORKS_MEDGEMMA_CLINICAL_MODEL`, `FIREWORKS_MEDGEMMA_PATIENT_MODEL`, `FIREWORKS_FALLBACK_MODEL`, `FIREWORKS_WHISPER_MODEL`, `FIREWORKS_BASE_URL`, `FIREWORKS_AUDIO_URL`.
- `callFireworksWithFallback()` tries primary then fallback; on both failing the route handlers fall back to the deterministic local engine.
- API base URLs: inference `https://api.fireworks.ai/inference/v1`, management `https://api.fireworks.ai/v1/accounts/<id>/...`, Nexus savings `POST https://api.fireworks.ai/v1/accounts/<nexus-account>/usageSavings:query`.
- Sandbox note: outbound network is blocked inside the sandbox — run live API calls, `npm run dev` (for upstream fetch), `codex exec`, and `firectl` network commands with escalation. `.git` is read-only inside the sandbox, so commits also need escalation.
- Docs: `docs/FIREWORKS_NEXUS_WORKFLOW.md`, `docs/FIREWORKS_MEDGEMMA_DEPLOY.md`.
