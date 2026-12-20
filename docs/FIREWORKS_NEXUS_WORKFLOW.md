# Fireworks Nexus — Coding Agent Workflow & Savings Reporting

**Created:** 2026-12-17  
**Project name:** myHealth

Nexus routes the coding agent. It does not see consultations, care plans, or other patient details. Clinical answers stay on the Fireworks inference path, or on the local engine when that path is offline.

## Recorded usage

Queried from the Nexus Usage & Estimated Savings API for account `joboyebisi-by80lbvro`, 1–20 December 2026. All of the usage fell on 17 December. The baseline is Claude Opus list price.

| | Amount |
| --- | --- |
| Actual spend | $0.36 |
| Opus list price | $4.41 |
| Estimated saving | $4.05 (92%) |
| Cache hit rate | 93.5% |
| Input / output tokens | 467,031 / 59,707 |
| Cache reads | 6,719,233 tokens |

| Model | Spend | Opus equivalent | Saving |
| --- | --- | --- | --- |
| DeepSeek V4 Flash | $0.11 | $4.00 | 97% |
| GLM 5.3 | $0.25 | $0.34 | 27% |
| GLM 5.3 Flash | $0.003 | $0.07 | 96% |

---

## 1. Two Complementary Fireworks Layers in myHealth

| Layer | Purpose | Endpoint / Tool | Model Option |
| :--- | :--- | :--- | :--- |
| **Engineering / Build Layer** | Accelerate coding, refactoring, and review in your local IDE & coding harness at lower token cost | **Fireworks Nexus** (`nexus.fireworks.ai` / Nexus CLI) | **`auto` (Nexus Auto)** — turn-by-turn routing between Fireworks open models and connected Anthropic/OpenAI/Bedrock accounts (or pinned open model on Enterprise) |
| **Runtime Clinical Product Layer** | Power `myHealth`'s clinician SOAP synthesis, deterministic tool calling, multimodal vision, Whisper STT, and patient simplification | **Fireworks Inference API** (`/inference/v1/chat/completions`, `whisper-v3-turbo`) | **MedGemma 2 26B MoE** (`medgemma-2-26b-a4b-it`) & **MedGemma 2 E4B** (`medgemma-2-e4b-it`) with HIPAA BAA & Zero Data Retention (ZDR) |

---

## 2. Connecting Your Local Coding Harness to Fireworks Nexus

> **Windows Note:** Run the Nexus CLI installer from **Git Bash**. It requires Node.js 22+. Fireworks also offers [Nexus Desktop](https://docs.fireworks.ai/nexus/desktop) on Windows x64.

### Step 1: Install Nexus CLI & Sign In
```bash
# In Git Bash (Windows) or Terminal (macOS/Linux)
curl -fsSL https://nexus.fireworks.ai/install.sh | bash
nexus login
```

Approve the browser sign-in for your Nexus account. Nexus accounts are separate from Fireworks Platform accounts used for application inference.

### Step 2: Connect Your Installed Harness
Close desktop IDE apps (`Cursor` / `VS Code`) before connecting, then reopen them to see **`auto` (Nexus Auto)** in the model picker:

```bash
# Connect Codex CLI
nexus codex

# Connect Cursor IDE
nexus cursor

# Connect VS Code Chat
nexus vscode

# (Optional) Connect Claude Code
nexus claude
```

### Step 3: Choose Your Model Option
- **`auto` (Recommended Default):** Nexus Auto dynamically routes each turn—sending routine edits/tests/boilerplates to fast Fireworks open models while preserving closed-model fallback on your connected provider key when needed, with cache-aware routing.
- **Specific Open Model (Enterprise):** Select a pinned Fireworks open model directly in the picker and optionally enforce **US-only inference** + per-user spend caps in Fireworks Enterprise Controls.

### Step 4: Verify Status or Restore Original Settings
```bash
nexus codex status
nexus cursor status

# Disconnect and restore settings managed by Nexus:
nexus codex off
nexus cursor off
```

---

## 3. Pulling Verifiable Cost & Estimated Savings Reports

After coding through Fireworks Nexus, use an authorized Nexus account key with these scripts to query usage, public list-price cost, and estimated savings against the baseline model. Reports default to personal usage (`SELF`). Account admins can use `-Scope ACCOUNT` in PowerShell, pass `ACCOUNT` as the eighth Bash argument, or add `scope=ACCOUNT` to the route query. Grouping by user requires account scope. See the [Query Usage Savings API](https://docs.fireworks.ai/api-reference/query-usage-savings).

### Windows (PowerShell)
```powershell
$env:FIREWORKS_NEXUS_ACCOUNT_ID = "your-account-id"
$env:FIREWORKS_NEXUS_API_KEY    = "fw_your_key"

# Query savings since myHealth project start (2026-12-17) grouped by MODEL
.\scripts\query-nexus-savings.ps1

# Optional: custom date window, group by DAY or USER, and export Markdown report
.\scripts\query-nexus-savings.ps1 -StartYear 2026 -StartMonth 12 -StartDay 17 -EndYear 2026 -EndMonth 12 -EndDay 31 -GroupBy MODEL -OutMarkdown .\docs\nexus-savings-report.md
```

### macOS / Linux (Bash)
```bash
export FIREWORKS_NEXUS_ACCOUNT_ID="your-account-id"
export FIREWORKS_NEXUS_API_KEY="fw_your_key"
bash scripts/query-nexus-savings.sh 2026 12 17 2026 12 18 MODEL
```

### Server API Route (Inside myHealth)
Set `FIREWORKS_NEXUS_API_KEY`, `FIREWORKS_NEXUS_ACCOUNT_ID`, and a separate random `NEXUS_SAVINGS_ACCESS_TOKEN` in `apps/web/.env.local`. Send the access token only from a trusted reporting client:
```text
GET /api/ai/nexus-savings?start=2026-12-17&end=2026-12-18&groupBy=MODEL
Authorization: Bearer <NEXUS_SAVINGS_ACCESS_TOKEN>
```
