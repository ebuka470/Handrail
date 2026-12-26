-- Mirrors the hardening already applied to the Handrail production database.
-- Extraction review is restricted to authorized clinical staff at the sender.
create or replace function private.review_document_extraction_impl(
  target_document_id uuid,
  reviewed_fields jsonb
) returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  target_version_id uuid;
  target_handoff_id uuid;
  target_sender_facility_id uuid;
  target_status public.handoff_status;
  target_version_number integer;
  current_version_number integer;
  allowed_keys text[] := array[
    'referral_reason','clinical_summary','history_of_presenting_illness',
    'relevant_history','medications','allergies','requested_action','urgency','observations'
  ];
  supplied_key text;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if jsonb_typeof(reviewed_fields) <> 'object' then raise exception 'Reviewed fields must be a JSON object'; end if;

  for supplied_key in select jsonb_object_keys(reviewed_fields) loop
    if not (supplied_key = any(allowed_keys)) then raise exception 'Unsupported review field'; end if;
  end loop;

  select d.handoff_version_id, v.handoff_id, v.version_number,
         h.sender_facility_id, h.status, h.current_version
    into target_version_id, target_handoff_id, target_version_number,
         target_sender_facility_id, target_status, current_version_number
  from public.documents d
  join public.handoff_versions v on v.id = d.handoff_version_id
  join public.handoffs h on h.id = v.handoff_id
  where d.id = target_document_id
  for update of h, v;

  if target_version_id is null then raise exception 'Document not found'; end if;

  if not private.has_facility_role(
    target_sender_facility_id,
    array['owner','admin','clinician']::public.facility_role[]
  ) then
    raise exception 'Only authorized clinical staff at the sending facility may review extraction';
  end if;

  if target_status <> 'draft' or target_version_number <> current_version_number then
    raise exception 'Only documents attached to the current draft version can be reviewed';
  end if;
  if not exists (
    select 1 from public.document_extractions e
    where e.document_id = target_document_id and e.status in ('ready','reviewed')
  ) then
    raise exception 'A completed extraction is required before review';
  end if;
  if jsonb_typeof(coalesce(reviewed_fields->'observations','{}'::jsonb)) <> 'object' then
    raise exception 'Observations must be a JSON object';
  end if;
  if coalesce(reviewed_fields->>'urgency','') not in ('','routine','soon','urgent','emergency') then
    raise exception 'Invalid urgency value';
  end if;

  update public.handoff_versions set
    referral_reason = coalesce(nullif(reviewed_fields->>'referral_reason',''), referral_reason),
    clinical_summary = coalesce(nullif(reviewed_fields->>'clinical_summary',''), clinical_summary),
    history_of_presenting_illness = coalesce(nullif(reviewed_fields->>'history_of_presenting_illness',''), history_of_presenting_illness),
    relevant_history = coalesce(nullif(reviewed_fields->>'relevant_history',''), relevant_history),
    medications = coalesce(nullif(reviewed_fields->>'medications',''), medications),
    allergies = coalesce(nullif(reviewed_fields->>'allergies',''), allergies),
    requested_action = coalesce(nullif(reviewed_fields->>'requested_action',''), requested_action),
    urgency = coalesce(nullif(reviewed_fields->>'urgency',''), urgency),
    observations = case when reviewed_fields ? 'observations' then reviewed_fields->'observations' else observations end
  where id = target_version_id;

  update public.document_extractions set
    status = 'reviewed', reviewed_payload = reviewed_fields,
    reviewed_by = auth.uid(), reviewed_at = now(), updated_at = now(), error_code = null
  where document_id = target_document_id;

  insert into public.audit_events(actor_id, facility_id, handoff_id, event_type, event_data)
  values(auth.uid(), target_sender_facility_id, target_handoff_id, 'document.extraction_reviewed',
    jsonb_build_object('document_id', target_document_id, 'version_id', target_version_id));
end;
$function$;

-- Audit events are append-only, including protection against TRUNCATE.
create or replace function private.prevent_audit_event_mutation()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  raise exception 'Audit events are append-only';
end;
$function$;

drop trigger if exists audit_events_prevent_mutation on public.audit_events;
create trigger audit_events_prevent_mutation
before update or delete on public.audit_events
for each row execute function private.prevent_audit_event_mutation();

drop trigger if exists audit_events_prevent_truncate on public.audit_events;
create trigger audit_events_prevent_truncate
before truncate on public.audit_events
for each statement execute function private.prevent_audit_event_mutation();
