# myHealth

MyHealth uses AI to turn doctor visits into simple, clear care plans. It helps doctors take notes and checks prescriptions for safety, while keeping patients informed every day.

> The clinician signs off. Patients get plain letters, dose locks, and pharmacy alerts. Emergencies never reach the model.

Live: [myhealth-sigma.vercel.app](https://myhealth-sigma.vercel.app) · Walkthrough: [docs/demo/myhealth-demo.mp4](docs/demo/myhealth-demo.mp4) · Code: [github.com/joboyebisi/myhealth](https://github.com/joboyebisi/myhealth)

---

## 🎧 What a visit looks like

1. **The clinician signs in** with their own email and opens an empty list.
2. **They add a patient** by the email on that patient's account.
3. **The consultation is captured.** A demo recording, in two British voices, is there to play.
4. **The clinician reads the draft and signs it.** The plan is written to that patient's account.
5. **The patient signs in** and sees Today, the letter, and the pharmacy check. That account is the only one that can open it.

## 🎙️ Recorded visit

The consultation you can upload is [apps/web/public/demo/sample-visit.wav](apps/web/public/demo/sample-visit.wav). On the visit page, **Upload audio** takes that file. **Use demo visit** plays the same recording.

Two British voices. The clinician notes a home blood pressure of 148 over 88, tells the patient to leave ibuprofen and Nurofen on the shelf, and continues three medicines:

- Apixaban 5 mg, twice a day
- Bisoprolol 2.5 mg, each morning
- Ramipril 5 mg, each morning

Chest pain, severe breathlessness, or sudden facial weakness means call 999.

After the transcript appears, choose **Create care plan**, then **Share with patient**. Sign out, open the companion as that patient, and check **Today**, **Visits & Letters**, and **Pharmacy Shield**. The Nurofen check should stop the box.

A narrated walkthrough of those screens is [docs/demo/myhealth-demo.mp4](docs/demo/myhealth-demo.mp4).

---

## 🩺 For clinicians

- **Queue.** The patients this clinician added, and no one else's.
- **Capture.** Record the room, or play the demo visit. Waveform, bookmarks, and transcript stay on the page.
- **Checked sums.** NEWS2, CKD-EPI 2021 eGFR, CHA₂DS₂-VASc, and BMI run in TypeScript.
- **Sign once.** Each line in the note keeps the words it came from. Signing publishes a FHIR R4 bundle to that patient's account.

## 🏠 For a patient, at home

- **Today.** Morning and evening doses, a lock that blocks a second dose too soon, and a plain note from the doctor.
- **Letter.** The clinic letter in everyday words, a short glossary, and the same note in Yorùbá, اردو, Español, Polski, ਪੰਜਾਬੀ, or العربية.
- **Ask.** Answers come from the signed plan. Chest pain, severe breathlessness, and the other red flags go to 999, 911, or 111.
- **Pharmacy.** A box photo, a barcode, or a typed name. The check catches the wrong strength, a modified-release mix-up, and ibuprofen on top of apixaban or ramipril.
- **ICE card.** A high-contrast card for paramedics, including when the phone is offline.

---

## 🧰 Built on

**Tech stack**

- Next.js 15
- React 19
- TypeScript
- Tailwind CSS 4
- Firebase Authentication
- Supabase Postgres
- Vercel
- FHIR R4
- `@myhealth/clinical-core`

**AI models**

- Fireworks Whisper v3 Turbo
- Google MedGemma 2 26B MoE, on Fireworks
- Google MedGemma 2 E4B, on Fireworks
- Google EmbeddingGemma for Biomedicine, on Hugging Face
- DeepSeek V4 Flash, GLM 5.3, and GLM 5.3 Flash, on Fireworks Nexus

---

## 🔒 Privacy

- The Fireworks key stays on the server. Completions are stateless, with zero data retention.
- Names, NHS numbers, and the other Safe Harbor identifiers are removed in the browser and checked again before anything is sent.
- Calculators, the emergency guard, barcode reading, and the interaction checks live in `@myhealth/clinical-core`. They keep working when the model is offline.

On Vercel, Supabase is required. A serverless disk does not keep accounts.

---

## 📊 Fireworks Nexus

Nexus is how the code was written. The figures below are from account `joboyebisi-by80lbvro`.

| | |
| --- | --- |
| Project | **myHealth** |
| Repository | https://github.com/joboyebisi/myhealth |
| Window | 1–20 December 2026 (usage fell on 17 December) |
| Compared with | Claude Opus |
| Spent | $0.36 |
| Opus list price for the same work | $4.41 |
| Estimated saving | **$4.05 (92%)** |
| Cache hit rate | 93.5% |
| Tokens | 467,031 in · 59,707 out · 6,719,233 read from cache |

Screenshots: [savings](docs/evidence/nexus-savings.png) · [usage](docs/evidence/nexus-usage.png). The query script is in [Fireworks Nexus workflow](docs/FIREWORKS_NEXUS_WORKFLOW.md).

---

## ▶️ Run it locally

```bash
npm install
npm test
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Create a clinician account on [the visit](http://localhost:3000/visit), add a patient by their account email, then sign that patient in on [the companion](http://localhost:3000/companion).

Accounts and signed plans are stored in Supabase (`supabase/patient_records.sql`) when `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are set. Locally, the same records sit in `apps/web/data/` until Supabase is connected.

Copy `apps/web/.env.example` to `apps/web/.env.local` for live Fireworks, Firebase email sign-in, or Supabase.

Further reading:

- [Product specification](docs/PRODUCT_SPEC.md)
- [Architecture](docs/ARCHITECTURE.md)
- [MedGemma on Fireworks](docs/FIREWORKS_MEDGEMMA_DEPLOY.md)
- [Nexus workflow](docs/FIREWORKS_NEXUS_WORKFLOW.md)

---

myHealth documents the visit, explains it, and checks the medicine. Diagnosis, and any change to a prescription, stay with the clinician. In an emergency, call **999** (UK) or **911** (US).

Licensed under [Apache 2.0](LICENSE). Project started 2026-12-17.
