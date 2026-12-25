# Handrail — Clinical Handoff Architecture

**Status:** Canonical target architecture  
**Version:** 1.0  
**Date:** 2026-12-25

## 1. Architectural principles

1. The handoff packet is the core domain object; QR codes, PINs and devices are transport/access mechanisms around it.
2. Separate clinical content, handoff version, recipient transfer, authorization grant and acknowledgement.
3. A dispatched version is immutable.
4. AI output is a draft with provenance; clinician approval is mandatory.
5. Authorization is enforced server-side for every sensitive operation.
6. Online and offline transport share the same packet/version semantics.
7. Facility identity, account identity and device identity are separate trust assertions.
8. Build modularly: domain services with explicit interfaces, not one monolithic workflow component.

## 2. Logical modules

### Identity and facility
Owns profiles, facilities, memberships, invitations, facility verification and registered devices. It answers: who is acting, for which facility, and under which role?

### Patient and clinical record
Owns the patient identity held by the sending facility, source documents, structured clinical data and provenance. Patient records are facility-scoped; avoid global patient search or cross-facility matching in the initial release.

### Document ingestion and AI assistance
Owns uploads, OCR jobs, extraction drafts, source references, confidence/uncertainty and human review. It must not write approved clinical values directly.

### Handoff
Owns draft composition, clinical review, approval, immutable versions, recipient routing and dispatch.

### Transfer and authorization
Owns opaque QR locators, transfer invitations, expiry, PIN verification, device trust, access grants, rate limits and revocation.

### Receiving
Owns limited preview, full packet retrieval, document access, receiver identity context and receipt workflow.

### Acknowledgement and follow-up
Owns version-specific acknowledgements, clarification requests, follow-up events and status notifications.

### Audit and synchronization
Owns append-only security/clinical workflow events, offline operation queue, idempotency and conflict handling.

## 3. Target domain model

The following is the canonical conceptual model. It is not a claim that every table currently exists.

| Entity | Responsibility | Key relationships |
|---|---|---|
| `profiles` | User account profile | Auth user |
| `facilities` | Facility identity and directory record | Memberships, patients, transfers |
| `facility_memberships` | User's role in a facility | Profile, facility |
| `facility_invitations` | Controlled onboarding | Facility, inviter, intended email |
| `facility_device_keys` | Approved device public keys and status | Facility, user/device |
| `patients` | Facility-scoped patient identity | Owning facility |
| `documents` | Original uploaded source objects and metadata | Patient and/or handoff version |
| `extraction_jobs` | OCR/AI processing lifecycle | Source documents |
| `extraction_results` | Proposed structured values with provenance | Job, source document |
| `handoffs` | Stable referral/handoff identity and current workflow state | Patient, sender facility |
| `handoff_versions` | Immutable approved clinical snapshot | Handoff, author |
| `handoff_version_documents` | Exact document manifest for a version | Version, document |
| `handoff_recipients` | Intended recipient and routing details | Handoff/version, facility |
| `transfer_invitations` | QR locator, expiry and transfer state | Recipient, exact version |
| `access_grants` | Authorization for Tier 2 access | Invitation, receiver, scope |
| `acknowledgements` | Append-only receipt for a version | Version, recipient, actor |
| `follow_up_events` | Clarifications and subsequent coordination | Handoff/version, facility |
| `audit_events` | Append-only audit trail | Actor, facility, resource |
| `offline_operations` | Locally queued operations and sync state | Device, operation/idempotency key |

### Existing schema mapping

The current database already has core tables including `profiles`, `facilities`, `facility_memberships`, `patients`, `handoffs`, `handoff_versions`, `documents`, `acknowledgements`, `audit_events` and `facility_device_keys`.

The target entities `extraction_jobs`, `extraction_results`, `handoff_version_documents`, `handoff_recipients`, `transfer_invitations`, `access_grants`, `follow_up_events` and `offline_operations` describe capabilities/model boundaries to reconcile with existing columns and RPCs before any migration is written. Do not create duplicate tables if an existing table already represents the same invariant.

## 4. Canonical handoff packet

A versioned packet contains:
- Stable handoff ID and immutable version ID/number.
- Sender facility and authorized sender.
- Intended recipient facility or explicitly unresolved recipient.
- Patient identifiers necessary for the receiving care context.
- Referral reason, clinical summary and urgency as clinician-entered/reviewed.
- Relevant history, allergies, medications, observations, diagnoses already documented by clinicians, procedures/treatments already performed and pending actions, where available.
- Source-document manifest and integrity hashes.
- Field-level provenance and review status for AI-assisted values.
- Creation, approval and dispatch timestamps.
- Version lineage and correction reason.

Use explicit units, timestamps with timezone, coded values where reliable, and preserve original wording where normalization may change meaning. Missing values remain missing; do not infer them.

## 5. Service boundaries and operations

Suggested service/API boundaries (names are conceptual and must be mapped to the existing app/RPC structure before implementation):

- `createHandoffDraft`
- `uploadSourceDocument`
- `startExtraction`
- `reviewExtraction`
- `approveHandoffVersion`
- `dispatchHandoff`
- `resolveTransferLocator`
- `getLimitedPreview`
- `verifyRecipient`
- `grantFullAccess`
- `getAuthorizedHandoffVersion`
- `acknowledgeVersion`
- `revokeTransfer`
- `createCorrectionVersion`
- `syncOfflineOperations`

All sensitive operations must validate authenticated actor, facility membership, role, resource ownership, recipient binding, status transition and expiry on the server. Frontend route guards are usability controls only, not security controls.

## 6. State and transaction boundaries

- Approve + freeze a version in one transaction.
- Dispatch creates recipient-specific transfer invitation(s) tied to the frozen version.
- Verification creates a narrowly scoped, expiring access grant; it does not mutate the clinical packet.
- Acknowledgement inserts an immutable receipt and corresponding audit event atomically.
- Repeated acknowledgement with the same idempotency key returns the existing result; a conflicting payload is rejected and audited.
- Revocation/expiry blocks future server access; it cannot erase information already lawfully downloaded or decrypted offline.
- Offline operations are queued with stable IDs and replayed idempotently. Conflicts require explicit resolution; never silently overwrite a clinical version.

## 7. Integration architecture

- Supabase Auth: user identity and sessions.
- PostgreSQL: domain records, constraints, state transitions and audit metadata.
- Supabase Storage: private original documents and generated artifacts; object access via short-lived, server-authorized URLs or controlled download endpoints.
- Edge Functions / trusted server code: OCR/AI provider calls, PIN verification, transfer resolution, scoped access and sensitive orchestration. Secrets never live in the browser.
- Browser PWA: capture, review, QR display/scan, encrypted offline package handling and local pending-operation queue.
- AI provider: structured extraction with schema validation; output is untrusted until reviewed.
- Optional future FHIR adapter: explicit mapping at integration boundary, not a requirement for the core packet model.

## 8. Observability

Use structured, correlation-friendly events keyed by handoff ID, version ID and transfer ID. Do not place patient names, raw clinical summaries, document contents, PINs, passphrases, access tokens or encryption keys in logs, analytics, error reports or URLs.

## 9. Architecture decision status

- Backend: Supabase — retained.
- Application: modular PWA — retained.
- QR: supported as online bootstrap and offline bootstrap/transport aid; QR is not the authorization factor.
- Offline: supported as an explicit mode with delayed server-side enforcement and synchronization limits.
- Clinical packet: immutable versioned snapshots — canonical.
- AI: assistive extraction and summarization with mandatory clinician review — canonical.
- Receiver: two-tier access — canonical.
