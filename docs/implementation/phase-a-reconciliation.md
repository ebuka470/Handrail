# Handrail — Phase A Reconciliation and Implementation Baseline

**Status:** Phase A documentation deliverable  
**Date:** 2026-12-25  
**Branch:** `docs/phase-a-canonical-architecture`

## 1. Purpose

This document reconciles the canonical product and architecture with the current repository/database audit. It is the baseline for subsequent implementation phases. It does not change the database schema or application runtime.

## 2. Current verified baseline

The audit of the connected GitHub repository `ebuka470/Handrail`, Supabase project `forcjwtgkqipobqfnbfa` and Vercel project `handrail` found:

### Application and deployment
- React 19 + TypeScript + Vite application.
- Supabase-backed authentication and facility workspace foundation.
- Production Vercel deployment exists and the latest inspected deployment was READY.
- Several recent intermediate deployment attempts failed; latest deployment succeeded.
- No automated test script was present in the inspected package manifest.
- No GitHub Actions workflow run was found for the latest inspected commit.

### Existing domain/database foundation
- Tables include profiles, facilities, facility memberships, patients, handoffs, handoff versions, documents, acknowledgements, audit events and facility device keys.
- Facility invitations/admin controls and device-key enrollment foundations exist.
- Public application tables inspected had RLS enabled.
- Storage includes a private document bucket.
- Supabase security advisor reported leaked-password protection disabled and three foreign-key indexing recommendations.
- The connected project was reported healthy at inspection time.

### Existing application capabilities observed in the audit
- Authentication and facility workspace.
- Patient and handoff creation.
- Versioned clinical handoff data.
- Document upload metadata and private storage foundation.
- Sender dispatch workflow.
- An offline QR/recovery-phrase prototype that encrypts structured handoff content locally.
- Facility device-key enrollment/approval foundation.
- Authenticated acknowledgement and an offline acknowledgement queue foundation.

### Important limitations observed
- No AI/OCR extraction pipeline or clinician-reviewed extraction workflow.
- No complete first-tier limited preview.
- Current QR prototype is not the canonical two-tier receiver flow; it uses QR plus recovery phrase to decrypt structured data locally.
- The inspected QR package does not include uploaded source documents.
- Registered device enrollment is preparatory; it is not a complete device-to-device receiving protocol.
- No complete guest receiver verification/acknowledgement channel.
- No complete unified online/offline transfer authorization model.
- No demonstrated end-to-end real handoff in the inspected database at audit time.
- No deployed Supabase Edge Functions were found at audit time.
- No independent clinical, privacy or penetration testing has been completed.

These findings are an audit snapshot, not a permanent statement about future repository state.

## 3. Canonical architectural decisions

| Area | Decision |
|---|---|
| Product | AI-assisted clinical handoff and referral coordination |
| Core object | Immutable, versioned clinical handoff packet |
| AI | Extraction and summarization drafts; mandatory clinician review |
| Sender approval | Human approval before dispatch |
| Access | Two-tier limited preview then scoped full access |
| QR | Opaque locator/bootstrap, never full authorization by itself |
| Guest receiver | Separate short-lived transfer secret; assurance level disclosed |
| Registered receiver | Facility membership plus approved device trust; separate human identity |
| Online transport | Server-resolved transfer invitation and scoped access grant |
| Offline transport | Encrypted, bounded package; secret out of band; delayed revocation/sync limitations disclosed |
| Acknowledgement | Append-only, version-specific receipt with idempotency |
| Corrections | New version; no mutation of dispatched history |
| Facility discovery | Directory is routing aid; verification is a separate status |
| Backend | Supabase |
| Frontend | Modular React/TypeScript PWA |
| Storage | Private Supabase Storage |
| Audit | Append-only security and workflow events |
| Real patient data | Prohibited until release gates pass |

## 4. Reconciliation rules

