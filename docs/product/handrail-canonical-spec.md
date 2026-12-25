# Handrail — Canonical Product Specification

**Status:** Canonical product baseline  
**Version:** 1.0  
**Date:** 2026-12-25  
**Scope:** Product behaviour and domain boundaries; this document does not claim that every capability is implemented.

## 1. Product definition

Handrail is an AI-assisted clinical handoff and patient referral coordination platform for healthcare facilities, particularly facilities with limited digital infrastructure.

It helps a sending facility turn paper records, photographs and existing digital documents into a structured, clinician-reviewed handoff packet; securely transfer that packet to a receiving facility; and track review, receipt and acknowledgement.

**Product promise:** patient information can move with the patient across facility boundaries even when the facilities do not share an electronic health record (EHR) system.

Handrail is not:
- A replacement for an EHR, hospital information system or clinician judgement.
- An autonomous diagnostic, triage or treatment recommendation system.
- A public patient-record lookup service.
- A QR-code file-sharing product.
- A national hospital registry (although it may integrate with authoritative facility directories).

## 2. Primary users and roles

- **Sending clinician / authorized sender:** prepares, reviews, approves and dispatches a handoff.
- **Sending facility administrator:** manages facility membership, facility identity and approved devices.
- **Receiving clinician / authorized receiver:** reviews the limited preview, completes access verification, reviews the full packet and acknowledges receipt.
- **Receiving facility administrator:** manages facility membership and device trust.
- **Handrail platform operator:** manages platform-level support and facility verification under tightly scoped, audited privileges.

A person may hold multiple roles, but permissions are granted through explicit facility membership and role assignment. A user being authenticated does not, by itself, grant access to a patient's records.

## 3. Canonical workflow

1. **Capture / upload:** sender photographs or uploads patient records and supporting documents.
2. **Extract:** OCR and AI propose structured fields and a concise clinical summary. Each extracted value retains provenance to its source document/page or image region where possible.
3. **Clinician review:** the sender corrects, confirms or rejects extracted values. Uncertain, conflicting or unreadable values are visibly flagged. AI output is a draft, never an authoritative clinical fact until reviewed.
4. **Create handoff version:** the approved information and its document manifest are frozen into a versioned handoff packet.
5. **Address recipient:** sender selects a registered facility or records a recipient that is not yet in the directory. Directory matching must not silently treat a similarly named facility as verified.
6. **Dispatch:** Handrail creates a transfer invitation and QR bootstrap. The QR contains no direct patient identifier and is not, by itself, authorization to view the full record.
7. **First-tier preview:** receiver obtains a deliberately limited, non-identifying operational/clinical preview. It must not expose patient name, date of birth, phone, address, national identifiers, source images or full documents.
8. **Verify receiver:** receiver proves possession of the separate, short-lived passkey/PIN or completes the registered-facility device authorization flow. The QR and PIN must travel through separate channels where practicable.
9. **Full access:** after successful authorization and policy checks, the receiver can access the exact dispatched handoff version and its permitted documents.
10. **Acknowledge:** receiver records receipt against that exact version. The acknowledgement identifies the receiving facility and authenticated user/device where available, records time and scope, and is append-only.
11. **Follow up:** sender and receiver can track status, request clarification, add a new version or record subsequent actions without rewriting the historical packet or receipt.

## 4. Two-tier access contract

### Tier 1 — limited preview

Purpose: allow the receiver to establish that the referral is intended for their facility and is relevant before opening the complete record.

Allowed content should be limited to what is necessary for routing and readiness, for example:
- Sending facility and intended receiving facility.
- Referral/service category and urgency as supplied by the clinician.
- Broad reason for referral, carefully reviewed for identifying details.
- Whether supporting documents are attached and their general types.
- Handoff creation time and expiry.

Do not expose direct patient identifiers or source documents at this tier. Even a clinical summary can contain identifying information; preview generation must therefore apply minimization and review, not merely hide the patient's name.

### Tier 2 — full packet

Available only after a successful authorization decision and an explicit access grant. It contains the approved patient identifiers, structured clinical information, document list and permitted source documents for the dispatched version.

The system must re-check authorization on every server-side read or download. A previously opened preview is not a continuing authorization.

## 5. Canonical handoff lifecycle

