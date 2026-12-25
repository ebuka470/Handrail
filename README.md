# Handrail

**AI-assisted clinical documentation and patient handoff for healthcare facilities with uneven digital infrastructure.**

Handrail helps facilities turn fragmented clinical information into structured handoffs, review and approve it, and transfer a versioned record to another facility. Clinicians remain responsible for reviewing and approving clinical information.

> **Safety status:** Development and hackathon demonstration build only. It is not validated for real patient care. Use synthetic data only. Do not enter real patient information.

## Product workflow

Capture → Extract and organize → Review → Approve → Share → Receive and acknowledge.

The core workflow is designed for facilities that may have paper records, intermittent connectivity, or no existing EHR. EHR interoperability is an extension, not a prerequisite.

## Stack

- React 19 + TypeScript + Vite
- Tailwind CSS
- Supabase PostgreSQL, Auth, RLS and private Storage
- GitHub source control
- Vercel deployment
- Web Crypto API for local transfer encryption

## Implemented

### Phase 1–2: Core workspace and handoffs
- Email/password authentication
- Facility workspace creation and owner membership
- Facility directory for selecting referral destinations
- Patient records scoped to their creating facility
- Structured referral handoff with urgency and clinical fields
- Immutable handoff versions
- Draft and dispatch lifecycle
- Private PDF/image document uploads
- Receiving facility view and version-specific receipt acknowledgement
- Audit events for key workflow actions
- RLS policies and database-side authorization checks

### Phase 3: Encrypted QR transfer — Tier 2 prototype
- Encrypted QR package for a dispatched handoff version
- Fresh 128-bit BIP-39 recovery phrase for each transfer
- AES-256-GCM authenticated encryption
- PBKDF2-SHA-256 key derivation with 600,000 iterations and per-package random salt
- Separate recovery phrase delivery; QR alone is insufficient to decrypt
- Public /receive route with camera scanning and manual package entry
- Local decryption using Web Crypto; no account or live internet required once the receiver app shell is available
- Expiry bound into authenticated additional data
- Local access-event record clearly marked as not server-confirmed

**Tier 2 limitation:** This is an offline transfer-credential flow for unregistered destinations. It does not independently prove the sender's facility identity, the receiver's professional identity, or the receiver's employment. Offline copies cannot be remotely revoked after the recipient has received the package and recovery phrase. The local access event is not a trusted server audit event.

### Phase 4: Offline shell and acknowledgement queue
- PWA app-shell cache
- IndexedDB queue for receipt acknowledgements
- Queued actions remain visibly pending until server confirmation
- Supabase API/Auth/Storage/Function responses are never cached
- Clinical records and documents are not cached by the service worker

### Facility administration

- Facility owner/admin workspace with team roster
- Email-bound, single-use invitation links with 256-bit random tokens; only token hashes are stored
- Invitation claims require a confirmed account email matching the invited address
- Seven-day invitation expiry and audit events
- Role assignment/removal guarded by database functions; only owners can grant or remove administrators
- Facility identity status: unverified, pending review, verified or rejected
- Facility verification is separate from workspace ownership and professional licensure
- Invitation tokens are placed in URL fragments, not sent in HTTP request URLs

### Registered-facility device trust (foundation)
- Public P-256 ECDH device keys are registered only for independently verified facilities
- Device private keys are generated as non-exportable Web Crypto keys and stored locally in IndexedDB
- Device enrollment starts pending and requires approval by a different facility administrator
- Administrators can revoke device keys; key actions are audit logged
- Public keys are discoverable to authenticated senders; private keys are never uploaded
- This is enrollment infrastructure only: ECDH/HKDF/AES-GCM recipient encryption and QR integration remain to be implemented

## Not yet implemented

- Tier 1 registered-facility asymmetric key provisioning, signing, rotation and revocation
- Tier 3 emergency break-glass key recovery
- Server-confirmed receiver access events for offline packages
- Facility administrator staff invitations and device management UI
- AI document extraction, clinical summaries, quality checks and discrepancy detection
- Clarification requests, follow-ups, patient portal and EHR integrations
- Production hardening, privacy review, threat modelling, penetration testing and clinical validation

## Local development

1. Use Node.js 22 or later.
2. Copy .env.example to .env.
3. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.
4. Run npm install and npm run dev.

Build with npm run build.

## Database and secrets

The browser uses only the Supabase publishable key. Never put a Supabase secret/service-role key in Vite environment variables or source control.

RLS is enabled on application tables. Facility membership checks are performed server-side in Postgres. Clinical version rows are immutable from the browser client. Handoff state transitions use database RPCs. Documents are stored in a private bucket.

## Clinical safety and security

Handrail is not a certified EHR and must not be used with real patient data until appropriate clinical governance, privacy/regulatory assessment, independent security review and operational validation have been completed. AI output, when added, will be a draft for clinician review, never an autonomous diagnosis or treatment decision.
