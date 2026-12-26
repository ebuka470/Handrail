# Handrail — MVP Product Specification

**Version:** 2.0  
**Date:** 2026-12-26  
**Status:** Agreed hackathon MVP baseline

## 1. Product definition

Handrail is an AI-assisted clinical handoff and patient referral platform for healthcare facilities, especially facilities with limited digital infrastructure.

It helps a sending facility turn paper records, photographs and existing digital documents into an organised, clinician-reviewed handoff packet, securely transfer it to a receiving facility, and record acknowledgement.

Handrail is not an EHR replacement, diagnostic system, treatment recommender, patient portal or general hospital-management platform.

## 2. Primary workflow

1. **Create patient and handoff draft.** The sender selects a patient and a verified receiving facility, then creates a draft referral.
2. **Capture source records.** The sender photographs paper records or uploads PDFs and images.
3. **Extract and organise.** AI proposes structured information from each source document. Extracted fields retain source excerpts and confidence/warning metadata where available.
4. **Human review.** The sender reviews, corrects and applies extracted values. Original source documents are preserved.
5. **Handoff intelligence.** AI drafts a concise clinical handoff summary, checks for missing information and flags possible discrepancies. It does not diagnose, prescribe, triage or make transfer decisions.
6. **Clinician approval.** An authorised clinician reviews the patient details, source records and current handoff version before dispatch.
7. **Secure transfer.** The sender creates an expiring QR locator and a separate one-time PIN.
8. **Receiver access.** The receiver scans the QR and enters the separate one-time PIN. No receiver email verification or account is required.
9. **Review and acknowledge.** The receiver opens the full packet and acknowledges receipt. Acknowledgement confirms receipt only, not clinical acceptance or transfer of responsibility.
10. **Receipt status.** The sender can see whether receipt has been acknowledged.

## 3. Roles and account boundaries

- Sending staff sign in and belong to a sending facility with an assigned role.
- Facility owners/administrators manage staff access and the synthetic-demo AI governance setting.
- The receiver does not need a Handrail account, facility profile, facility membership or workspace setup for a transfer.
- The receiver does not need an account, email verification or facility membership to open a transfer.
- The system does not claim to identify or verify the receiving individual or their professional credentials.

## 4. AI scope

Included:
- Photo/PDF document extraction.
- Structured extraction and source organisation.
- Draft clinical handoff summaries.
- Handoff documentation-quality checks.
- Missing-information checks.
- Discrepancy detection across available sources.

Excluded:
- Diagnosis, prognosis, treatment or medication recommendations.
- Autonomous triage or urgency assignment.
- Autonomous clinical approval or dispatch.
- Silent conflict resolution or invented missing values.

AI output is untrusted draft content until a clinician checks it against the original records. Original documents remain unchanged and authoritative.

## 5. Transfer security

- QR codes contain an opaque transfer locator only.
- The separate one-time PIN is not embedded in the QR.
- The receiver enters the separate one-time PIN to unlock the handoff.
- Transfer secrets are hashed, rate-limited, expiring and revocable.
- Full patient data and source documents remain unavailable before successful verification.
- Receipt acknowledgement is recorded against the transfer/handoff version.
- The PIN is the sole receiver access factor; anyone who obtains both the QR locator and PIN may access the transfer until it expires or is revoked. It does not verify professional credentials.

## 6. Included product surfaces

- Staff sign-in and password recovery.
- Initial sending-facility setup.
- Overview and handoff lists (all, sent and received).
- Patient records.
- New handoff draft screen.
- Handoff detail with three focused areas: Documents & AI, Clinical summary, QR & receipt.
- Public QR scanning/locator entry and secure receiver flow.
- Facility staff access and AI demo governance settings.
- Basic notifications and receipt status.

## 7. Explicitly out of scope

- Offline encrypted transfer bundles and offline acknowledgement queues.
- FHIR/EHR interoperability.
- Patient portal or patient self-service.
- Follow-up/care-plan timelines.
- Device-key enrolment and institutional device trust.
- Appointments, billing, pharmacy, laboratory and hospital-management features.
- Full offline synchronisation.
- Facility directory review-request UI.
- Any autonomous clinical decision-making.

## 8. Demo restrictions

This is a hackathon prototype. Use synthetic patient data only. Facility AI governance and patient-specific authorisation references are synthetic-demo safeguards; they are not legal consent, regulatory approval or authority to process real patient information.

The product is not approved for real clinical use. Independent security, privacy, regulatory and clinical validation are required before deployment in care settings.
