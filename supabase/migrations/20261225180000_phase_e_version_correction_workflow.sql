-- Correct a dispatched referral by creating a new draft version; never overwrite the dispatched version.
alter table public.handoff_versions
  add column if not exists revision_reason text;

create or replace function private.create_handoff_revision_impl(
  target_handoff uuid,
  revision_reason text
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  h public.handoffs%rowtype;
  old_version public.handoff_versions%rowtype;
  next_version integer;
  new_version_id uuid;
  reason text := trim(coalesce(revision_reason,''));
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if char_length(reason) < 5 or char_length(reason) > 1000 then
    raise exception 'Provide a correction reason between 5 and 1000 characters';
  end if;
  select * into h from public.handoffs where id=target_handoff for update;
  if not found or not private.has_facility_role(h.sender_facility_id,array['owner','admin','clinician']::public.facility_role[]) then
    raise exception 'Only an authorized sending-facility member can create a correction';
  end if;
  if h.status not in ('dispatched','in_transit','received','acknowledged') then
    raise exception 'Only an active or acknowledged handoff can be corrected';
  end if;
  select * into old_version from public.handoff_versions
    where handoff_id=target_handoff and version_number=h.current_version for update;
  if not found then raise exception 'Current handoff version not found'; end if;

  next_version := h.current_version + 1;
  insert into public.handoff_versions(
    handoff_id,version_number,referral_reason,clinical_summary,
    history_of_presenting_illness,relevant_history,medications,allergies,
    observations,requested_action,urgency,created_by,revision_reason
  ) values (
    h.id,next_version,old_version.referral_reason,old_version.clinical_summary,
    old_version.history_of_presenting_illness,old_version.relevant_history,
    old_version.medications,old_version.allergies,old_version.observations,
    old_version.requested_action,old_version.urgency,auth.uid(),reason
  ) returning id into new_version_id;

  update public.handoff_transfers
    set status='revoked',secret_hash=null,secret_salt=null,grant_hash=null,
        grant_expires_at=null,revoked_at=now(),updated_at=now()
    where handoff_id=h.id and handoff_version_id=old_version.id
      and status in ('created','authorized');

  update public.handoffs
    set current_version=next_version,status='draft',dispatched_at=null,
        received_at=null,acknowledged_at=null,updated_at=now()
    where id=h.id;

  insert into public.audit_events(actor_id,facility_id,handoff_id,event_type,event_data)
    values(auth.uid(),h.sender_facility_id,h.id,'handoff.version_created',
      jsonb_build_object('previous_version',h.current_version,'new_version',next_version,'reason',reason));
  return new_version_id;
end;
$$;
revoke all on function private.create_handoff_revision_impl(uuid,text) from public, anon;
grant usage on schema private to authenticated;
grant execute on function private.create_handoff_revision_impl(uuid,text) to authenticated;

create or replace function public.create_handoff_revision(
  target_handoff uuid,
  revision_reason text
) returns uuid
language sql
security invoker
set search_path = ''
as $$
  select private.create_handoff_revision_impl(target_handoff,revision_reason);
$$;
revoke all on function public.create_handoff_revision(uuid,text) from public, anon;
grant execute on function public.create_handoff_revision(uuid,text) to authenticated;
