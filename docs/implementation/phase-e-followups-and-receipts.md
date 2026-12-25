# Phase E — Follow-ups and receipt continuity

**Status:** Initial follow-up timeline and online receipt paths implemented; integration testing remains open.

## Delivered
- Added append-only `handoff_followups` tied to an exact handoff version and facility.
- Sender and recipient facility members can add clarification requests, clarification responses, status updates, actions and notes.
- Participant members can read the timeline; only authenticated participant members can insert. No client update/delete grant exists.
- Added a timeline UI showing facility, version and timestamp.
- Online receiver can acknowledge the exact version after Tier 2 access.
- Authenticated recipient receipts are attributed to the receiving account.
- Guest receipts are stored with `acknowledged_by = null` and `assurance_level = guest_passcode`; they are explicitly not represented as verified human identity.
- Receipt creation is append-only and version-specific. Duplicate receipt attempts return the existing receipt.

## Remaining
- Correction/new-version workflow and notifications for superseded versions.
- Sender workspace display of full receipt metadata and follow-up unread indicators.
- Offline acknowledgement and online receipt reconciliation under the unified transfer model.
- Integration tests for duplicate receipts, revoked grants, expired grants and guest-vs-member assurance.
