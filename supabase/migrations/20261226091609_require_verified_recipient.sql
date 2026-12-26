-- Require a verified destination at the database boundary, not only in the UI.
create or replace function private.create_handoff(
  patient_id uuid,
  recipient_facility_id uuid,
  referral_reason text,
  clinical_summary text default null,
  history_of_presenting_illness text default null,
  relevant_history text default null,
  medications text default null,
  allergies text default null,
  observations jsonb default '{}'::jsonb,
  requested_action text default null,
  urgency text default 'routine'
)
returns uuid
language plpgsql
security definer
set search_path to ''
as $function$
declare
  p public.patients%rowtype;
  new_handoff_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  select *
  into p
  from public.patients
  where id = patient_id
    and archived_at is null;

  if not found then
    raise exception 'Patient not found';
  end if;

  if not private.has_facility_role(
    p.facility_id,
    array['owner','admin','clinician']::public.facility_role[]
  ) then
    raise exception 'Not authorized to create clinical handoffs';
  end if;

  if not exists (
    select 1
    from public.facilities f
    where f.id = recipient_facility_id
      and f.verification_status = 'verified'
  ) then
    raise exception 'Destination facility must be verified before receiving referrals';
  end if;

  if p.facility_id = recipient_facility_id then
    raise exception 'Choose a different destination facility';
  end if;

  if length(trim(coalesce(referral_reason, ''))) < 3 then
    raise exception 'Referral reason is required';
  end if;

  if urgency not in ('routine','soon','urgent','emergency') then
    raise exception 'Invalid urgency';
  end if;

  insert into public.handoffs(
    patient_id, sender_facility_id, recipient_facility_id, created_by
  )
  values (
    p.id, p.facility_id, recipient_facility_id, auth.uid()
  )
  returning id into new_handoff_id;

  insert into public.handoff_versions(
    handoff_id, version_number, referral_reason, clinical_summary,
    history_of_presenting_illness, relevant_history, medications,
    allergies, observations, requested_action, urgency, created_by
  )
  values (
    new_handoff_id, 1, trim(referral_reason), clinical_summary,
    history_of_presenting_illness, relevant_history, medications,
    allergies, coalesce(observations, '{}'::jsonb), requested_action,
    urgency, auth.uid()
  );

  insert into public.audit_events(
    actor_id, facility_id, handoff_id, event_type, event_data
  )
  values (
    auth.uid(), p.facility_id, new_handoff_id, 'handoff.created',
    jsonb_build_object('version', 1)
  );

  return new_handoff_id;
end;
$function$;
