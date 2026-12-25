# Phase D — Offline encrypted document bundle

**Status:** Browser-side bundle export and decryption implemented; cross-device adversarial testing remains open.

## Delivered

- Replaced the QR-only offline package with a two-part format:
  1. QR manifest containing protocol metadata, expiry, KDF parameters, bundle size and ciphertext hash.
  2. Encrypted `.hrl` file containing the structured clinical packet and supporting documents.
- The recovery phrase is a fresh 128-bit BIP-39 phrase and is displayed separately from the QR and file.
- Bundle content is encrypted with AES-256-GCM using PBKDF2-SHA-256 (600,000 iterations), a fresh random salt and IV, and authenticated metadata.
- SHA-256 ciphertext hash is checked against the QR manifest before decryption.
- Supported source files: PDF, JPEG, PNG and WebP; total source-document payload capped at 20 MB.
- Receiver selects the encrypted bundle, scans/pastes the manifest, enters the recovery phrase, decrypts locally and can open included supporting documents.
- The offline event remains local-only; it is not represented as server-confirmed receipt.

## Limits

- This is offline confidentiality/integrity, not independent sender or receiver identity verification.
- Offline packages cannot be remotely revoked after the recipient has obtained and decrypted the file.
- Expiry relies on the receiving device's clock while offline.
- A recipient can copy the decrypted data or encrypted file; no DRM or remote wipe is claimed.
- Large bundles can consume substantial browser memory; the 20 MB source-file limit is a prototype cap.
- Offline acknowledgement is not yet synchronized to the server.

## Validation required

- Test round-trip encryption/decryption across at least two physical devices and browsers.
- Test corrupted, truncated, swapped and wrong-version files/manifests.
- Test wrong passphrase, expired package, invalid KDF metadata and unsupported MIME types.
- Test total-size boundaries and memory behavior on lower-end Android devices.
- Confirm QR never contains ciphertext, patient identifiers or clinical narrative.
- Confirm downloaded supporting files retain their correct MIME type and filename.
- Do not use real patient data.
