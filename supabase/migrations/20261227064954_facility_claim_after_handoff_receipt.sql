-- Claim the exact destination facility after the receiver has accessed and acknowledged a handoff.
alter table public.facilities
  add column if not exists claimed_at timestamptz,
  add column if not exists claimed_by uuid references auth.users(id);

update public.facilities f
set claimed_at = coalesce(f.claimed_at, f.created_at),
    claimed_by = coalesce(f.claimed_by, owner_members.user_id)
from (
  select distinct on (facility_id) facility_id, user_id
  from public.facility_memberships
  where active and role = 'owner'
  order by facility_id, created_at asc
) owner_members
where f.id = owner_members.facility_id
  and f.claimed_at is null;

create or replace function private.claim_handoff_facility(target_facility uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare facility_row public.facilities%rowtype; permanent_user boolean;
begin
  if auth.uid() is null then raise exception 'Sign in before registering this facility'; end if;
  select (u.is_anonymous is false) into permanent_user from auth.users u where u.id = auth.uid();
  if coalesce(permanent_user, false) is not true then raise exception 'Create a permanent Handrail account before registering this facility'; end if;
  select * into facility_row from public.facilities where id = target_facility for update;
  if not found then raise exception 'The receiving facility reference is invalid'; end if;
  if facility_row.claimed_at is not null or exists (
    select 1 from public.facility_memberships fm where fm.facility_id = target_facility and fm.active
  ) then raise exception 'This facility has already been registered'; end if;
  insert into public.facility_memberships(facility_id,user_id,role,active)
  values(target_facility,auth.uid(),'owner',true)
  on conflict(facility_id,user_id) do update set role='owner',active=true;
  update public.facilities set claimed_at=now(),claimed_by=auth.uid(),updated_at=now() where id=target_facility;
  insert into public.audit_events(actor_id,facility_id,event_type,event_data)
  values(auth.uid(),target_facility,'facility.claimed_from_handoff',jsonb_build_object('source','acknowledged_handoff'));
  return target_facility;
end; $$;
revoke all on function private.claim_handoff_facility(uuid) from public,anon;
grant usage on schema private to authenticated;
grant execute on function private.claim_handoff_facility(uuid) to authenticated;

create or replace function public.claim_handoff_facility(target_facility uuid)
returns uuid language sql security invoker set search_path = '' as $$
  select private.claim_handoff_facility(target_facility);
$$;
revoke all on function public.claim_handoff_facility(uuid) from public,anon;
grant execute on function public.claim_handoff_facility(uuid) to authenticated;
