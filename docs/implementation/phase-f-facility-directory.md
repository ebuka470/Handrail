# Phase F — Facility directory foundation

**Status:** Authenticated Handrail workspace directory search implemented; external registry integration remains out of scope.

## Delivered
- Added `search_facility_directory`, an authenticated search over Handrail facility workspaces.
- Search accepts facility name, city or state, with optional city/state filters.
- Results are capped at 50 and return only facility ID, name, type, city, state and verification status.
- Facility phone, email and internal address fields are not returned by the directory search.
- The implementation is split between a non-exposed private SECURITY DEFINER function with an explicit auth check and a public SECURITY INVOKER wrapper.
- Referral creation now searches the directory and visibly labels facility verification status.
- UI text clarifies that this is Handrail's workspace directory, not a government registry; unlisted-facility referrals are not yet supported.

## Remaining
- Search by a facility-published public address, with explicit facility opt-in.
- Facility-published public contact channels and contact disclosure controls.
- Workflow for unlisted recipient facilities and manual address-based routing.
- Integration with authoritative state/federal facility registries, subject to data licensing, freshness and verification.
- Facility identity verification process and administrative evidence review.
- FHIR/EHR adapters remain separate integration work; no interoperability claim is made.
