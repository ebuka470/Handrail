# Phase B — AI document ingestion

**Status:** Initial vertical slice implemented; provider configuration and end-to-end validation remain open.  
**Branch:** `phase-b/ai-document-ingestion`

## Delivered

- Added `document_extractions`, linked one-to-one to existing `documents`; existing document and handoff tables were reused.
- Enabled RLS. Extraction results are readable only by active members of the sending facility.
- Added an authenticated Supabase Edge Function, `extract-document`, which checks the caller, sender-facility membership, draft state, current version, MIME type and 15 MB limit before reading a private source document.
- Added Gemini multimodal extraction for PDF and supported image documents. The prompt is extractive only: no diagnosis, treatment recommendation, inferred urgency or silent conflict resolution.
- Stored extracted data, model/provider metadata, status and safe error codes separately from the source document.
- Added a clinician review interface with editable fields, confidence labels, source excerpts/pages and warnings.
- Added a restricted review operation that applies reviewed values to the current draft version and appends an audit event. The privileged implementation lives in the non-exposed `private` schema; the public RPC wrapper is security-invoker.
- Preserved the existing manual handoff entry and dispatch workflow. AI is optional and cannot dispatch a handoff.
- Added an explicit sending-facility clinician/administrator approval step before dispatch. Database dispatch now rejects unreviewed current versions; any clinical-content edit clears the prior approval.

## Supabase deployment

- Migration `20261225120000_phase_b_document_extractions.sql` applied to project `forcjwtgkqipobqfnbfa`.
- Migration `20261225121000_phase_b_review_rpc_hardening.sql` applied.
- Edge Function `extract-document` deployed with JWT verification enabled.
- Security advisor re-run after hardening: the new public SECURITY DEFINER warning is cleared. The pre-existing leaked-password protection warning remains.

## Required configuration

Set the following Supabase Edge Function secret before using AI extraction:

- `GEMINI_API_KEY` — secret Gemini API key.
- Optional `GEMINI_MODEL` — defaults to `gemini-2.5-flash`; set a currently available model supported by the configured API key if needed.

The connected Supabase tool currently exposes function deployment but not secret management. Configure these in the Supabase project dashboard under Edge Function secrets. Never put the key in Vite variables, GitHub source, or browser code.

## Validation still required

- Run a real extraction against synthetic PDF and image fixtures after the Gemini secret is configured.
- Verify low-quality scans, multi-page documents, unsupported files, conflicting values, provider timeouts and malformed model output.
- Verify sender-vs-recipient RLS and the review RPC using two separate synthetic facility accounts.
- Run `npm ci` and `npm run build` in CI. The current execution environment could not reach GitHub to clone the repository, so a local build has not been verified here.
- Confirm the final UI on mobile and desktop and test the full upload → extract → review → apply → dispatch path.

## Safety boundary

Use synthetic records only. OCR and AI extraction can omit, misread or misattribute clinical information. Every field must be checked against the source by an authorized clinician. This phase does not establish clinical validity or readiness for real patient records.


## Provider configuration

- Default model: `gemini-3.5-flash-lite`; `GEMINI_MODEL` can override it.
- The API key is sent in the `x-goog-api-key` header and is never placed in the request URL or browser bundle.
- AI extraction is limited to 10 MB per source file; larger files remain available for manual review and online/offline transfer.
- `GEMINI_API_KEY` must be configured as a Supabase Edge Function secret before live extraction can run. No key is committed to GitHub.
- Provider calls are not automatically retried. AI output remains untrusted until a clinician reviews and approves the current version.
