drop policy if exists "facilities visible to members or referral counterpart" on public.facilities;

create index if not exists acknowledgements_acknowledged_by_idx on public.acknowledgements(acknowledged_by);
create index if not exists acknowledgements_facility_id_idx on public.acknowledgements(facility_id);
create index if not exists acknowledgements_handoff_id_idx on public.acknowledgements(handoff_id);
create index if not exists audit_events_actor_id_idx on public.audit_events(actor_id);
create index if not exists audit_events_facility_id_idx on public.audit_events(facility_id);
create index if not exists documents_uploaded_by_idx on public.documents(uploaded_by);
create index if not exists facilities_created_by_idx on public.facilities(created_by);
create index if not exists handoff_versions_created_by_idx on public.handoff_versions(created_by);
create index if not exists handoffs_created_by_idx on public.handoffs(created_by);
create index if not exists patients_created_by_idx on public.patients(created_by);
