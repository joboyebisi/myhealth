# myHealth — System & AI Architecture

**Created:** 2026-12-17  
**Maintainer:** myHealth Engineering  
**Core Runtime:** Next.js 15 (App Router) · TypeScript 5.8 · Fireworks AI · MedGemma 2

---

## 1. High-Level System Architecture

```mermaid
flowchart LR
    subgraph Client["Client Surfaces (Next.js 15 PWA)"]
        CW["Clinician Workstation (/clinician)\nQueue · 3-Beat Flow · SOAP · FHIR R4"]
        PC["Patient Companion (/companion)\nToday · Visits · Ask · Meds · Vitals"]
        PII_C["Client Stage-1 PII Scrubber\n18-ID HIPAA Safe Harbor + NHS Mod-11"]
        SYNC["Real-Time Care Bus\nBroadcastChannel + Local Persistence\n(Optional Firestore/Postgres Adapter)"]
    end

    subgraph Server["myHealth Secure API Gateway (Next.js Route Handlers)"]
        GUARD["Server Fail-Closed PII & Safety Gate\nRed-Flag 999/911/111 · Non-Diagnostic Guard"]
        ORCH["MedGemma 2 Agentic Orchestrator\nStructured JSON · Vision · Tool Loop"]
        TOOLS["Deterministic Clinical Tools\neGFR · NEWS2 · CHA2DS2-VASc · BMI\nDrug-Drug & Allergy Checker · GS1"]
        FHIR["FHIR R4 Bundle Builder\nComposition · MedicationRequest · Observation"]
    end

    subgraph Fireworks["Fireworks AI (HIPAA BAA · Zero Data Retention)"]
        MG26["MedGemma 2 26B MoE\naccounts/<id>/models/medgemma-2-26b-a4b-it\nClinical Reasoning · Tool Calling · Vision"]
        MG4["MedGemma 2 E4B\naccounts/<id>/models/medgemma-2-e4b-it\nFast Patient Simplification · Edge/Audio"]
        WHISP["Fireworks Whisper v3 Turbo\n/v1/audio/transcriptions (VAD + Alignment)"]
    end

    CW --> PII_C --> GUARD
    PC --> PII_C
    CW <--> SYNC <--> PC
    GUARD --> ORCH
    ORCH <--> TOOLS
    ORCH -->|"Stateless OpenAI-Compat API\n(De-identified Only, ZDR)"| MG26
    ORCH -->|"Low-Latency Tasks"| MG4
    GUARD -->|"Encrypted Audio Stream"| WHISP
    CW --> FHIR
```

---

## 2. MedGemma 2 Agentic Tool-Calling Loop

When a clinician runs **Synthesize & Verify** on a consultation, `/api/ai/synthesize` executes a verifiable multi-step workflow:

1. **Pre-Flight PII Firewall:** Re-runs `detectPotentialPiiLeaks()` on the scrubbed transcript. If any raw NHS number, SSN, email, or phone leaks through, the request is scrubbed/blocked before reaching Fireworks.
2. **Deterministic Pre-Computation + MedGemma 2 Tool Loop:**
   - MedGemma 2 (`google/medgemma-2-26B-A4B-it`) receives the de-identified transcript, wrist/visit bookmarks, patient allergies, and opt-in vitals alongside OpenAI-compatible `tools` definitions:
     - `calculate_clinical_scores` (NEWS2, eGFR CKD-EPI 2021, CHA₂DS₂-VASc, BMI)
     - `check_medication_safety` (Drug-drug interactions, cross-class allergies, duplicate therapy, high-risk anticoagulants)
     - `lookup_clinical_guidelines` (NICE / BNF / AHA evidence references)
   - Whenever MedGemma 2 emits `tool_calls`, the server executes the pure TypeScript functions in `@myhealth/clinical-core`, appends the deterministic `role: "tool"` messages, and collects the final structured JSON response (`response_format: { type: "json_schema" }`).
