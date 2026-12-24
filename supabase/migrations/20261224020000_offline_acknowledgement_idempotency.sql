alter table public.acknowledgements
  add column if not exists client_event_id uuid;

create unique index if not exists acknowledgements_client_event_id_uidx
  on public.acknowledgements(client_event_id)
  where client_event_id is not null;

create or replace function private.acknowledge_handoff_synced(
  target_handoff uuid,
  target_version integer,
  client_event_id uuid,
  acknowledgement_note text default null
)
returns void
language plpgsql
security definer
set search_path=''
as $$
declare
  h public.handoffs%rowtype;
  v_id uuid;
  existing public.acknowledgements%rowtype;
  inserted_count integer;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  if client_event_id is null then
    raise exception 'A sync event ID is required';
  end if;

  select * into existing
  from public.acknowledgements a
  where a.client_event_id = acknowledge_handoff_synced.client_event_id;

  if found then
    if existing.handoff_id <> target_handoff
       or existing.acknowledged_by <> auth.uid()
       or not exists (
         select 1 from public.handoff_versions v
         where v.id = existing.handoff_version_id
           and v.version_number = target_version
       ) then
      raise exception 'Sync event ID has already been used for another action';
    end if;
    return;
  end if;

  select * into h
  from public.handoffs
  where id = target_handoff
  for update;

  if not found or not private.is_facility_member(h.recipient_facility_id) then
    raise exception 'Not authorized to acknowledge this handoff';
  end if;

  select id into v_id
  from public.handoff_versions
  where handoff_id = target_handoff
    and version_number = target_version;

  if v_id is null then
    raise exception 'Handoff version not found';
  end if;

  if h.status not in ('dispatched','in_transit','received','acknowledged') then
    raise exception 'Handoff is not ready for acknowledgement';
  end if;

  insert into public.acknowledgements(
    handoff_id, handoff_version_id, facility_id, acknowledged_by,
    note, client_event_id
  )
  values (
    target_handoff, v_id, h.recipient_facility_id, auth.uid(),
    acknowledgement_note, client_event_id
  )
  on conflict (handoff_version_id, facility_id) do nothing;

  get diagnostics inserted_count = row_count;

  if inserted_count = 0 then
    select * into existing
    from public.acknowledgements a
    where a.handoff_version_id = v_id
      and a.facility_id = h.recipient_facility_id;
    if existing.client_event_id is null then
      update public.acknowledgements
      set client_event_id = acknowledge_handoff_synced.client_event_id
      where id = existing.id and client_event_id is null;
    end if;
  else
    insert into public.audit_events(
      actor_id, facility_id, handoff_id, event_type, event_data
    )
    values (
      auth.uid(), h.recipient_facility_id, target_handoff,
      'handoff.acknowledged',
      jsonb_build_object('version', target_version, 'sync_event_id', client_event_id)
    );
  end if;

  update public.handoffs
  set status = 'acknowledged',
      received_at = coalesce(received_at, now()),
      acknowledged_at = coalesce(acknowledged_at, now()),
      updated_at = now()
  where id = target_handoff
    and current_version = target_version;
end;
$$;

revoke all on function private.acknowledge_handoff_synced(uuid,integer,uuid,text) from public, anon;
grant execute on function private.acknowledge_handoff_synced(uuid,integer,uuid,text) to authenticated;

create or replace function public.acknowledge_handoff_synced(
  target_handoff uuid,
  target_version integer,
  client_event_id uuid,
  acknowledgement_note text default null
)
returns void
language sql
security invoker
set search_path=''
as $$
  select private.acknowledge_handoff_synced(
    target_handoff, target_version, client_event_id, acknowledgement_note
  );
$$;

revoke all on function public.acknowledge_handoff_synced(uuid,integer,uuid,text) from public, anon;
grant execute on function public.acknowledge_handoff_synced(uuid,integer,uuid,text) to authenticated;
