# Phase C — Online two-tier transfer

**Status:** Initial online transfer path implemented and deployed; adversarial and end-to-end validation remains open.  
**Branch:** `phase-b/ai-document-ingestion`

## Delivered

- Added `handoff_transfers`, linked to one exact handoff version and intended receiving facility.
- QR contains an opaque 256-bit locator only. The database stores its SHA-256 hash, not the locator.
- A separate 12-character base32 passcode is generated once. Only a salted SHA-256 hash is stored; the plaintext is shown once to the sender.
- Sender can select a 6-, 24- or 48-hour link expiry.
- Sender can choose between:
  - **Facility mode (default):** receiver must sign in and hold an active owner/admin/clinician/coordinator membership at the intended receiving facility, in addition to entering the passcode.
  - **Guest mode (explicit opt-in):** passcode possession is enough; professional identity is not independently verified.
- Tier 1 preview exposes only facility names, generic referral type, urgency, supporting-document count and expiry. It does not expose patient identifiers, clinical narrative or source documents.
- Passcode is single-use and cleared after successful authorization. Five failed attempts trigger a 15-minute lockout. Sender transfer creation/revocation is limited to owner/admin/clinician roles.
- Successful verification creates a random, 10-minute access grant. The grant is scoped to one transfer/version.
- Tier 2 returns the patient record, approved version fields and short-lived (2-minute) signed document URLs.
- Registered-facility membership and grant/revocation state are checked during unlock, full-record reads and acknowledgement.
- Sender can revoke a transfer; revocation invalidates passcode and grant.
- Transfer creation, authorization, access and revocation create audit events.
- Existing offline QR/recovery-phrase prototype remains separate and unchanged.

## Supabase deployment

- Migration `20261225130000_phase_c_online_transfer.sql` applied to project `forcjwtgkqipobqfnbfa`.
- `create-handoff-transfer` deployed with JWT verification enabled.
- `resolve-handoff-transfer` deployed with JWT verification disabled; the function performs explicit locator, passcode, grant and optional account-membership checks internally.
- `revoke-handoff-transfer` deployed with JWT verification enabled.
- The transfer table has RLS enabled and no direct client grants; privileged operations are performed through the Edge Functions.

## Important limits

- Guest mode does not verify professional identity, facility employment or licensure. It is an explicit lower-assurance option.
- Facility membership is not proof of professional licensure.
- Passcode delivery remains an operational responsibility; QR and passcode should travel separately.
- Online transfer requires connectivity. The existing offline package has different revocation and audit limitations.
- Online acknowledgement is now recorded against the exact transfer version. Authenticated facility members are attributed to their account; guest passcode receipts are explicitly labelled as identity-unverified. The existing signed-in acknowledgement path remains available.
- Transfer creation currently supports one intended recipient facility per handoff.
- The directory is still not an authoritative national facility registry.

## Validation required before release

- Exercise all paths with two synthetic facilities and distinct test accounts.
- Verify QR-only preview never exposes patient identifiers, narrative or files.
- Test wrong passcodes, lockout, replay, expired links, expired grants, revocation, membership removal after unlock and duplicate requests.
- Confirm guest mode is clearly labelled and cannot be mistaken for authenticated facility receipt.
- Test signed-document URL expiry and browser behavior.
- Add automated Edge Function integration tests and review concurrency/rate-limit behavior.
- Keep all development and demo records synthetic.
