# Handrail

**AI-assisted clinical handoff and patient referral for healthcare facilities with limited digital infrastructure.**

Handrail helps a sending facility turn patient records into an organised, clinician-reviewed handoff, then securely transfer it to a receiving facility without requiring both facilities to share an EHR.

> **Operational requirements:** Facility administrators must complete the applicable governance and vendor review before enabling external AI processing. Patient-specific consent or another valid legal basis must be recorded before source documents are sent to an external AI provider. AI-generated extraction and summaries are drafts and must be checked against the original records by an authorised clinician.

## Agreed MVP workflow

1. A staff member signs in to their sending facility.
2. They create/select a patient and create a handoff draft for a verified receiving facility.
3. They photograph paper records or upload PDFs and images.
4. AI extracts and organises information from the source documents. The original files remain unchanged.
5. A clinician reviews extracted fields and applies only the information they confirm.
6. AI generates a draft clinical handoff summary, checks documentation quality and flags missing information or discrepancies.
7. An authorised clinician reviews the complete packet and approves it for dispatch.
8. The sender creates an expiring QR locator and a separate one-time PIN.
9. The receiver scans the QR, enters the separate one-time PIN, reviews the full handoff and acknowledges receipt.
10. The sender can see whether the handoff was acknowledged.

The QR contains only an opaque transfer locator, never patient data or the PIN. The receiver does not need a Handrail account, facility profile, staff membership or email verification. The PIN is the receiver’s only access factor and must be shared separately from the QR. Anyone who obtains both may access the transfer until it expires or is revoked; this does not verify professional identity or licensure.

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
- Passcode-only receiver access with a separate QR locator and one-time PIN.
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

- External AI processing is available only after the facility has recorded its governance approval and the patient-specific authorisation basis.
- AI output is a documentation aid, not a diagnosis or treatment recommendation.
- AI-generated content remains a draft until a clinician checks it against the original records.
- Original uploaded documents remain the source of record; extraction never silently overwrites them.
- Facilities remain responsible for confirming that recorded authorisation references correspond to valid consent or another applicable legal basis, and that vendor, privacy and clinical governance requirements are met.

## Security boundaries

- The QR is not sufficient to open patient information.
- The receiver must enter the separate one-time PIN; no receiver email verification or account is required.
- The PIN is stored as a hash, protected by failed-attempt limits, and is single-use.
- Transfers expire and can be revoked.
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

## Repository structure

- `src/`: application screens and MVP components.
- `supabase/migrations/`: database schema and security migrations.
- `supabase/functions/extract-document/`: source document extraction.
- `supabase/functions/analyze-handoff/`: summary, quality and discrepancy analysis.
- `supabase/functions/create-handoff-transfer/`: secure QR/PIN transfer creation.
- `supabase/functions/resolve-handoff-transfer/`: preview, PIN unlock, packet retrieval and acknowledgement.
- `supabase/functions/revoke-handoff-transfer/`: transfer revocation.

Legacy migrations and tables from earlier prototypes are retained for data safety and are not part of the current UI. Do not drop or repurpose them without a separate database dependency and data review.

## Real-world readiness

Handrail is a clinical handoff platform, not a replacement for an EHR. Before deployment in a care setting, each facility must complete the applicable independent security assessment, privacy and regulatory review, clinical governance, consent workflows, retention policy, operational support, backup and clinical validation requirements.
