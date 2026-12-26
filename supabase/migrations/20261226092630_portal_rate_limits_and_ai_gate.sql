alter table private.patient_portal_access add column if not exists failed_attempts integer not null default 0;
alter table private.patient_portal_access add column if not exists locked_until timestamptz;

alter table private.patient_portal_access set schema public;
alter table private.facility_ai_governance set schema public;
alter table private.patient_ai_authorizations set schema public;

grant usage on schema public to service_role;
grant all on public.patient_portal_access, public.facility_ai_governance, public.patient_ai_authorizations to service_role;
revoke all on public.patient_portal_access, public.facility_ai_governance, public.patient_ai_authorizations from anon, authenticated;
alter table public.patient_portal_access enable row level security;
alter table public.facility_ai_governance enable row level security;
alter table public.patient_ai_authorizations enable row level security;

create or replace function public.can_process_ai(target_facility uuid, target_patient uuid)
returns boolean
language sql
stable
security definer
set search_path to ''
as $function$
  select exists (
    select 1 from public.facility_ai_governance g
    join public.patient_ai_authorizations a
      on a.facility_id = g.facility_id
     and a.patient_id = target_patient
     and a.revoked_at is null
    where g.facility_id = target_facility
      and g.external_ai_enabled = true
      and g.approval_reference is not null
      and g.approved_by is not null
      and g.approved_at is not null
  );
$function$;
revoke all on function public.can_process_ai(uuid,uuid) from public, anon, authenticated;
grant execute on function public.can_process_ai(uuid,uuid) to service_role;
