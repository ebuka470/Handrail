# Handrail — Transfer and Authorization Security Model

**Status:** Canonical target security model  
**Version:** 1.0  
**Date:** 2026-12-25  
**Classification:** Design baseline; requires implementation review and independent security testing.

## 1. Security goals

- QR scanning alone must not grant access to full patient information.
- Tier 1 must disclose only a minimized preview.
- Tier 2 must be explicitly authorized for one recipient and one immutable handoff version.
- Credentials must be short-lived, scoped, rate-limited and revocable for online access.
- Patient documents remain private.
- Registered-facility, unregistered-facility and offline flows must communicate different assurance levels honestly.
- Audit records must not contain secrets or unnecessary clinical content.

## 2. Trust concepts are distinct

Do not conflate:
- **Account authentication:** proves control of a Handrail account.
- **Facility membership:** authorizes an account to act for a facility in a specified role.
- **Facility verification:** evidence that the institution is a legitimate facility.
- **Device enrollment:** a facility administrator has approved a device public key.
- **Recipient verification:** evidence that the person/device receiving a particular transfer meets the transfer's access policy.
- **Acknowledgement:** a statement that a particular version was received; it is not proof that care was delivered.

A registered facility is not automatically verified. A verified facility does not automatically make every staff member authorized. A device key does not prove which human is holding the device.

## 3. QR locator design

### Online mode

QR payload contains only:
- Protocol/version marker.
- Opaque, cryptographically random transfer locator (minimum 128 bits of entropy; 256 bits preferred).
- Optional non-sensitive format/version metadata.

It must not contain patient name, date of birth, phone number, national identifier, clinical summary, document URL, storage path, PIN, passphrase or long-lived access token.

The locator is a lookup handle, not a bearer authorization credential. The server returns only the limited preview after checking transfer existence, status, expiry and rate limits. Full data requires a separate verification step and scoped access grant.

Do not use sequential IDs, UUIDs generated without a CSPRNG guarantee, or predictable handoff IDs as locators.

### Offline mode

Offline transfer is a separate explicit protocol, not an assumption that an online QR will work without a network.

- Create a bounded export package containing one approved version and its exact document manifest.
- Encrypt with an authenticated encryption scheme using a fresh random content-encryption key and unique nonce.
- Deliver the decryption secret separately from the QR/package (for example, a sender-generated high-entropy passphrase delivered through a separate trusted channel).
- Include protocol version, handoff/version identifiers that are opaque, creation time, expiry metadata, ciphertext hashes and algorithm identifiers.
- Never include the encryption secret in the QR, same exported file, URL or application logs.
- Receiver validates integrity and version before showing content.
- A QR may bootstrap a small payload or identify a bundle. Large files should use a file/bundle transfer or a separately engineered chunked-QR protocol with size limits and checksums. Do not assume ordinary QR capacity can carry scans/photos.
- Offline decryption cannot be centrally revoked after the receiver has obtained the package and secret. The UI must disclose this limitation.

## 4. Two-tier access

### Tier 1

- Preview is generated from an allowlisted schema, not by taking the full record and hiding selected UI elements.
- Remove direct identifiers and inspect free-text summary for identifying details.
- Keep source documents, images, exact address, phone, date of birth and full names out of Tier 1.
- Apply short expiry, scan throttling and audit events.
- If a preview itself would reveal sensitive details, require stronger verification before showing it.

### Tier 2

A successful verification creates a server-side access grant scoped to:
- One transfer invitation.
- One recipient facility (or explicitly defined guest receiver identity).
- One exact handoff version.
- A specific permission set (view/download/acknowledge).
- A short expiry and revocation state.

Every data and document request checks the grant server-side. Do not rely on a client-side "unlocked" flag.

## 5. PIN / passkey requirements

For the unregistered/guest receiver path:
- Generate a random, one-time secret with sufficient entropy; a short numeric PIN is a usability compromise and must be protected by strict online rate limits and attempt counters.
- Store only a salted, slow hash or keyed verifier; never store or log the plaintext PIN.
- Bind it to one transfer, one recipient context and a short expiry.
- Limit attempts, introduce backoff/lockout and notify the sender/receiver of suspicious attempts.
- Invalidate after successful use or expiry, according to the chosen retry policy.
- Deliver it out of band from the QR. Do not display both QR and secret in the same shareable artifact.
- A PIN proves possession of the secret, not the receiver's professional identity or facility legitimacy. Record the assurance level honestly.