The handoff lifecycle and the transfer lifecycle are related but distinct.

### Handoff status
- `draft`
- `in_review`
- `approved`
- `dispatched`
- `closed`
- `cancelled`

### Transfer / recipient status
- `created`
- `previewed`
- `verification_pending`
- `authorized`
- `received`
- `acknowledged`
- `declined`
- `expired`
- `revoked`

A transfer status belongs to a specific recipient and a specific immutable handoff version. A handoff can have multiple recipient transfers if the sender explicitly creates them. Do not use one status field to represent both clinical preparation and recipient receipt.

## 6. Versioning and correction

- A dispatched handoff version is immutable.
- A correction creates a new version with a reason, author and timestamp.
- Earlier versions and acknowledgements remain readable to authorized auditors.
- A new version does not silently replace a version already received.
- The receiver must be notified that a newer version exists and must acknowledge the new version separately when required.
- Document replacement/removal after dispatch creates a new version or a separately audited withdrawal; it must not mutate the historical packet.

## 7. AI boundaries and clinical safety

AI may assist with OCR, classification, extraction, summarization, deduplication suggestions and highlighting inconsistencies.

AI must not:
- Invent missing values or silently resolve conflicting values.
- Diagnose, prescribe, decide transfer urgency or replace clinician triage.
- Convert uncertainty into certainty.
- alter source documents.
- dispatch a packet without an authorized human approval step.

Every AI-derived field must retain extraction status, source provenance, model/process metadata and human review state. Display confidence/uncertainty in a way that does not imply medical certainty. Preserve original documents as the source of truth.

## 8. Facility identity and discovery

The facility directory is a routing aid, not proof of legitimacy.

Represent separately:
- Facility record exists in Handrail.
- Facility contact/location information has been supplied.
- Facility identity has been independently verified, including verifier, method and date.
- Facility has an active Handrail workspace.
- A particular user/device is authorized for that facility.

Search results must label verification state. A facility's phone/email is disclosed only according to directory policy and must not be treated as an authentication factor by itself.

## 9. Online and offline operation

Handrail supports two transport modes under one handoff and authorization model:

- **Online rendezvous:** QR contains an opaque, high-entropy transfer locator. The server resolves it to a transfer invitation; the QR is not a bearer credential for full-record access.
- **Offline package transfer:** sender exports a bounded encrypted package for local transfer. A QR may bootstrap a small payload or identify the package, but large source documents should use an encrypted bundle/file or an explicitly designed multi-part transport. A separate secret is delivered out of band. The receiving application verifies package integrity and version before import.

Offline mode must clearly communicate that server-side revocation, current membership checks and receipt synchronization cannot be guaranteed until connectivity returns. The application must never imply that an offline receipt is centrally recorded before it has synchronized.

## 10. Non-functional requirements

- Minimum-necessary disclosure and privacy by design.
- Facility- and role-scoped authorization, with deny-by-default policies.
- Encryption in transit and at rest; end-to-end encryption for offline exported packages.
- Append-only audit history for access, dispatch, authorization, download, acknowledgement, revocation and administrative actions.
- Idempotent synchronization and acknowledgement.
- Explicit expiry and revocation.
- Resilient low-bandwidth and intermittent-connectivity UX.
- Accessible, low-complexity workflows suitable for shared facility devices.
- Synthetic data only in demos and development until security, privacy and clinical validation gates are met.

## 11. Product success criteria

A successful end-to-end test must demonstrate:
1. Sender captures/uploads records and sees source files preserved.
2. AI extraction creates a reviewable draft with traceable provenance.
3. Clinician approves and dispatches a frozen version.
4. QR alone cannot expose full patient information.
5. Receiver sees only the minimized preview.
6. Separate verification grants access only to the intended recipient and version.
7. Receiver can inspect the full packet and documents.
8. Acknowledgement is version-specific, attributable and auditable.
9. Revocation, expiry, duplicate scans, repeated submissions and offline resynchronization behave safely.
10. A newer version does not erase prior versions or receipts.

## 12. Out of scope for the initial release

- Autonomous diagnosis or treatment recommendations.
- Full EHR replacement.
- Nationwide patient identity matching.
- Automatic access to government health registries without an authorized integration.
- Unreviewed AI-generated clinical decisions.
- Silent background sharing of patient records.
