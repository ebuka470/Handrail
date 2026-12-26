# Handrail

**AI-assisted clinical handoff and patient referral for healthcare facilities with limited digital infrastructure.**

Handrail helps a sending facility turn patient records into an organised, clinician-reviewed handoff, then securely transfer it to a receiving facility without requiring both facilities to share an EHR.

> **Hackathon prototype only. Use synthetic patient data exclusively. Do not enter real patient information or use this system for real clinical care.** The product has not undergone the clinical, privacy, regulatory or independent security validation required for real-world deployment.

## Agreed MVP workflow

1. A staff member signs in to their sending facility.
2. They create/select a patient and create a handoff draft for a verified receiving facility.
3. They photograph paper records or upload PDFs and images.
4. AI extracts and organises information from the source documents. The original files remain unchanged.
5. A clinician reviews extracted fields and applies only the information they confirm.
6. AI generates a draft clinical handoff summary, checks documentation quality and flags missing information or discrepancies.
7. An authorised clinician reviews the complete packet and approves it for dispatch.
8. The sender creates an expiring QR locator and a separate one-time PIN.
9. The receiver scans the QR, verifies the exact email designated by the sender through a one-time magic link, enters the PIN, reviews the full handoff and acknowledges receipt.
10. The sender can see whether the handoff was acknowledged.

The QR contains only an opaque transfer locator, never patient data or the PIN. The receiver does not need a Handrail account, facility profile or staff membership. Email verification confirms control of the designated mailbox; it does not prove employment, professional role or licensure. The PIN is a separate transfer factor.

## Included in this MVP

- Staff sign-in and sending-facility setup.
- Facility staff roles and invitations for access administration.
- Patient records scoped to the sending facility.
- Verified receiving-facility directory search.
- Handoff draft creation and structured clinical fields.
- Mobile camera capture and PDF/image upload.
- Private document storage.
- AI document extraction with source excerpts, confidence and warnings.
- Human review before extracted values are applied to a handoff.
- AI handoff summary, documentation-quality checks and discrepancy detection.
- Human clinician approval before dispatch.
- QR locator + separate PIN, expiry and revocation.
- One-time email-link verification for the sender-designated recipient.
- Full packet access and receipt acknowledgement.
- Basic in-app notifications and receipt status.
- Supabase Row Level Security and server-side permission checks.

## Explicitly outside this MVP

- Offline encrypted transfer bundles or offline acknowledgement queues.
- FHIR/EHR interoperability.
- Patient portal or patient self-service.
- Follow-up/care-plan timelines or appointment scheduling.
- Device-key enrolment or cryptographic institutional device trust.
- Billing, pharmacy, laboratory or hospital-management functions.
- AI diagnosis, treatment recommendations, triage decisions or autonomous dispatch.
- Full offline synchronisation.
- Facility directory review-request workflows in the sender UI.

## AI and clinical safety

- This prototype is restricted to synthetic demonstration records.
- AI output is a documentation aid, not a diagnosis or treatment recommendation.
- AI-generated content remains a draft until a clinician checks it against the original records.
- Original uploaded documents remain the source of record; extraction never silently overwrites them.
- The facility AI governance and patient-specific demo authorisation gates are demo safeguards, not valid real-world consent or regulatory approval.

## Security boundaries

- The QR is not sufficient to open patient information.
- The receiver must verify the exact sender-designated email and enter the separate one-time PIN.
- The PIN is stored as a hash, protected by failed-attempt limits, and is single-use.
- Transfers expire and can be revoked.
- The receiver's email verification does not independently verify their professional identity or licence.
- Patient documents are stored in a private Supabase Storage bucket.
- Browser code uses only the Supabase publishable key. Service-role and Gemini secrets remain server-side.

## Technology

- React, TypeScript, Vite and Tailwind CSS.
- Supabase PostgreSQL, Auth, Row Level Security, private Storage and Edge Functions.
- Gemini multimodal API for document extraction and handoff intelligence.
- QR generation and camera scanning for receiving.
- Vercel frontend hosting.

## Local development

1. Use Node.js 22 or later.
2. Install dependencies: `npm install`.
3. Copy `.env.example` to `.env`.
4. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`.
5. Run `npm run dev`.

Validate with:

```bash
npm run build
npm test
```

Configure these Supabase Edge Function secrets:
- `GEMINI_API_KEY`
- `GEMINI_MODEL` (optional)

Never put a Supabase service-role key or Gemini API key in Vite/browser variables.

## Receiving email setup

The receiver flow sends a Supabase Auth magic link to the exact email designated by the sender. Configure the receive-route redirect URLs in **Supabase Dashboard → Authentication → URL Configuration**:

- Site URL: `https://handrail-sepia.vercel.app`
- Production receive route: `https://handrail-sepia.vercel.app/receive**`
- Vercel preview receive routes: `https://*-ebuka-chukwukas-projects.vercel.app/receive**`
- Local development: `http://localhost:5173/receive**`

To send magic links to external recipient addresses, configure a custom SMTP provider in **Authentication → SMTP Settings**. Supabase's default SMTP is restricted to pre-authorised team addresses. Do not disable email confirmation to bypass this requirement.

## Repository structure

- `src/`: application screens and MVP components.
- `supabase/migrations/`: database schema and security migrations.
- `supabase/functions/extract-document/`: source document extraction.
- `supabase/functions/analyze-handoff/`: summary, quality and discrepancy analysis.
- `supabase/functions/create-handoff-transfer/`: secure QR/PIN transfer creation.
- `supabase/functions/resolve-handoff-transfer/`: preview, verification, packet retrieval and acknowledgement.
- `supabase/functions/revoke-handoff-transfer/`: transfer revocation.

Legacy migrations and tables from earlier prototypes are retained for data safety and are not part of the current UI. Do not drop or repurpose them without a separate database dependency and data review.

## Real-world readiness

Handrail is not a certified EHR or clinical system. Real-world use would require independent threat modelling and penetration testing, privacy and regulatory assessment, clinical governance, valid consent workflows, retention policy, operational support, backups and clinical validation. Until those gates are met, use synthetic data only.
