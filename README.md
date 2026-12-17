# myHealth

**Calm clinical intelligence. Clear daily care.**  
*Project Started: 2026-12-17*

**myHealth** is a connected Clinician Workstation and Patient Care Companion powered by **Google MedGemma 2** (`google/medgemma-2-26B-A4B-it` & `google/medgemma-2-E4B-it`) deployed on **Fireworks AI** (HIPAA BAA & Zero Data Retention).

Evolving from our earlier prototype (`peonies`), myHealth upgrades both the clinical intelligence backbone and the end-to-end human experience for clinicians, patients, and carers.

---

## Key Capabilities

### Clinician Workstation (`/clinician`)
- **Smart Clinic Queue:** View today's schedule alongside pre-visit patient signals—home BP/vitals flags, logged side effects, uploaded symptom photos, and patient agenda questions—before entering the room.
- **3-Beat Encounter Flow:** Move calmly through **1. Capture → 2. MedGemma Review → 3. Sign & Publish**.
- **Ambient Capture & Whisper v3 Turbo:** Live consultation recording with real-time waveform, timestamped clinical bookmarks, Fireworks Whisper transcription, and browser dictation fallback.
- **MedGemma 2 Multimodal Vision Intake:** Analyze dermatology photos, radiology snapshots, lab reports, and clinic letters with clinician-in-the-loop verification.
- **Deterministic MedGemma 2 Agentic Tools:** MedGemma 2 invokes verified TypeScript calculators (**RCP NEWS2**, **CKD-EPI 2021 eGFR**, **CHA₂DS₂-VASc**, **BMI**) and drug-allergy/interaction audits—never relying on LLM mental math.
- **Evidence-Linked SOAP & FHIR R4 Export:** Click any SOAP claim to highlight its verbatim transcript quote; sign off once to generate a validated **FHIR R4 Bundle** (`Composition`, `MedicationRequest`, `Observation`, `DiagnosticReport`) and push the care plan live to the patient.

### Patient Companion (`/companion`)
- **Calm Daily Home (`Today`):** Clear adherence ring, daily medicines with **1-tap Mark Taken**, deterministic **anti-double-dose cooldown protection**, plain-language doctor takeaways with spoken read-aloud, and quick side-effect sharing straight to the clinician's queue.
- **Visits & Letters (`Visits & Letters`):** Simplify hospital letters and lab reports into plain everyday language with **7-language instant translation** (`English`, `Yorùbá`, `اردو`, `Español`, `Polski`, `ਪੰਜਾਬੀ`, `العربية`), tappable medical glossary, and suggested next-visit questions.
- **Grounded Voice & Text Q&A (`Ask myHealth`):** Ask follow-up questions strictly grounded in confirmed records with inline citations, guarded synchronously by a deterministic **999 / 911 & 111 Red-Flag Emergency Interceptor** and **Non-Diagnostic Safety Boundary**.
- **Offline + Multimodal Pharmacy Shield (`Pharmacy Shield`):** Verify prescription pickups or OTC medicines via box photo (MedGemma 2 Vision), GS1 DataMatrix 2D barcode (expiry/batch), or text—catching wrong strengths, modified-release mismatches, cross-class allergies, and dangerous OTC interactions (e.g., NSAIDs + Apixaban/Ramipril) with a pharmacist script.
- **Home Vitals, Pre-Visit Brief & Offline Emergency ICE Card (`Vitals & ICE`):** Log vitals and pre-visit questions/photos synced live to the clinician, plus an always-available high-contrast ICE card for paramedics.

---

## Privacy & Clinical Safety Architecture

- **Server-Side Fireworks Gateway:** `FIREWORKS_API_KEY` stays strictly on the server (`/api/ai/*`); all completions use stateless `/inference/v1/chat/completions` enforcing Fireworks **Zero Data Retention (ZDR)**.
- **2-Layer HIPAA Safe Harbor Firewall:** 18-identifier + UK NHS Mod-11 scrubber runs locally in the browser **and** is re-verified server-side before any outbound inference.
- **Deterministic Safety Guards:** Emergency triage, non-diagnostic boundaries, clinical calculators, GS1 parsing, and pharmacy interactions execute deterministically in `@myhealth/clinical-core`.

---

## Quick Start

```bash
# 1. Install workspace dependencies
npm install

# 2. Run clinical safety, calculator, pharmacy & FHIR R4 unit tests
npm test

# 3. Configure Fireworks AI + MedGemma 2 (optional — works out-of-the-box in deterministic sandbox mode)
cp apps/web/.env.example apps/web/.env.local

# 4. Start myHealth web app
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) to explore both `/clinician` and `/companion` (open them side-by-side in two tabs to experience real-time Care Plan publishing and Pre-Visit Signal syncing!).

---

## Documentation

- [Product Specification & UX Blueprint](docs/PRODUCT_SPEC.md)
- [System & AI Architecture](docs/ARCHITECTURE.md)
- [Deploying MedGemma 2 on Fireworks AI](docs/FIREWORKS_MEDGEMMA_DEPLOY.md)
- [Fireworks Nexus Coding-Agent Workflow & Savings Reporting](docs/FIREWORKS_NEXUS_WORKFLOW.md)

### Fireworks Nexus Coding-Agent Setup & Savings Tracking

Connect local coding harnesses (`codex`, `cursor`, `vscode`, `claude`) to **Fireworks Nexus** (`auto` or pinned open models) and pull verifiable per-model savings reports since `2026-12-17`:

```bash
# Install & sign in (use Git Bash on Windows)
curl -fsSL https://nexus.fireworks.ai/install.sh | bash
nexus login
nexus codex   # or: nexus cursor / nexus vscode / nexus claude
```

```powershell
# Pull per-model cost, cache hit rate & estimated savings
.\scripts\query-nexus-savings.ps1 -GroupBy MODEL
```

---

> **Clinical Safety Notice:** myHealth is a clinician-in-the-loop care and medication safety companion. It does not autonomously diagnose conditions or modify prescriptions. In a medical emergency, call **999** (UK) or **911** (US).

Licensed under [Apache 2.0](LICENSE) · Initiated 2026-12-17.
