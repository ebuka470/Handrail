-- Require explicit clinician review of the current draft version before dispatch.
alter table public.handoff_versions
  add column if not exists reviewed_by uuid references auth.users(id),
  add column if not exists reviewed_at timestamptz;

create or replace function private.approve_handoff_version_impl(
  target_handoff uuid,
  target_version integer
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  h public.handoffs%rowtype;
  v_id uuid;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select * into h from public.handoffs where id = target_handoff for update;
  if not found or not private.has_facility_role(h.sender_facility_id, array['owner','admin','clinician']::public.facility_role[]) then
    raise exception 'Only an authorized sending-facility clinician or administrator can approve this handoff';
  end if;
  if h.status <> 'draft' or h.current_version <> target_version then
    raise exception 'Only the current draft version can be approved';
  end if;
  select id into v_id from public.handoff_versions
    where handoff_id = target_handoff and version_number = target_version;
  if v_id is null then raise exception 'Handoff version not found'; end if;
  update public.handoff_versions
    set reviewed_by = auth.uid(), reviewed_at = now()
    where id = v_id;
  insert into public.audit_events(actor_id,facility_id,handoff_id,event_type,event_data)
    values(auth.uid(),h.sender_facility_id,target_handoff,'handoff.version_reviewed',
      jsonb_build_object('version',target_version));
end;
$$;
revoke all on function private.approve_handoff_version_impl(uuid,integer) from public, anon;
grant usage on schema private to authenticated;
grant execute on function private.approve_handoff_version_impl(uuid,integer) to authenticated;

create or replace function public.approve_handoff_version(
  target_handoff uuid,
  target_version integer
) returns void
language sql
security invoker
set search_path = ''
as $$
  select private.approve_handoff_version_impl(target_handoff,target_version);
$$;
revoke all on function public.approve_handoff_version(uuid,integer) from public, anon;
grant execute on function public.approve_handoff_version(uuid,integer) to authenticated;

create or replace function private.dispatch_handoff(target_handoff uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  h public.handoffs%rowtype;
  reviewed boolean;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select * into h from public.handoffs where id=target_handoff for update;
  if not found or not private.has_facility_role(h.sender_facility_id,array['owner','admin','clinician']::public.facility_role[]) then
    raise exception 'Not authorized';
  end if;
  if h.status <> 'draft' then raise exception 'Only draft handoffs can be dispatched'; end if;
  select exists(
    select 1 from public.handoff_versions v
    where v.handoff_id = target_handoff
      and v.version_number = h.current_version
      and v.reviewed_by is not null
      and v.reviewed_at is not null
  ) into reviewed;
  if not reviewed then raise exception 'A clinician must review and approve the current version before dispatch'; end if;
  update public.handoffs set status='dispatched',dispatched_at=now(),updated_at=now() where id=target_handoff;
  insert into public.audit_events(actor_id,facility_id,handoff_id,event_type,event_data)
    values(auth.uid(),h.sender_facility_id,target_handoff,'handoff.dispatched',
      jsonb_build_object('version',h.current_version));
end;
$$;