1. Do not replace the existing application or schema wholesale.
2. Do not create duplicate tables until current schema columns, constraints, functions and data flows are mapped.
3. Preserve existing handoff, versioning, document, acknowledgement and facility membership foundations where they satisfy the canonical invariants.
4. Treat the existing QR/recovery-phrase implementation as an offline prototype, not as the production receiver architecture.
5. Treat device-key enrollment as a trust bootstrap, not as an implemented encryption/receiving channel.
6. Keep all future schema changes in versioned Supabase migrations and verify them against the connected project.
7. Every new sensitive operation must have server-side authorization tests.
8. Do not claim a feature is complete based only on a UI screen, table, migration or deployment.
9. Maintain a feature status ledger with evidence: code path, migration/function, tests and deployed build.
10. Use synthetic records for development and demonstrations.

## 5. Next engineering work after Phase A

### Phase B — AI document ingestion
- Inspect existing upload/document schema and storage paths.
- Define extraction job/result model without duplicating existing structures.
- Add OCR and extraction behind trusted server-side code.
- Preserve source provenance and original documents.
- Build clinician review/correction UI.
- Test low-quality images, multiple pages, handwriting limitations, conflicting values and unsupported file types.
- No AI-only approval or dispatch.

### Phase C — Two-tier receiver
- Implement opaque online QR locator.
- Implement minimized preview schema and server-side preview resolver.
- Implement short-lived verification secret and rate limiting for guest receivers.
- Implement registered receiver checks.
- Add narrowly scoped Tier 2 grants and version-specific reads.
- Ensure QR alone cannot reveal full patient data.

### Phase D — Unified secure transfer
- Review existing cryptographic code and device enrollment.
- Select a reviewed protocol for registered devices; do not invent a custom key exchange.
- Bind cryptographic context to transfer, recipient, version and expiry.
- Define offline export size limits, encrypted bundle format and separate-secret delivery.
- Document that offline revocation is not possible after export/decryption.

### Phase E — Acknowledgement and continuity
- Unify guest and registered acknowledgement paths with explicit assurance labels.
- Make receipts append-only and version-specific.
- Implement idempotent online/offline synchronization.
- Add correction-version notifications and follow-up events.

### Phase F — Facility directory and interoperability
- Add facility verification workflow and clear trust labels.
- Define facility contact disclosure rules.
- Explore authoritative directory sources and lawful access.
- Treat FHIR/EHR adapters as optional integration modules.

### Phase G — Validation
- Add automated unit, integration, RLS and end-to-end tests.
- Test cross-facility access, revocation, expiry, replay, duplicate scans, device loss and offline conflicts.
- Complete independent security and clinical workflow review before real patient data.

## 6. Open decisions that must be settled before implementing transfer

The following are product/security decisions, not reasons to block this documentation baseline:

1. Guest receiver identity assurance: what minimum identity information is required, and what can be honestly attested without an account?
2. Whether Tier 1 preview is allowed before PIN verification in all contexts, or only when sender explicitly enables it.
3. Whether the default guest secret is numeric PIN or higher-entropy passphrase; a numeric PIN requires strict online rate limiting.
4. Offline package transport limits and whether the initial release supports QR-only small packets or encrypted file/bundle transfer for documents.
5. Whether a sender can dispatch to multiple receiving facilities simultaneously, and how each recipient's access/acknowledgement is isolated.
6. Retention, deletion, legal hold and emergency access policy for clinical records.

## 7. Definition of done for Phase A

- Canonical product definition is documented.
- Domain model and service boundaries are documented.
- Online/offline transfer and two-tier access model is documented.
- Security and assurance boundaries are documented.
- Current implementation is mapped to the target architecture.
- Known gaps and release gates are explicit.
- No runtime code or production database was changed by this documentation phase.

## 8. Safety notice

Handrail is a clinical information system. The current application is a development prototype and must use synthetic data only. These documents do not establish clinical suitability, regulatory compliance, security certification or readiness for real patient information.
