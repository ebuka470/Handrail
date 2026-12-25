# Handrail Phase 3 — QR transfer security gate

Status: **Tier 2 prototype implemented; Tier 1 and Tier 3 remain gated.**

## Implemented Tier 2 prototype

The current application can create a compact encrypted QR package from a dispatched handoff version.

- Each package gets a new random 128-bit BIP-39 recovery phrase.
- The encrypted bundle file is SHA-256 hashed and checked against the QR manifest before decryption.
- The phrase is delivered separately from the QR.
- PBKDF2-HMAC-SHA-256 (600,000 iterations, random 128-bit salt) derives an AES-256-GCM key.
- AES-GCM uses a random 96-bit IV and 128-bit authentication tag.
- Transfer ID, handoff ID, version, expiry and destination facility are authenticated as additional data.
- The receiver decrypts locally through the public /receive route.
- The QR contains only a small bundle manifest. The encrypted `.hrl` file carries the structured clinical packet and supported PDF/image attachments (up to 20 MB of source documents).
- Local access events are marked as local-only and are not represented as server-confirmed audit events.

## Explicit Tier 2 limitations

This prototype proves possession of the QR package and the separate recovery phrase. It does **not** independently establish sender authenticity, receiver professional identity, current employment, facility authorization or patient consent.

Because the package is self-contained and can be decrypted offline:
- A package already copied to another device cannot be remotely revoked after its recovery phrase is known.
- Expiry relies on the receiving device's local clock while offline.
- Replay across disconnected devices cannot be globally prevented.
- A locally stored access event can be altered by someone controlling the device.
- A facility name inside the encrypted package is a claim, not a cryptographically verified facility identity.

Do not use this prototype with real patient information.

## Tier 1 — Registered facility (not implemented)

Required before enabling:
1. Facility identity verification and administrator control.
2. Facility signing key and decryption key lifecycle.
3. Device-specific private keys protected by platform keystore/WebCrypto non-extractable key storage where supported.
4. Signed, versioned trust directory with expiry and revocation metadata.
5. Recipient public-key envelope encryption for transfer keys.
6. Offline stale-key policy, rotation, recovery and compromised-device procedures.
7. Sender signature verification and binding to exact handoff/version.

A WebAuthn passkey is an authentication credential, not automatically an encryption key. Keep those key roles separate.

## Tier 3 — Emergency break-glass (not implemented)

Break-glass authorization and cryptographic recovery are separate problems. A clinician attestation cannot decrypt a package when no recovery key is available.

Required design:
- narrowly scoped emergency authorization and reason capture;
- appropriate clinician identity evidence;
- independently provisioned emergency recovery route, if full offline clinical access is required;
- tamper-evident local event queue and server synchronization;
- post-event review and notification;
- clear behavior when no recovery material exists.

If no recovery key is available, the app must not claim that the full clinical record has been unlocked. The limited emergency header and ordinary clinical assessment remain available.

## Acceptance tests still required

- Wrong phrase and modified ciphertext are rejected.
- Package metadata tampering invalidates authentication.
- Expired package behavior is disclosed and tested under altered device clocks.
- QR contains no plaintext patient identifiers or clinical data.
- Large documents are never embedded in QR; they are carried only in the encrypted bundle file.
- Local-only audit events are never displayed as server-confirmed.
- A copied package's revocation limitation is clearly communicated.
- Tier 1 keys cannot be substituted or silently downgraded.
- Tier 3 never bypasses cryptographic key recovery.

## Protocol boundary

QR is a transport/locator format. Encryption protects confidentiality and integrity. Authentication establishes identity. Authorization determines permitted access. Audit records accountability. These are separate controls and must not be conflated.
