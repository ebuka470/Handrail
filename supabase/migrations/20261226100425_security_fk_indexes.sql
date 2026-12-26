create index if not exists facility_ai_governance_approved_by_idx
  on public.facility_ai_governance (approved_by);

create index if not exists patient_ai_authorizations_facility_id_idx
  on public.patient_ai_authorizations (facility_id);

create index if not exists patient_ai_authorizations_recorded_by_idx
  on public.patient_ai_authorizations (recorded_by);

create index if not exists patient_portal_access_created_by_idx
  on public.patient_portal_access (created_by);

create index if not exists patient_portal_access_facility_id_idx
  on public.patient_portal_access (facility_id);
