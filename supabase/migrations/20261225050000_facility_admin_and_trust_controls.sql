-- Facility administration, verified identity state, and corrected access predicates.
-- Keep invitation records in the private schema. Public RPCs are invoker wrappers;
-- the underlying SECURITY DEFINER implementations remain outside the exposed schema.

drop policy if exists "facility admins update own facility" on public.facilities;
create policy "facility admins update own facility"
on public.facilities for update to authenticated
using (private.has_facility_role(id, array['owner','admin']::public.facility_role[]))
with check (private.has_facility_role(id, array['owner','admin']::public.facility_role[]));

drop policy if exists "patients read within facility" on public.patients;
create policy "patients read within facility"
on public.patients for select to authenticated
using (
  private.is_facility_member(facility_id)
  or exists (
    select 1 from public.handoffs h
    where h.patient_id = patients.id
      and (private.is_facility_member(h.sender_facility_id)
        or private.is_facility_member(h.recipient_facility_id))
  )
);

alter table public.facilities
  add column if not exists verification_status text not null default 'unverified'
    check (verification_status in ('unverified','pending_review','verified','rejected')),
  add column if not exists verification_requested_at timestamptz,
  add column if not exists verification_reviewed_at timestamptz,
  add column if not exists verification_note text;

alter table public.profiles add column if not exists email text;
update public.profiles p set email = u.email
from auth.users u where u.id=p.id and p.email is distinct from u.email;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.profiles(id,display_name,email)
 values(new.id,coalesce(new.raw_user_meta_data->>'full_name',new.raw_user_meta_data->>'name',''),new.email)
 on conflict(id) do update set email=excluded.email;
 return new;
end; $$;

drop policy if exists "profiles read self" on public.profiles;
create policy "profiles read self or facility colleagues"
on public.profiles for select to authenticated
using (
 id=(select auth.uid())
 or exists (
   select 1 from public.facility_memberships mine
   join public.facility_memberships theirs on theirs.facility_id=mine.facility_id
   where mine.user_id=(select auth.uid()) and mine.active
     and theirs.user_id=profiles.id and theirs.active
 )
);

create table if not exists private.facility_invites (
 id uuid primary key default gen_random_uuid(),
 facility_id uuid not null references public.facilities(id) on delete cascade,
 email text not null,
 role public.facility_role not null check (role in ('admin','clinician','coordinator','viewer')),
 token_hash bytea not null unique,
 created_by uuid not null references auth.users(id),
 expires_at timestamptz not null,
 accepted_at timestamptz,
 created_at timestamptz not null default now(),
 check (expires_at > created_at)
);
create index if not exists facility_invites_facility_idx on private.facility_invites(facility_id,created_at desc);
alter table private.facility_invites disable row level security;
revoke all on table private.facility_invites from public,anon,authenticated;

create or replace function private.create_facility_invite(target_facility uuid,invite_email text,invite_role text default 'clinician')
returns text language plpgsql security definer set search_path='' as $$
declare raw_token text; normalized_email text; selected_role public.facility_role;
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 if not private.has_facility_role(target_facility,array['owner','admin']::public.facility_role[]) then raise exception 'Facility administrator access required'; end if;
 normalized_email:=lower(trim(coalesce(invite_email,'')));
 if normalized_email !~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+[.][A-Z]{2,}$' then raise exception 'Enter a valid email address'; end if;
 if invite_role not in ('admin','clinician','coordinator','viewer') then raise exception 'Invalid invitation role'; end if;
 if invite_role='admin' and not private.has_facility_role(target_facility,array['owner']::public.facility_role[]) then raise exception 'Only the facility owner can invite an administrator'; end if;
 selected_role:=invite_role::public.facility_role;
 raw_token:=encode(extensions.gen_random_bytes(32),'hex');
 insert into private.facility_invites(facility_id,email,role,token_hash,created_by,expires_at)
 values(target_facility,normalized_email,selected_role,extensions.digest(raw_token,'sha256'),auth.uid(),now()+interval '7 days');
 insert into public.audit_events(actor_id,facility_id,event_type,event_data)
 values(auth.uid(),target_facility,'facility.invite_created',jsonb_build_object('email',normalized_email,'role',invite_role));
 return raw_token;
end; $$;

create or replace function private.accept_facility_invite(invite_token text)
returns uuid language plpgsql security definer set search_path='' as $$
declare inv private.facility_invites%rowtype; caller_email text;
begin
 if auth.uid() is null then raise exception 'Sign in before accepting this invitation'; end if;
 caller_email:=lower(coalesce(auth.jwt()->>'email',''));
 if caller_email='' then raise exception 'A verified account email is required'; end if;
 select * into inv from private.facility_invites
 where token_hash=extensions.digest(coalesce(invite_token,''),'sha256') for update;
 if not found then raise exception 'Invitation is invalid'; end if;
 if inv.accepted_at is not null then raise exception 'Invitation has already been used'; end if;
 if inv.expires_at<=now() then raise exception 'Invitation has expired'; end if;
 if inv.email<>caller_email then raise exception 'Sign in with the email address this invitation was sent to'; end if;
 insert into public.facility_memberships(facility_id,user_id,role,active)
 values(inv.facility_id,auth.uid(),inv.role,true)
 on conflict(facility_id,user_id) do update set role=excluded.role,active=true;
 update private.facility_invites set accepted_at=now() where id=inv.id;
 insert into public.audit_events(actor_id,facility_id,event_type,event_data)
 values(auth.uid(),inv.facility_id,'facility.invite_accepted',jsonb_build_object('role',inv.role));
 return inv.facility_id;
