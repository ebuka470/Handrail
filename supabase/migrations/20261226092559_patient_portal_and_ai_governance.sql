create schema if not exists private;

create table if not exists private.patient_portal_access (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  facility_id uuid not null references public.facilities(id) on delete cascade,
  referral_code_hash text not null unique,
  pin_hash text not null,
  pin_salt text not null,
  consent_basis text not null check (consent_basis in ('patient_consent','guardian_consent','legal_authority')),
  consent_evidence_reference text not null,
  consent_recorded_at timestamptz not null,
  created_by uuid not null references auth.users(id),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  last_accessed_at timestamptz,
  created_at timestamptz not null default now()
);
alter table private.patient_portal_access enable row level security;
revoke all on private.patient_portal_access from anon, authenticated;

create table if not exists private.facility_ai_governance (
  facility_id uuid primary key references public.facilities(id) on delete cascade,
  external_ai_enabled boolean not null default false,
  provider text,
  model text,
  approval_reference text,
  approved_by uuid references auth.users(id),
  approved_at timestamptz,
  updated_at timestamptz not null default now(),
  check ((external_ai_enabled = false) or (provider is not null and approval_reference is not null and approved_by is not null and approved_at is not null))
);
alter table private.facility_ai_governance enable row level security;
revoke all on private.facility_ai_governance from anon, authenticated;

create table if not exists private.patient_ai_authorizations (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  facility_id uuid not null references public.facilities(id) on delete cascade,
  consent_basis text not null check (consent_basis in ('patient_consent','guardian_consent','legal_authority')),
  consent_evidence_reference text not null,
  recorded_by uuid not null references auth.users(id),
  recorded_at timestamptz not null default now(),
  revoked_at timestamptz,
  unique(patient_id, facility_id)
);
alter table private.patient_ai_authorizations enable row level security;
revoke all on private.patient_ai_authorizations from anon, authenticated;

create index if not exists patient_portal_access_patient_idx on private.patient_portal_access(patient_id, expires_at desc);
create index if not exists patient_ai_authorizations_patient_idx on private.patient_ai_authorizations(patient_id, facility_id) where revoked_at is null;

comment on table private.patient_portal_access is 'Hashed patient portal credentials; accessible only to privileged Edge Functions.';
comment on table private.facility_ai_governance is 'External AI processing remains disabled until the facility records documented governance approval.';
comment on table private.patient_ai_authorizations is 'Per-patient documented authorization for external AI document processing.';
