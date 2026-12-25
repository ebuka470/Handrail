-- Require a confirmed account email when claiming facility invitations.
create or replace function private.accept_facility_invite(invite_token text)
returns uuid language plpgsql security definer set search_path='' as $$
declare inv private.facility_invites%rowtype; caller_email text; existing_role public.facility_role;
begin
 if auth.uid() is null then raise exception 'Sign in before accepting this invitation'; end if;
 select lower(email) into caller_email from auth.users
 where id=auth.uid() and email_confirmed_at is not null;
 if caller_email is null or caller_email='' then raise exception 'Confirm your account email before accepting this invitation'; end if;
 select * into inv from private.facility_invites
 where token_hash=extensions.digest(coalesce(invite_token,''),'sha256') for update;
 if not found then raise exception 'Invitation is invalid'; end if;
 if inv.accepted_at is not null then raise exception 'Invitation has already been used'; end if;
 if inv.expires_at<=now() then raise exception 'Invitation has expired'; end if;
 if inv.email<>caller_email then raise exception 'Sign in with the confirmed email address this invitation was sent to'; end if;
 select role into existing_role from public.facility_memberships
 where facility_id=inv.facility_id and user_id=auth.uid() for update;
 if existing_role='owner' then raise exception 'Facility owner membership cannot be changed by an invitation'; end if;
 insert into public.facility_memberships(facility_id,user_id,role,active)
 values(inv.facility_id,auth.uid(),inv.role,true)
 on conflict(facility_id,user_id) do update set role=excluded.role,active=true;
 update private.facility_invites set accepted_at=now() where id=inv.id;
 insert into public.audit_events(actor_id,facility_id,event_type,event_data)
 values(auth.uid(),inv.facility_id,'facility.invite_accepted',jsonb_build_object('role',inv.role));
 return inv.facility_id;
end; $$;

create or replace function public.sync_profile_email()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 update public.profiles set email=new.email where id=new.id;
 return new;
end; $$;
revoke all on function public.sync_profile_email() from public,anon,authenticated;
drop trigger if exists on_auth_user_email_changed on auth.users;
create trigger on_auth_user_email_changed after update of email on auth.users
for each row when (old.email is distinct from new.email)
execute function public.sync_profile_email();
