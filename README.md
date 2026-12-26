# Handrail

**AI-assisted clinical handoff and patient referral for healthcare facilities with limited digital infrastructure.**

Handrail turns paper-based or fragmented patient records into organised clinical handoffs, checks the documentation, and transfers the packet to a receiving facility with a low-friction QR + PIN flow.

> **Development status:** Hackathon/demo build only. Use synthetic patient data exclusively. Do not enter real patient information or use this system for real clinical care. It has not undergone the clinical, privacy, regulatory or independent security validation required for deployment.

## MVP workflow

1. An authorised staff member signs in and selects their facility.
2. They create a patient record and a handoff to a verified destination facility. If a destination is not listed, a facility owner/admin can request a one-time official directory check; this is not repeated for each transfer.
3. They photograph or upload supporting documents (PDF, JPEG, PNG or WebP).
4. AI can extract and organise source information after facility governance approval and patient-specific authorisation.
5. A clinician reviews extracted fields and approves the current handoff version.
6. AI can generate a draft handoff summary, documentation-quality findings and possible discrepancies for human review.
7. The sender dispatches the handoff and creates an expiring QR locator plus a separate one-time PIN.
8. The receiver scans the QR, verifies the sender-designated work email through a one-time magic link, enters the separate PIN, reviews the packet and optionally supplies their name, role and facility before acknowledging receipt. No facility profile, staff workspace or facility-membership onboarding is required.
9. The sender sees access and acknowledgement events in the dashboard and notification centre.

The QR contains only a high-entropy transfer locator. It does not contain patient data. The sender-designated recipient email is stored on the transfer and shown in masked form in the preview. The receiver must verify control of that exact mailbox through a one-time magic link and then enter the separate PIN. The PIN is stored as a salted hash, is single-use, and is protected by failed-attempt limits. Access grants expire and can be revoked.

## MVP scope

### Included
- Staff email/password authentication and profiles.
- Facility profiles, staff roles, invitations and facility administration.
- Owner/admin-only one-time facility directory listing requests and official verification.
- Patient records scoped to the sending facility.
- Structured referral/handoff creation and versioning.
- Mobile camera capture and PDF/image uploads.
- Private Supabase Storage and server-side document registration.
- AI document extraction with source excerpts, confidence and warnings.
- Human review before AI-extracted information is applied to a handoff.
- AI-generated handoff summary, missing-information checks and discrepancy detection.
- QR + one-time PIN transfer with expiry, rate limits and revocation.
- Low-friction receiving through one-time email-link verification plus a separate PIN; no facility profile, staff workspace or facility-membership onboarding.
- Handoff access and acknowledgement tracking.
- In-app staff notifications and audit events.
- Row Level Security and role-based database permissions.

### Explicitly outside the MVP
- Offline encrypted file bundles and offline acknowledgement queues.
- FHIR/EHR interoperability.
- Patient portal and patient self-service.
- Follow-up/care-plan timelines.
- Device-key enrolment and cryptographic institutional device trust.
- Appointment scheduling, billing, pharmacy, laboratory and hospital-management functions.
- AI diagnosis, treatment recommendations or autonomous clinical decisions.
- Full offline synchronisation.

## Important security boundaries

- A receiving user does not need a pre-existing Handrail account, facility profile, staff workspace or facility-membership onboarding. The one-time magic-link flow creates a minimal Supabase Auth identity so the verified mailbox can be bound to the transfer. The destination facility must still be independently verified before a referral can be created.
- The email link verifies control of the sender-designated mailbox and the PIN is a separate transfer factor. Together they do **not** independently prove a receiver's employment, role or professional licence.
- Receiver name, role and facility details are optional and self-reported. They are recorded for the audit trail, not treated as verified credentials.
- AI processing is blocked unless the sending facility has recorded governance approval and the patient has a valid, documented authorisation. This guard applies to extraction and handoff intelligence.
- AI output is a documentation aid only. It must be checked against original records by an appropriately qualified clinician. It must not diagnose or recommend treatment.
- Original uploaded documents remain the source of record. Extracted values and AI summaries never silently overwrite them.
- Patient documents are stored in a private bucket. Browser code uses only a Supabase publishable key; service-role credentials stay server-side.
- Transfer secrets are never placed in the QR as patient data. PIN verification is rate-limited, the access grant is short-lived, and senders can revoke active transfers.

