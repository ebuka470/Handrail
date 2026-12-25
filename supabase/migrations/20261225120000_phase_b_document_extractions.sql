-- Phase B: private, sender-reviewed document extraction records.
create table if not exists public.document_extractions (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null unique references public.documents(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','processing','ready','failed','reviewed')),
  provider text not null default 'google',
  model text,
  extracted_data jsonb not null default '{}'::jsonb,
  reviewed_payload jsonb,
  error_code text,
  created_by uuid not null references auth.users(id),
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (reviewed_payload is null or jsonb_typeof(reviewed_payload) = 'object')
);
create index if not exists document_extractions_status_idx on public.document_extractions(status, updated_at desc);
alter table public.document_extractions enable row level security;
revoke all on public.document_extractions from anon, authenticated;
grant select on public.document_extractions to authenticated;
create policy "sender facility members read extraction results"
on public.document_extractions for select to authenticated
using (
  exists (
    select 1
    from public.documents d
    join public.handoff_versions v on v.id = d.handoff_version_id
    join public.handoffs h on h.id = v.handoff_id
    where d.id = document_id
      and private.is_facility_member(h.sender_facility_id)
  )
);

create or replace function public.review_document_extraction(
  target_document_id uuid,
  reviewed_fields jsonb
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_version_id uuid;
  target_handoff_id uuid;
  target_sender_facility_id uuid;
  target_status public.handoff_status;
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

  select d.handoff_version_id, v.handoff_id, h.sender_facility_id, h.status
    into target_version_id, target_handoff_id, target_sender_facility_id, target_status
  from public.documents d
  join public.handoff_versions v on v.id = d.handoff_version_id
  join public.handoffs h on h.id = v.handoff_id
  where d.id = target_document_id
  for update of h, v;

  if target_version_id is null then raise exception 'Document not found'; end if;
  if not private.is_facility_member(target_sender_facility_id) then raise exception 'Only the sending facility may review extraction'; end if;
  if target_status <> 'draft' then raise exception 'Only draft handoffs can be changed'; end if;
  if not exists(select 1 from public.document_extractions e where e.document_id = target_document_id and e.status in ('ready','reviewed')) then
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
$$;
revoke all on function public.review_document_extraction(uuid,jsonb) from public, anon;
grant execute on function public.review_document_extraction(uuid,jsonb) to authenticated;