For registered-facility path:
- Device private keys remain non-exportable where platform support permits; public keys are enrolled and approved by a separate authorized facility administrator.
- Use an authenticated, reviewed key-agreement protocol and derive purpose-specific keys with HKDF. Do not invent a custom protocol.
- Bind the handshake to transfer ID, version ID, recipient facility, sender facility, expiry, protocol version and both parties' key identities to prevent substitution and replay.
- Use authenticated encryption (e.g. AES-GCM) with unique nonces and authenticated context.
- Key rotation, device loss, revocation and recovery must be defined.
- A device signature proves use of an enrolled device key, not the identity of the clinician at the keyboard.

The current browser device-key enrollment code is a foundation only. Its presence does not mean this full protocol is implemented.

## 6. Authorization and database controls

- Deny by default.
- Every exposed table has RLS and policies scoped to facility membership, role and resource relationship.
- Do not use user-editable user metadata for authorization.
- Privileged functions live in a non-exposed schema or trusted server boundary, validate the actor and inputs, use fixed search paths and have narrowly granted EXECUTE privileges.
- Review every SECURITY DEFINER function as privileged code.
- Views must not bypass RLS; use security-invoker semantics where appropriate or keep them inaccessible to client roles.
- Storage buckets remain private. Object access must be checked against the exact handoff version and current access grant.
- Never expose service-role or secret API keys in the browser.
- Sensitive actions (preview, verify, grant, read, download, acknowledge, revoke, admin change) are audited without logging secrets or full clinical payloads.

## 7. Acknowledgement semantics

An acknowledgement is an append-only receipt for a specific handoff version and recipient. It should record:
- Transfer ID and immutable version ID.
- Receiving facility or declared guest receiver context.
- Authenticated user and/or enrolled device identity when available.
- Timestamp from the server when online; local timestamp plus sync timestamp when offline.
- Receipt scope (e.g. packet received; documents received/verified separately if needed).
- Idempotency key and integrity reference.
- Assurance level (account + membership, approved device, guest PIN, offline import, etc.).

Do not label a guest PIN acknowledgement as a verified clinician signature. Do not imply that receipt means the patient was examined, accepted for admission or treated.

## 8. Threats and required controls

| Threat | Required control |
|---|---|
| QR photographed/shared | Locator is not full-access credential; expiry, revocation, rate limits |
| PIN guessed | High entropy where possible, attempt limits, backoff, one-time binding |
| QR replaced / recipient substitution | Bind recipient and transfer context; show sender/recipient before authorization |
| Unauthorized staff member | Facility membership and role checks |
| Compromised shared device | Session controls, device revocation, local data protection and logout/clear workflow |
| Document URL leaked | Private storage, short-lived URLs, server-side grant checks |
| Replay / duplicate acknowledgement | Nonces, expiry, idempotency and immutable receipt |
| Offline package copied | Encryption, separate secret, explicit non-revocable-after-export warning |
| AI extraction error | Source provenance, uncertainty flags and clinician review |
| Logs leak PHI or secrets | Structured redaction and data-minimizing observability |
| Malicious or malformed upload | Type/size limits, content validation, malware scanning where available, isolated processing |

## 9. Assurance labels

The UI and audit trail must distinguish:
- Account-authenticated receiver.
- Account + active facility membership.
- Verified facility + active membership.
- Approved facility device.
- Guest receiver with transfer secret.
- Offline package imported; server acknowledgement pending.

Never collapse these into a generic "verified" badge.

## 10. Release gates

Before real patient data:
1. Independent review of RLS, RPC grants, storage policies and service secrets.
2. Automated authorization tests for cross-facility access and IDOR/BOLA.
3. QR locator entropy, expiry, replay and rate-limit tests.
4. PIN brute-force and leakage tests.
5. Offline package cryptographic review and recovery/revocation UX.
6. Document access tests for every version and recipient.
7. Audit-log redaction tests.
8. Clinical workflow review by qualified healthcare professionals.
9. Privacy/legal review for intended operating jurisdictions.
10. Incident response, backup and recovery procedures.

This document is a design baseline, not a certification or claim of regulatory compliance.