## Technology

- React 19, TypeScript, Vite and Tailwind CSS.
- Supabase PostgreSQL, Auth, Row Level Security, private Storage and Edge Functions.
- Gemini multimodal API for document extraction and handoff intelligence.
- QR generation and camera scanning for receiving.
- Vercel for frontend deployment.

## Repository structure

- `src/`: React application and MVP screens/components.
- `supabase/migrations/`: database schema and security migrations.
- `supabase/functions/extract-document/`: source document extraction.
- `supabase/functions/analyze-handoff/`: summary, quality and discrepancy analysis.
- `supabase/functions/configure-ai-governance/`: owner/admin facility-level AI processing control.
- `supabase/functions/record-ai-authorization/`: patient-specific AI authorisation record.
- `supabase/functions/create-handoff-transfer/`: secure QR/PIN transfer creation.
- `supabase/functions/resolve-handoff-transfer/`: preview, PIN unlock, packet retrieval and acknowledgement.
- `supabase/functions/revoke-handoff-transfer/`: transfer revocation.

## Local development

1. Use Node.js 22 or later.
2. Install dependencies with `npm install`.
3. Copy `.env.example` to `.env`.
4. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`.
5. Run `npm run dev`.

Build and tests:

```bash
npm run build
npm test
```

Configure these Edge Function secrets in Supabase:
- `GEMINI_API_KEY`
- `GEMINI_MODEL` (optional; defaults are defined in the functions)

For the synthetic-data demo only, a facility owner/admin can enable external AI processing using a clearly labelled demo reference such as `SYNTHETIC_DEMO_ONLY`. The sender must also record a synthetic patient authorisation reference before extraction or handoff analysis. These demo references are not valid approval or consent for real patient information.

Never put a Supabase service-role key or Gemini API key in Vite variables or browser code.

## Receiving email setup

The receiver flow sends a Supabase Auth magic link to the exact email designated by the sender. Configure these redirect URLs in **Supabase Dashboard → Authentication → URL Configuration**:

- Site URL: `https://handrail-sepia.vercel.app`
- Production receive route: `https://handrail-sepia.vercel.app/receive**`
- Vercel preview receive routes: `https://*-ebuka-chukwukas-projects.vercel.app/receive**`
- Local development: `http://localhost:5173/receive**`

Supabase Auth only redirects to allow-listed URLs. If the receive route is not allow-listed, the magic link can return to the fallback Site URL without the transfer locator.

**Email delivery:** Supabase's default SMTP only sends to pre-authorised addresses belonging to the project's organisation team. To send magic links to external receiving facilities, configure a custom SMTP provider in **Authentication → SMTP Settings**. Until then, test only with an authorised team email address. Do not disable email confirmation to bypass this requirement.

## Database and deployment

Apply the SQL migrations in order. Deploy the Edge Functions with JWT verification enabled for authenticated sender functions. The public receiving resolver intentionally performs its own credential checks and accepts unauthenticated requests for the preview/PIN flow; it must retain its server-side rate limits, hashed secrets, expiry and grant checks.

The current database also contains legacy tables and policies from earlier prototypes. They are not exposed in the MVP UI. Do not drop them as part of routine deployment without a separate dependency and data review.

## Safety and readiness

Handrail is a prototype, not a certified EHR or clinical system. Before any real-world use it would need independent threat modelling and penetration testing, a privacy and regulatory assessment, clinical governance, consent workflows, data-retention policy, operational support, backups and clinical validation. Until then, use synthetic data only.
