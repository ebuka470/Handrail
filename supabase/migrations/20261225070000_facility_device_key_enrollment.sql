-- Facility device-key enrollment. Public keys are discoverable by authenticated senders;
-- private CryptoKeys remain on enrolled receiving devices and are never uploaded.
create table if not exists public.facility_device_keys (
 id uuid primary key default gen_random_uuid(),
 facility_id uuid not null references public.facilities(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 device_label text not null check (char_length(device_label) between 1 and 80),
 public_key jsonb not null check (
   public_key->>'kty'='EC' and public_key->>'crv'='P-256'
   and coalesce(public_key->>'x','')<>'' and coalesce(public_key->>'y','')<>''
 ),
 fingerprint text not null check (char_length(fingerprint)=43),
 status text not null default 'pending' check (status in ('pending','active','revoked')),
 created_at timestamptz not null default now(),
 approved_by uuid references auth.users(id),
 approved_at timestamptz,
 revoked_at timestamptz,
 unique(facility_id,fingerprint)
);
create index if not exists facility_device_keys_active_idx on public.facility_device_keys(facility_id,status) where status='active';
alter table public.facility_device_keys enable row level security;
drop policy if exists "authenticated can discover active facility device keys" on public.facility_device_keys;
create policy "authenticated can discover active facility device keys"
on public.facility_device_keys for select to authenticated using (
 status='active' or user_id=(select auth.uid())
 or private.has_facility_role(facility_id,array['owner','admin']::public.facility_role[])
);
revoke insert,update,delete on public.facility_device_keys from anon,authenticated;
grant select on public.facility_device_keys to authenticated;

create or replace function private.register_facility_device(target_facility uuid,device_name text,device_public_key jsonb,device_fingerprint text)
returns uuid language plpgsql security definer set search_path='' as $$
declare new_id uuid;
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 if not private.is_facility_member(target_facility) then raise exception 'Facility membership required'; end if;
 if not exists(select 1 from public.facilities where id=target_facility and verification_status='verified') then
   raise exception 'Only independently verified facilities can enroll trusted devices';
 end if;
 if device_public_key->>'kty'<>'EC' or device_public_key->>'crv'<>'P-256'
   or coalesce(device_public_key->>'x','')='' or coalesce(device_public_key->>'y','')='' then
   raise exception 'A valid P-256 public key is required';
 end if;
 if char_length(trim(coalesce(device_name,''))) not between 1 and 80 or char_length(coalesce(device_fingerprint,''))<>43 then
   raise exception 'Invalid device label or key fingerprint';
 end if;
 insert into public.facility_device_keys(facility_id,user_id,device_label,public_key,fingerprint,status)
 values(target_facility,auth.uid(),trim(device_name),device_public_key,device_fingerprint,'pending')
 returning id into new_id;
 insert into public.audit_events(actor_id,facility_id,event_type,event_data)
 values(auth.uid(),target_facility,'facility.device_key_enrollment_requested',jsonb_build_object('device_id',new_id,'fingerprint',device_fingerprint));
 return new_id;
end; $$;

create or replace function private.approve_facility_device(target_facility uuid,target_device uuid)
returns void language plpgsql security definer set search_path='' as $$
declare device_owner uuid;
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 if not private.has_facility_role(target_facility,array['owner','admin']::public.facility_role[]) then raise exception 'Facility administrator access required'; end if;
 if not exists(select 1 from public.facilities where id=target_facility and verification_status='verified') then raise exception 'Facility verification is required'; end if;
 select user_id into device_owner from public.facility_device_keys where id=target_device and facility_id=target_facility and status='pending' for update;
 if not found then raise exception 'Pending device key not found'; end if;
 if device_owner=auth.uid() then raise exception 'A different facility administrator must approve this device'; end if;
 update public.facility_device_keys set status='active',approved_by=auth.uid(),approved_at=now()
 where id=target_device and facility_id=target_facility;
 insert into public.audit_events(actor_id,facility_id,event_type,event_data)
 values(auth.uid(),target_facility,'facility.device_key_approved',jsonb_build_object('device_id',target_device));
end; $$;

create or replace function private.revoke_facility_device(target_facility uuid,target_device uuid)
returns void language plpgsql security definer set search_path='' as $$
declare device_owner uuid;
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 select user_id into device_owner from public.facility_device_keys
 where id=target_device and facility_id=target_facility and status<>'revoked' for update;
 if not found then raise exception 'Device key not found'; end if;
 if device_owner<>auth.uid() and not private.has_facility_role(target_facility,array['owner','admin']::public.facility_role[]) then
   raise exception 'Only the device owner or a facility administrator can revoke this key';
 end if;
 update public.facility_device_keys set status='revoked',revoked_at=now()
 where id=target_device and facility_id=target_facility;
 insert into public.audit_events(actor_id,facility_id,event_type,event_data)
 values(auth.uid(),target_facility,'facility.device_key_revoked',jsonb_build_object('device_id',target_device));
end; $$;

revoke all on function private.register_facility_device(uuid,text,jsonb,text) from public,anon;
revoke all on function private.approve_facility_device(uuid,uuid) from public,anon;
revoke all on function private.revoke_facility_device(uuid,uuid) from public,anon;
grant usage on schema private to authenticated;
grant execute on function private.register_facility_device(uuid,text,jsonb,text) to authenticated;
grant execute on function private.approve_facility_device(uuid,uuid) to authenticated;
grant execute on function private.revoke_facility_device(uuid,uuid) to authenticated;

create or replace function public.register_facility_device(target_facility uuid,device_name text,device_public_key jsonb,device_fingerprint text)
returns uuid language sql security invoker set search_path='' as $$ select private.register_facility_device(target_facility,device_name,device_public_key,device_fingerprint); $$;
create or replace function public.approve_facility_device(target_facility uuid,target_device uuid)
returns void language sql security invoker set search_path='' as $$ select private.approve_facility_device(target_facility,target_device); $$;
create or replace function public.revoke_facility_device(target_facility uuid,target_device uuid)
returns void language sql security invoker set search_path='' as $$ select private.revoke_facility_device(target_facility,target_device); $$;
revoke all on function public.register_facility_device(uuid,text,jsonb,text) from public,anon;
revoke all on function public.approve_facility_device(uuid,uuid) from public,anon;
revoke all on function public.revoke_facility_device(uuid,uuid) from public,anon;
grant execute on function public.register_facility_device(uuid,text,jsonb,text) to authenticated;
grant execute on function public.approve_facility_device(uuid,uuid) to authenticated;
grant execute on function public.revoke_facility_device(uuid,uuid) to authenticated;
