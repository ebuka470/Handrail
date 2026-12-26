# Handrail UX and security audit baseline

## Product boundary
Handrail is an offline-capable clinical handoff and referral-tracking platform for independent facilities. It exchanges versioned patient information, records exact-version receipt acknowledgements, coordinates clarification and follow-up, and assists documentation review. It is not an EHR replacement or autonomous clinical decision system.

## UX requirements
- Staff identity is established before facility actions; facilities are symmetric senders and receivers.
- Progressive draft with autosave; AI/document extraction runs asynchronously and never blocks composition.
- AI output carries source evidence and confidence, flags conflicts, never guesses unreadable content, and requires clinician confirmation.
- QR scan may show a minimal non-clinical preview before sign-in; decryption and clinical actions require an authorized recipient.
- QR contains a compact locator and protected cryptographic envelope, never arbitrary clinical attachments.
- Separate QR and out-of-band delivery credential; expiry and failed-attempt lockout are explicit.
- Receipt states distinguish local pending, syncing, synchronized and failed. A receipt is not clinical acceptance or transfer of responsibility.
- Patient access is separate, optional, read-only, scoped and expiring.

## Cryptographic requirements
- Use envelope encryption: random content key encrypts the transfer; recipient public key wraps the content key.
- Sender signs a canonical package manifest. Receiver verifies signature against an enrolled trusted issuer key.
- Display three independent states: signature validity, issuer trust, and freshness/revocation status. Offline freshness is unknown, never silently green.
- Device private keys must be non-extractable where supported, never uploaded, and backed by a documented recovery/re-enrollment process.
- Key enrollment requires authenticated staff and explicit facility approval. Rotation/revocation metadata must be auditable.
- A PIN is an additional factor, not the primary cryptographic boundary. A human-readable transfer code is a lookup aid only.

## Authorization matrix
| Action | Owner/Admin | Clinician | Coordinator | Viewer |
|---|---:|---:|---:|---:|
| Read facility handoffs | Yes | Yes | Yes | Yes |
| Create/edit clinical draft | Yes | Yes | No | No |
| Review/approve clinical version | Yes | Yes | No | No |
| Dispatch | Yes | Yes | No | No |
| Record receipt | Yes | Yes | Yes | No |
| Clarification/follow-up | Yes | Yes | Yes | No |
| Manage members/devices | Yes | No | No | No |

## Offline contract
- Every local event has a UUID idempotency key, facility, handoff, immutable version ID and creation timestamp.
- Persist before showing success. A local receipt must say it is awaiting synchronization.
- Retry safely; duplicate event IDs return the original acknowledgement.
- Never use last-write-wins for clinical records. Version conflicts remain explicit and version-bound.
- Reconnection cannot upgrade an offline trust/freshness state without a server check.

## Acceptance scenarios
1. Viewer cannot create, approve, dispatch, acknowledge or write follow-ups.
2. Recipient cannot acknowledge a version belonging to another handoff or facility.
3. Replaying a receipt event does not create duplicate acknowledgements.
4. A receipt for version N remains attached to version N after a correction creates version N+1.
5. Modified package fails signature verification; unknown issuer is not labelled trusted.
6. Offline device clearly shows freshness unknown and pending synchronization.
7. AI conflict/unreadable fields are flagged for clinician review and never silently resolved.
8. Patient token grants only scoped, expiring, read-only access.

## Release gates
Synthetic data only until institutional authorization, data protection review, provider/subprocessor review for AI, penetration/security assessment, key lifecycle review, clinical safety validation and operational incident procedures are approved. No real PHI in demo or unapproved third-party AI calls.