end; $$;

create or replace function private.set_facility_member_role(target_facility uuid,target_user uuid,new_role text)
returns void language plpgsql security definer set search_path='' as $$
declare existing_role public.facility_role; desired_role public.facility_role;
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 if not private.has_facility_role(target_facility,array['owner','admin']::public.facility_role[]) then raise exception 'Facility administrator access required'; end if;
 if new_role not in ('admin','clinician','coordinator','viewer') then raise exception 'Invalid role'; end if;
 desired_role:=new_role::public.facility_role;
 select role into existing_role from public.facility_memberships
 where facility_id=target_facility and user_id=target_user and active for update;
 if not found then raise exception 'Active facility member not found'; end if;
 if existing_role='owner' then raise exception 'The facility owner role cannot be changed here'; end if;
 if desired_role='admin' and not private.has_facility_role(target_facility,array['owner']::public.facility_role[]) then raise exception 'Only the facility owner can assign administrators'; end if;
 update public.facility_memberships set role=desired_role where facility_id=target_facility and user_id=target_user;
 insert into public.audit_events(actor_id,facility_id,event_type,event_data)
 values(auth.uid(),target_facility,'facility.member_role_changed',jsonb_build_object('member_id',target_user,'role',desired_role));
end; $$;

create or replace function private.remove_facility_member(target_facility uuid,target_user uuid)
returns void language plpgsql security definer set search_path='' as $$
declare existing_role public.facility_role;
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 if not private.has_facility_role(target_facility,array['owner','admin']::public.facility_role[]) then raise exception 'Facility administrator access required'; end if;
 select role into existing_role from public.facility_memberships
 where facility_id=target_facility and user_id=target_user and active for update;
 if not found then raise exception 'Active facility member not found'; end if;
 if existing_role='owner' then raise exception 'The facility owner cannot be removed'; end if;
 if existing_role='admin' and not private.has_facility_role(target_facility,array['owner']::public.facility_role[]) then raise exception 'Only the facility owner can remove administrators'; end if;
 update public.facility_memberships set active=false where facility_id=target_facility and user_id=target_user;
 insert into public.audit_events(actor_id,facility_id,event_type,event_data)
 values(auth.uid(),target_facility,'facility.member_removed',jsonb_build_object('member_id',target_user));
end; $$;

create or replace function private.request_facility_verification(target_facility uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 if not private.has_facility_role(target_facility,array['owner']::public.facility_role[]) then raise exception 'Only the facility owner can request verification'; end if;
 update public.facilities set verification_status='pending_review',verification_requested_at=now(),verification_note=null
 where id=target_facility and verification_status in ('unverified','rejected');
 if not found then raise exception 'Verification is already pending or complete'; end if;
 insert into public.audit_events(actor_id,facility_id,event_type)
 values(auth.uid(),target_facility,'facility.verification_requested');
end; $$;

revoke all on function private.create_facility_invite(uuid,text,text) from public,anon;
revoke all on function private.accept_facility_invite(text) from public,anon;
revoke all on function private.set_facility_member_role(uuid,uuid,text) from public,anon;
revoke all on function private.remove_facility_member(uuid,uuid) from public,anon;
revoke all on function private.request_facility_verification(uuid) from public,anon;
grant usage on schema private to authenticated;
grant execute on function private.create_facility_invite(uuid,text,text) to authenticated;
grant execute on function private.accept_facility_invite(text) to authenticated;
grant execute on function private.set_facility_member_role(uuid,uuid,text) to authenticated;
grant execute on function private.remove_facility_member(uuid,uuid) to authenticated;
grant execute on function private.request_facility_verification(uuid) to authenticated;

create or replace function public.create_facility_invite(target_facility uuid,invite_email text,invite_role text default 'clinician')
returns text language sql security invoker set search_path='' as $$ select private.create_facility_invite(target_facility,invite_email,invite_role); $$;
create or replace function public.accept_facility_invite(invite_token text)
returns uuid language sql security invoker set search_path='' as $$ select private.accept_facility_invite(invite_token); $$;
create or replace function public.set_facility_member_role(target_facility uuid,target_user uuid,new_role text)
returns void language sql security invoker set search_path='' as $$ select private.set_facility_member_role(target_facility,target_user,new_role); $$;
create or replace function public.remove_facility_member(target_facility uuid,target_user uuid)
returns void language sql security invoker set search_path='' as $$ select private.remove_facility_member(target_facility,target_user); $$;
create or replace function public.request_facility_verification(target_facility uuid)
returns void language sql security invoker set search_path='' as $$ select private.request_facility_verification(target_facility); $$;

revoke all on function public.create_facility_invite(uuid,text,text) from public,anon;
revoke all on function public.accept_facility_invite(text) from public,anon;
revoke all on function public.set_facility_member_role(uuid,uuid,text) from public,anon;
revoke all on function public.remove_facility_member(uuid,uuid) from public,anon;
revoke all on function public.request_facility_verification(uuid) from public,anon;
grant execute on function public.create_facility_invite(uuid,text,text) to authenticated;
grant execute on function public.accept_facility_invite(text) to authenticated;
grant execute on function public.set_facility_member_role(uuid,uuid,text) to authenticated;
grant execute on function public.remove_facility_member(uuid,uuid) to authenticated;
grant execute on function public.request_facility_verification(uuid) to authenticated;
