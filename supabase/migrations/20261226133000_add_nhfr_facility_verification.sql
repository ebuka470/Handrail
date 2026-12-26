alter table public.facility_directory_requests
  add column if not exists registry_status text not null default 'not_checked'
    check (registry_status in ('not_checked','checking','awaiting_credentials','matched','needs_review','no_match','registry_unavailable')),
  add column if not exists registry_facility_id text,
  add column if not exists registry_checked_at timestamptz,
  add column if not exists registry_evidence jsonb,
  add column if not exists registry_error text,
  add column if not exists registry_match_score numeric(5,2),
  add column if not exists verification_attempts integer not null default 0,
  add column if not exists created_facility_id uuid references public.facilities(id) on delete set null;

alter table public.facilities
  add column if not exists nhfr_facility_id text,
  add column if not exists nhfr_verified_at timestamptz,
  add column if not exists nhfr_evidence jsonb;

create unique index if not exists facilities_nhfr_facility_id_unique
  on public.facilities(nhfr_facility_id) where nhfr_facility_id is not null;
create index if not exists facility_directory_requests_registry_status_idx
  on public.facility_directory_requests(registry_status, created_at desc);

comment on column public.facilities.nhfr_facility_id is
  'Facility identifier returned by Nigeria Health Facility Registry; null until a deterministic registry match is confirmed.';
comment on column public.facilities.nhfr_evidence is
  'Minimal registry evidence used for identity verification; never patient data.';
comment on column public.facility_directory_requests.registry_evidence is
  'Minimal NHFR response evidence retained for audit and verification traceability.';
