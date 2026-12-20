# myHealth

**Calm clinical intelligence. Clear daily care.**

Patients leave a short visit with a letter and a bag of medicines. A wrong dose, or a warning they never heard, can cause real harm. myHealth keeps the clinician in charge: they sign the plan, and that plan is what the patient, the pharmacy check, and the dose reminders use.

> The clinician signs off. Patients get plain letters, dose locks, and pharmacy alerts. Emergencies never reach the model.

---

## 🎧 What a visit looks like

1. **A clinician creates an account** with their own email and opens the visit.
2. **They add a patient** using the email on that patient's account.
3. **The consultation is captured.** A sample recording is available, spoken in two British voices with a pause between each turn.
4. **The clinician signs the plan.** It is written only to that patient's account.
5. **The patient signs in** and sees Today, the letter, and the pharmacy check. No other account can open it.

Google sign-in is not required. The sign-in screen does not list anyone else's name.

---

## 🩺 For clinicians

- **Queue.** Only the patients this clinician added. Another clinician's list is not here.
- **Capture.** Record the room, or play the demo visit. The waveform, bookmarks, and transcript stay on the page.
- **Checked sums.** NEWS2, CKD-EPI 2021 eGFR, CHA₂DS₂-VASc, and BMI run in TypeScript. The model does not do the arithmetic.
- **Sign once.** The SOAP note keeps the line it came from. Signing publishes a FHIR R4 bundle onto that patient's account.

## 🏠 For a patient, at home

- **Today.** The doses for this morning and evening, a lock that blocks a second dose too soon, and a plain note from the doctor.
- **Letter.** The clinic letter in everyday words, with a short glossary, and the same note in Yorùbá, اردو, Español, Polski, ਪੰਜਾਬੀ, or العربية.
- **Ask.** Questions are answered from the signed plan. Chest pain, severe breathlessness, and the other red flags go to 999, 911, or 111, not to the model.
- **Pharmacy.** A box photo, a barcode, or a typed name. The check catches the wrong strength, a modified-release mix-up, and ibuprofen on top of apixaban or ramipril.
- **ICE card.** A high-contrast card for paramedics, including when the phone is offline.

---

## 🔒 Privacy

- The Fireworks key stays on the server. Completions are stateless, with zero data retention.
- Names, NHS numbers, and the other Safe Harbor identifiers are removed in the browser and checked again before anything is sent.
- Calculators, the emergency guard, barcode reading, and the interaction checks live in `@myhealth/clinical-core`. They do not depend on a model being online.

MedGemma on Fireworks is optional. If it is not callable, the local clinical engine still builds the plan.

---

## 📊 Fireworks Nexus

Nexus is the coding-agent route used to build myHealth. It is not the clinical runtime, and patient details are not sent through it.

| | |
| --- | --- |
| Project | **myHealth** |
| Repository | https://github.com/joboyebisi/myhealth |
| Nexus account | `joboyebisi-by80lbvro` |
| Window | 1–20 December 2026 (usage fell on 17 December) |
| Compared with | Claude Opus |
| Spent | $0.36 |
| Opus list price for the same work | $4.41 |
| Estimated saving | **$4.05 (92%)** |
| Cache hit rate | 93.5% |
| Tokens | 467,031 in · 59,707 out · 6,719,233 read from cache |

Routed models: DeepSeek V4 Flash, GLM 5.3, and GLM 5.3 Flash. The breakdown and the query script are in [Fireworks Nexus workflow](docs/FIREWORKS_NEXUS_WORKFLOW.md).

---

## ▶️ Run it locally

```bash
npm install
npm test
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Create a clinician account on [the visit](http://localhost:3000/visit), add a patient by their account email, then sign that patient in on [the companion](http://localhost:3000/companion).

Accounts and signed plans are stored in Supabase (`supabase/patient_records.sql`) when `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are set. On Vercel those two values are required. Locally, the same records sit in `apps/web/data/` until Supabase is connected.

Copy `apps/web/.env.example` to `apps/web/.env.local` only if you want live Fireworks, Firebase email accounts beyond the two demos, or Supabase. The demo above runs without those keys.

Further reading:

- [Product specification](docs/PRODUCT_SPEC.md)
- [Architecture](docs/ARCHITECTURE.md)
- [MedGemma on Fireworks](docs/FIREWORKS_MEDGEMMA_DEPLOY.md)
- [Nexus workflow](docs/FIREWORKS_NEXUS_WORKFLOW.md)

---

myHealth is a clinician-in-the-loop companion. It does not diagnose, and it does not change a prescription on its own. In an emergency, call **999** (UK) or **911** (US).

Licensed under [Apache 2.0](LICENSE). Project started 2026-12-17.
