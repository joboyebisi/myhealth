# myHealth — Product Specification & UX Blueprint

**Project Start Date:** 2026-12-17  
**Version:** 1.0.0  
**Status:** Launch Engineering Build  
**AI Foundation:** Google MedGemma 2 (`google/medgemma-2-26B-A4B-it` & `google/medgemma-2-E4B-it`) deployed on **Fireworks AI** (HIPAA BAA / Zero Data Retention)

---

## 1. Executive Vision

**myHealth** closes the dangerous gap between the 10-minute clinical consultation and the 99% of health decisions patients make at home and at the pharmacy counter.

Evolving from our earlier prototype (`peonies`), **myHealth** re-engineers both the **intelligence backbone** and the **human experience**:

1. **Domain-Native Clinical AI (MedGemma 2 on Fireworks AI):** Replaces generic cloud LLMs with Google's December 2026 open-weight **MedGemma 2** family hosted on Fireworks AI's ultra-low-latency, HIPAA/BAA-aligned, Zero Data Retention (ZDR) inference infrastructure—unlocking native medical multimodal vision (dermatology, radiology reports, medication packaging, lab sheets), native agentic clinical tool calling, and inline citation grounding.
2. **Calm, Zero-Friction Clinician Workstation:** Replaces cluttered single-page forms and exposed technical jargon with a focused **3-Beat Encounter Flow** (*Capture → MedGemma Co-Pilot Review → Sign-Off & Publish*), ambient pre-visit patient signals, interactive evidence-linked SOAP notes, and transparent deterministic clinical calculators.
3. **Human-Centered Patient Companion:** Replaces tab-heavy developer tooling with a warm, accessible **Daily Care Home** structured around real patient moments (*Today's Care*, *Visits & Letters*, *Ask myHealth*, *Meds & Pharmacy Shield*, *Vitals & Pre-Visit Prep*), supporting 7 languages, natural voice read-aloud, offline Emergency ICE cards, and multimodal pharmacy pack verification.

---

## 2. Target Users & Improved User Journeys

### 2.1 Clinician Journey (Primary Care GP, Specialist, Nurse Practitioner)

| Phase | Legacy Friction (Peonies) | myHealth 2026 Launch Experience |
| :--- | :--- | :--- |
| **Pre-Visit** | Clinician starts cold with empty roster form; no visibility into patient updates. | **Smart Clinic Queue** surfaces today's appointments with unread wearable vitals flags, patient-logged side effects, pre-visit questions, and uploaded skin/lab photos before entering the room. |
| **During Visit** | Multi-step manual pairing, separate consent toggles, separate transcribe/scrub/synthesize buttons. | **Beat 1 — Capture:** 1-click consent + live mic/device capture with real-time waveform, timestamped clinical bookmarks, and drag-and-drop multimodal uploads (dermatology photos, lab PDFs, clinic letters). |
| **Post-Visit Synthesis** | Opaque text output; manual hunting through transcript to verify accuracy. | **Beat 2 — MedGemma Co-Pilot Review:** Automatic background 2-stage HIPAA Safe Harbor de-identification (inspectable via subtle shield badge). Side-by-side **Evidence-Linked SOAP Editor** where clicking any claim highlights the exact transcript quote. **Agentic Tool Drawer** shows deterministic MedGemma 2 calculator outputs (eGFR, CHA₂DS₂-VASc, NEWS2, BMI) and drug-allergy checks. |
| **Sign-Off & EHR Export** | Separate manual export; patient receives static dump. | **Beat 3 — Sign-Off & Publish:** Single **"Sign & Publish Care Plan"** action locks the encounter, generates a validated **FHIR R4 Bundle** (`Composition`, `MedicationRequest`, `Observation`, `DiagnosticReport`), and pushes a plain-language, translated care plan live to the patient's companion. |

### 2.2 Patient & Carer Journey

| Moment | Legacy Friction (Peonies) | myHealth 2026 Launch Experience |
| :--- | :--- | :--- |
| **Morning Routine** | Had to navigate nested Meds/Watch tabs to see what to take. | **Today Home:** Immediately highlights the next due dose with a single **"Mark Taken"** button, deterministic anti-double-dose cooldown lock, visual adherence ring, and plain-language daily priorities. |
| **Reading a Hospital Letter** | Exposed technical model/firewall controls beside complex input boxes. | **Visits & Letters:** Upload a photo/PDF or paste any letter. MedGemma 2 extracts text, strips identifiers, translates into 7 languages (`en`, `yo`, `ur`, `es`, `pl`, `pa`, `ar`), builds a tappable **Plain-English Medical Glossary**, and generates a checkable **Top 3 Questions for Next Visit**. |
| **At the Pharmacy Counter** | Required manual text entry or raw barcode strings. | **Pharmacy Shield:** Scan GS1 DataMatrix 2D barcodes OR snap/upload a photo of the medicine box (MedGemma 2 vision OCR) OR check an OTC medicine against active prescriptions and allergies. Returns a high-contrast traffic-light verdict (**Safe Match**, **Ask Pharmacist**, **Stop — Do Not Take**) plus a ready-to-read pharmacist script. |
| **Worried at Home (11 PM)** | Generic Q&A without clear provenance. | **Ask myHealth (Voice & Text):** Deterministic **999 / 911 & 111 Red-Flag Emergency Interceptor** and **Non-Diagnostic Safety Boundary** execute *before* any LLM call. Grounded MedGemma 2 answers attach inline record badges (*Visit Summary*, *Confirmed Meds*, *Lab Report*) and include one-tap spoken audio read-aloud. |
| **Preparing for Next Appointment** | No closed feedback loop back to clinician. | **Vitals & Pre-Visit Brief:** Log BP, HR, SpO2, glucose, side effects, and upload a symptom photo; toggle **"Share with Clinician"** to sync straight into the clinician's Smart Queue. Offline **Emergency ICE Card** always accessible in one tap. |

---

## 3. Clinical Safety & Regulatory Guardrails

> **Intended Use Notice:** myHealth is a clinical documentation, patient comprehension, and medication safety companion. In alignment with Google's Health AI Developer Foundations (HAI-DEF) terms for MedGemma 2, myHealth does **not** autonomously diagnose medical conditions or alter prescribed therapy. Every clinical plan requires clinician sign-off.

1. **Fail-Closed HIPAA Safe Harbor De-Identification (45 CFR § 164.514(b)(2)) & UK GDPR:**
   - Deterministic 18-identifier scrubber (Names, UK NHS Mod-11 numbers, US SSNs, DOBs/Dates, UK Postcodes, US ZIPs, Phones, Emails, MRNs, Addresses, URLs/IPs) runs locally in the browser **and** is re-verified server-side before any prompt reaches Fireworks AI.
2. **Fireworks AI Zero Data Retention (ZDR) & US Inference Controls:**
   - All Fireworks requests use stateless `/inference/v1/chat/completions` with `store: false` semantics and server-side API keys (`FIREWORKS_API_KEY` is never exposed to browsers).
3. **Deterministic Pre-LLM Safety Interceptors:**
   - **Emergency Red-Flag Interceptor:** Synchronous regex/clinical trigger detection for chest pain, severe dyspnea, anaphylaxis, FAST stroke signs, self-harm, severe hemorrhage, or double-dosing immediately halts LLM inference and surfaces 999 / 911 / 111 emergency actions + ICE Card.
   - **Non-Diagnostic Boundary Guard:** Blocks requests asking AI to diagnose new conditions or alter prescription doses, redirecting safely to the clinician or pharmacist.
   - **Deterministic Clinical Calculators & Pharmacy Rules:** Drug-drug interactions, allergy cross-reactivity, GS1 DataMatrix expiry/batch parsing, dose cooldown anti-double-dosing, eGFR, NEWS2, CHA₂DS₂-VASc, and BMI run deterministically in TypeScript—never approximated by LLM token prediction.

---

## 4. Visual & Accessibility Design Language

- **Aesthetic:** *Calm Clinical Editorial* — warm alabaster canvas (`#F7F9F8`), crisp elevated paper surfaces (`#FFFFFF`), deep clinical teal primary (`#0B6B63`), reassuring sage tints (`#E9F4F2`), high-legibility obsidian ink (`#0F1D1E`), warm amber cautions (`#B45309`), and unmistakable clinical crimson alerts (`#BE123C`).
- **Typography:** Plus Jakarta Sans (UI & patient copy) + Instrument Serif / crisp editorial headings + tabular numerals (`tabular-nums`) for all vitals, dosages, and lab values.
- **Accessibility (WCAG 2.1 AA+):** Minimum 44×44px touch targets for patients, high-contrast traffic-light verdicts with icons (never color-only), reduced-motion support, spoken read-aloud for every patient summary/answer, and large-text friendly layouts.
