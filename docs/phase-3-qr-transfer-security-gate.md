# Handrail Phase 3 — QR transfer security gate

Status: **not enabled**. This document records the implementation requirements before any patient information is placed in a QR code.

## Why this phase is gated

The QR is intended to support transfer without a live network connection. A server-side lookup token alone does not meet that requirement. Conversely, putting plaintext clinical data in a QR code exposes it to anyone who can photograph or scan it.

The transport must provide all of the following, together:

1. Confidentiality of the compact clinical payload.
2. Integrity protection against modification.
3. Sender authenticity that the receiving facility can verify offline.
4. Recipient-only decryption.
5. Binding to the exact handoff and immutable version.
6. Expiry and replay controls, with clear limits while disconnected.
7. Key rotation, revocation and recovery.
8. A separate patient/caregiver access factor; possession of a QR is never authorization.

## Required design review

The implementation must use established Web Crypto primitives and a reviewed envelope construction. No bespoke cipher, home-grown signing format, or password-only encryption is acceptable.

Before implementation, choose and document:

- How each facility receives and verifies its signing identity.
- Where recipient decryption private keys live and how authorized devices receive them.
- How a receiving device obtains a trusted public-key directory before going offline.
- How compromised or rotated keys are revoked and how long an offline device may trust cached key material.
- How a separate access factor is delivered and protected against offline guessing.
- How one-time use is reconciled when two devices are offline at the same time.
- Which minimal fields are allowed in the QR and how the receiver obtains large documents after reconnecting.

## Threats the design must address

- A QR photo is copied, forwarded or scanned by an unintended person.
- A package is altered, substituted, replayed or attached to the wrong version.
- A facility signing or decryption key is lost, copied or revoked.
- A device is lost while holding cached keys or pending actions.
- A receiving device has stale trust information while offline.
- A transfer is acknowledged locally but never successfully synchronized.

## Acceptance tests

- A modified ciphertext or signature is rejected.
- A package for another recipient cannot be decrypted or accepted.
- An expired package is rejected according to the documented offline policy.
- Replaying a package cannot create a second acknowledgement.
- A previous handoff version cannot be mistaken for the current version.
- A revoked or stale key is rejected when the device has current revocation information; offline stale-key behavior is explicitly disclosed.
- No patient-identifying data appears in QR text, logs, analytics, URLs or browser history.
- Offline receipt is displayed as **pending synchronization** until the server confirms it.

## Explicit non-goals

- Do not store PDFs or high-resolution scans inside the QR.
- Do not treat QR possession as patient consent or identity verification.
- Do not claim global replay prevention while devices are disconnected.
- Do not use a short numeric PIN as the only protection for an offline encrypted package.

Until the key lifecycle and offline trust policy are reviewed, the app must not generate or accept clinical QR packages. Phase 4's offline queue is independent of this gate and only queues a minimal receipt acknowledgement.
