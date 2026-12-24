# Handrail

**Offline-capable clinical handoff and referral coordination for independent healthcare facilities.**

Handrail helps facilities create structured referral handoffs, securely share supporting documents, preserve immutable versions, and record receipt acknowledgements. Clinicians remain responsible for reviewing and approving clinical information.

> **Safety status:** This is a Phase 1–2 development build. It is not validated for real patient care. Use synthetic data only. Do not enter real patient information.

## Stack

- React 19 + TypeScript + Vite
- Tailwind CSS
- Supabase PostgreSQL, Auth, RLS and private Storage
- GitHub source control
- Vercel deployment

## Phase 1–2 included

- Email/password authentication
- Facility workspace creation and owner membership
- Facility directory for selecting referral destinations
- Patient records scoped to their creating facility
- Handoff creation with structured clinical fields and urgency
- Immutable handoff version 1
- Draft and dispatch lifecycle
- Private PDF/image document uploads
- Receiving facility view and version-specific receipt acknowledgement
- Audit events for key workflow actions
- RLS policies and database-side authorization checks

## Phase 3–4 progress

- Phase 3 QR clinical transfer is intentionally not enabled yet. The encrypted package, sender authenticity, recipient key provisioning, key rotation/revocation, expiry and replay protection must be reviewed as one protocol before a QR can carry patient information.
- Phase 4 adds a PWA app-shell cache and an IndexedDB queue for receipt acknowledgements. The queue can be used only for a handoff already loaded in the active session; it does not support cold-start offline access. Queue entries contain only a handoff ID, version number, event ID and timestamp; optional notes and clinical records are not stored offline.
- Acknowledgements queued offline are visibly pending and are not shown as server-confirmed until the server accepts the idempotent sync event.
- Supabase API/Auth/Storage/Function responses are never cached by the service worker.
- QR protocol security gate: [Phase 3 transfer requirements](docs/phase-3-qr-transfer-security-gate.md)

## Not yet included

AI extraction and review, clarification requests, follow-ups, patient portal, staff invitations, and production hardening are later phases. QR clinical transfer remains blocked on the facility key-management and cryptographic protocol review.

## Local development

1. Install Node.js 22 or later.
2. Copy `.env.example` to `.env`.
3. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`.
4. Install and run:

```bash
npm install
npm run dev
```

Build:

```bash
npm run build
```

## Database

The Phase 1–2 schema is provisioned in the Handrail Supabase project. SQL migration source is in `supabase/migrations`.

The browser only uses a Supabase publishable key. Never put a secret/service-role key in Vite environment variables or source control.

## Deployment

Connect this repository to Vercel. Set the two Vite environment variables in the Vercel project for Production, Preview and Development, then deploy the `main` branch.

## Security notes

- RLS is enabled on all application tables in the exposed `public` schema.
- Facility membership checks are performed server-side in Postgres.
- Clinical version rows are immutable from the browser client.
- Handoff state transitions use database RPCs.
- Documents are held in a private Storage bucket.
- This MVP is not a certified EHR or a substitute for local clinical governance, privacy review, threat modelling, penetration testing, or regulatory assessment.
