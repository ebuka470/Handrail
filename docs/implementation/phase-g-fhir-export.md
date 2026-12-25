# Phase G — FHIR R4 export foundation

**Status:** Portable FHIR R4 collection export implemented; live EHR connectivity and import remain future work.

## Delivered

- Added an export control to the handoff detail workspace.
- Generates a FHIR R4 `Bundle` with `type = collection`.
- Includes Patient, sender/recipient Organization, ServiceRequest, Composition and DocumentReference resources.
- Includes source documents as base64 FHIR Attachment data, capped at 20 MB of source documents.
- Composition and DocumentReference status distinguish preliminary from clinician-reviewed content.
- The bundle preserves the handoff version and exact clinical fields without inventing structured diagnoses or medication codes.
- Export is generated locally after the authorized facility member downloads the version's source documents.

## Limits

- This is a FHIR R4 export file, not a live EHR integration.
- No external EHR authentication, endpoint discovery, SMART on FHIR, OAuth, inbound FHIR ingestion, terminology mapping or transaction submission is implemented.
- Free-text medications, allergies and observations remain in Composition sections; they are not misrepresented as coded MedicationRequest, AllergyIntolerance or Observation resources.
- Target EHR conformance and local implementation guides must be tested before clinical exchange.
- Export should be tested with a FHIR R4 validator and representative receiving systems.
