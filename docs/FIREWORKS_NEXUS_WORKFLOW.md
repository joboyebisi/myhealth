# Fireworks Nexus — Coding Agent Workflow & Savings Reporting

**Created:** 2026-12-17  
**Project:** myHealth (`MedGemma 2` on Fireworks AI)

---

## 1. Two Complementary Fireworks Layers in myHealth

| Layer | Purpose | Endpoint / Tool | Model Option |
| :--- | :--- | :--- | :--- |
| **Engineering / Build Layer** | Accelerate coding, refactoring, and review in your local IDE & coding harness at lower token cost | **Fireworks Nexus** (`nexus.fireworks.ai` / Nexus CLI) | **`auto` (Nexus Auto)** — turn-by-turn routing between Fireworks open models and connected Anthropic/OpenAI/Bedrock accounts (or pinned open model on Enterprise) |
| **Runtime Clinical Product Layer** | Power `myHealth`'s clinician SOAP synthesis, deterministic tool calling, multimodal vision, Whisper STT, and patient simplification | **Fireworks Inference API** (`/inference/v1/chat/completions`, `whisper-v3-turbo`) | **MedGemma 2 26B MoE** (`medgemma-2-26b-a4b-it`) & **MedGemma 2 E4B** (`medgemma-2-e4b-it`) with HIPAA BAA & Zero Data Retention (ZDR) |

---

## 2. Connecting Your Local Coding Harness to Fireworks Nexus

> **Windows Note:** Run the Nexus CLI installer from **Git Bash** (PowerShell can alter shell script line endings). Requires Node.js 22+ (verified on this workstation: Node `v24.15.0`).

### Step 1: Install Nexus CLI & Sign In
```bash
# In Git Bash (Windows) or Terminal (macOS/Linux)
curl -fsSL https://nexus.fireworks.ai/install.sh | bash
nexus login
```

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

# Revert harness config byte-for-byte anytime:
nexus codex off
nexus cursor off
```

---

## 3. Pulling Verifiable Cost & Estimated Savings Reports

After coding through Fireworks Nexus, pull per-model token counts, cache hit rates, actual cost, and estimated savings vs. frontier baseline using our workspace scripts:

### Windows (PowerShell)
```powershell
$env:FIREWORKS_ACCOUNT_ID = "your-account-id"
$env:FIREWORKS_API_KEY    = "fw_your_key"

# Query savings since myHealth project start (2026-12-17) grouped by MODEL
.\scripts\query-nexus-savings.ps1

# Optional: custom date window, group by DAY or USER, and export Markdown report
.\scripts\query-nexus-savings.ps1 -StartYear 2026 -StartMonth 12 -StartDay 17 -EndYear 2026 -EndMonth 12 -EndDay 31 -GroupBy MODEL -OutMarkdown .\docs\nexus-savings-report.md
```

### macOS / Linux (Bash)
```bash
export FIREWORKS_ACCOUNT_ID="your-account-id"
export FIREWORKS_API_KEY="fw_your_key"
bash scripts/query-nexus-savings.sh 2026 12 17 2026 12 18 MODEL
```

### Server API Route (Inside myHealth)
When `FIREWORKS_API_KEY` and `FIREWORKS_ACCOUNT_ID` are set in `apps/web/.env.local`, you can also inspect savings safely server-side:
```text
GET /api/ai/nexus-savings?start=2026-12-17&end=2026-12-18&groupBy=MODEL
```