3. **Evidence Grounding:** Every SOAP claim and extracted medication includes an `evidenceQuote` copied verbatim from the transcript so the clinician UI can highlight provenance on click.
4. **Resilient Fallback Mode:** If `FIREWORKS_API_KEY` is not yet configured or an on-demand MedGemma deployment is sleeping, the orchestrator transparently falls back to either the configured Fireworks serverless fallback model (`FIREWORKS_FALLBACK_MODEL`) or the deterministic `@myhealth/clinical-core` extraction engine—tagging every response with its exact `inferenceSource`, `modelId`, `latencyMs`, and `toolCallsExecuted` audit trace.

---

## 3. Fireworks AI Multimodal & Audio Pipelines

| Capability | Endpoint | Primary Model | Fallback |
| :--- | :--- | :--- | :--- |
| **Consultation SOAP + Agentic Tools** | `POST /api/ai/synthesize` | `MedGemma 2 26B MoE` on Fireworks | Fireworks Serverless / Local Clinical Engine |
| **Multimodal Image & Lab Vision** | `POST /api/ai/vision` | `MedGemma 2 26B MoE` (Gemma 4 Vision) | Local Text/Label Analyzer |
| **Consultation Audio Transcription** | `POST /api/ai/transcribe` | `Fireworks Whisper v3 Turbo` (`audio-turbo`) | Browser Web Speech API |
| **Patient Letter Simplifier & 7-Lang Translation** | `POST /api/ai/simplify` | `MedGemma 2 E4B` / `26B MoE` on Fireworks | Local Plain-English & Glossary Engine |
| **Grounded Patient Q&A** | `POST /api/ai/qa` | `MedGemma 2 E4B` / `26B MoE` on Fireworks | Deterministic Grounded Responder |
| **Provider & Deployment Health** | `GET /api/ai/status` | Live Fireworks config + model telemetry | Local Mode Indicator |

---

## 4. Monorepo Structure

```text
myHealth/
├── docs/
│   ├── PRODUCT_SPEC.md               # Product vision, journeys, clinical safety, design language
│   ├── ARCHITECTURE.md               # System architecture, MedGemma 2 tool loop, API contracts
│   └── FIREWORKS_MEDGEMMA_DEPLOY.md  # Deploying MedGemma 2 26B MoE & E4B on Fireworks AI
├── packages/
│   └── clinical-core/                # Shared, unit-tested clinical safety & domain engine
│       └── src/
│           ├── types.ts              # Shared domain contracts (Encounter, CarePackage, Tools, FHIR)
│           ├── piiFirewall.ts        # 18-ID HIPAA Safe Harbor & UK NHS Mod-11 scrubber
│           ├── redFlagGuard.ts       # Deterministic 999/911/111 & Non-Diagnostic guards
│           ├── clinicalCalculators.ts# Deterministic NEWS2, eGFR, CHA2DS2-VASc, BMI calculators
│           ├── pharmacyVerifier.ts   # GS1 DataMatrix parser, brand/generic & OTC interaction engine
│           ├── clinicalExtractor.ts  # Deterministic SOAP, glossary, guideline citations & parser
│           ├── fhirAdapter.ts        # Confirmed-only FHIR R4 Bundle generator
│           ├── sampleCases.ts        # Rich multi-specialty clinical cases dated 2026-12-17
│           └── clinical-core.test.ts # Comprehensive Vitest test suite
├── apps/
│   └── web/                          # Next.js 15 App Router Web & PWA
│       └── src/
│           ├── app/
│           │   ├── page.tsx          # Editorial landing page + live system status
│           │   ├── clinician/        # Redesigned Clinician Workstation
│           │   ├── companion/        # Redesigned Patient Companion
│           │   └── api/ai/           # Server-side Fireworks AI + MedGemma 2 route handlers
│           ├── components/           # Modular, accessible clinical & patient UI components
│           └── lib/                  # Fireworks client, clinical store, real-time cross-tab sync
├── scripts/
│   ├── deploy-medgemma-fireworks.sh  # Linux/macOS firectl MedGemma 2 upload & deployment script
│   └── deploy-medgemma-fireworks.ps1 # Windows PowerShell firectl deployment script
├── Dockerfile                        # Multi-stage production container (Cloud Run / Docker)
└── package.json                      # npm workspaces root
```
