create extension if not exists pgcrypto;
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create type public.facility_role as enum ('owner','admin','clinician','coordinator','viewer');
create type public.handoff_status as enum ('draft','dispatched','in_transit','received','acknowledged','closed','cancelled');
create type public.document_status as enum ('uploading','available','failed');

create table public.profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 display_name text not null default '', phone text,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.facilities (
 id uuid primary key default gen_random_uuid(),
 name text not null check(length(trim(name)) between 2 and 180),
 facility_type text not null default 'clinic', address text, city text, state text,
 country text not null default 'Nigeria', phone text, email text,
 created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.facility_memberships (
 id uuid primary key default gen_random_uuid(),
 facility_id uuid not null references public.facilities(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 role public.facility_role not null default 'clinician', active boolean not null default true,
 created_at timestamptz not null default now(), unique(facility_id,user_id)
);
create index facility_memberships_user_idx on public.facility_memberships(user_id,active);
create table public.patients (
 id uuid primary key default gen_random_uuid(), facility_id uuid not null references public.facilities(id),
 local_reference text, given_name text not null, family_name text not null, date_of_birth date,
 sex text check(sex is null or sex in ('female','male','intersex','unknown','not_recorded')),
 phone text, created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(), archived_at timestamptz
);
create index patients_facility_name_idx on public.patients(facility_id,family_name,given_name);
create unique index patients_facility_reference_unique on public.patients(facility_id,local_reference) where local_reference is not null;
create table public.handoffs (
 id uuid primary key default gen_random_uuid(), patient_id uuid not null references public.patients(id),
 sender_facility_id uuid not null references public.facilities(id), recipient_facility_id uuid not null references public.facilities(id),
 status public.handoff_status not null default 'draft', current_version integer not null default 1 check(current_version>0),
 created_by uuid not null references auth.users(id), dispatched_at timestamptz, received_at timestamptz,
 acknowledged_at timestamptz, closed_at timestamptz, created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(), check(sender_facility_id<>recipient_facility_id)
);
create index handoffs_sender_status_idx on public.handoffs(sender_facility_id,status,updated_at desc);
create index handoffs_recipient_status_idx on public.handoffs(recipient_facility_id,status,updated_at desc);
create index handoffs_patient_idx on public.handoffs(patient_id);
create table public.handoff_versions (
 id uuid primary key default gen_random_uuid(), handoff_id uuid not null references public.handoffs(id) on delete cascade,
 version_number integer not null check(version_number>0), referral_reason text not null, clinical_summary text,
 history_of_presenting_illness text, relevant_history text, medications text, allergies text,
 observations jsonb not null default '{}'::jsonb, requested_action text,
 urgency text not null default 'routine' check(urgency in ('routine','soon','urgent','emergency')),
 created_by uuid not null references auth.users(id), created_at timestamptz not null default now(),
 unique(handoff_id,version_number)
);
create index handoff_versions_handoff_idx on public.handoff_versions(handoff_id,version_number desc);
create table public.documents (
 id uuid primary key default gen_random_uuid(), handoff_version_id uuid not null references public.handoff_versions(id) on delete cascade,
 uploaded_by uuid not null references auth.users(id), storage_path text not null unique, file_name text not null,
 mime_type text not null, file_size bigint not null check(file_size>0),
 status public.document_status not null default 'uploading', created_at timestamptz not null default now()
);
create index documents_version_idx on public.documents(handoff_version_id);
create table public.acknowledgements (
 id uuid primary key default gen_random_uuid(), handoff_id uuid not null references public.handoffs(id) on delete cascade,
 handoff_version_id uuid not null references public.handoff_versions(id), facility_id uuid not null references public.facilities(id),
 acknowledged_by uuid not null references auth.users(id), note text, acknowledged_at timestamptz not null default now(),
 unique(handoff_version_id,facility_id)
);
create table public.audit_events (
 id bigint generated always as identity primary key, actor_id uuid references auth.users(id),
 facility_id uuid references public.facilities(id), handoff_id uuid references public.handoffs(id),
 event_type text not null, event_data jsonb not null default '{}'::jsonb, created_at timestamptz not null default now()
);
create index audit_events_handoff_idx on public.audit_events(handoff_id,created_at desc);

create or replace function private.is_facility_member(target_facility uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.facility_memberships fm where fm.facility_id=target_facility and fm.user_id=(select auth.uid()) and fm.active=true);
$$;
revoke all on function private.is_facility_member(uuid) from public,anon;
grant usage on schema private to authenticated;
grant execute on function private.is_facility_member(uuid) to authenticated;
create or replace function private.can_access_handoff(target_handoff uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.handoffs h where h.id=target_handoff and (private.is_facility_member(h.sender_facility_id) or private.is_facility_member(h.recipient_facility_id)));
$$;
revoke all on function private.can_access_handoff(uuid) from public,anon;
grant execute on function private.can_access_handoff(uuid) to authenticated;

create or replace function public.create_facility(facility_name text,facility_type text default 'clinic',facility_address text default null,facility_city text default null,facility_state text default null,facility_phone text default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare new_facility_id uuid;
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 if length(trim(coalesce(facility_name,'')))<2 then raise exception 'Facility name is required'; end if;
 insert into public.facilities(name,facility_type,address,city,state,phone,created_by)
 values(trim(facility_name),coalesce(nullif(trim(facility_type),''),'clinic'),facility_address,facility_city,facility_state,facility_phone,auth.uid())
 returning id into new_facility_id;
 insert into public.facility_memberships(facility_id,user_id,role) values(new_facility_id,auth.uid(),'owner');
 insert into public.audit_events(actor_id,facility_id,event_type) values(auth.uid(),new_facility_id,'facility.created');
 return new_facility_id;
end; $$;
revoke all on function public.create_facility(text,text,text,text,text,text) from public,anon;
grant execute on function public.create_facility(text,text,text,text,text,text) to authenticated;

create or replace function public.create_handoff(patient_id uuid,recipient_facility_id uuid,referral_reason text,clinical_summary text default null,history_of_presenting_illness text default null,relevant_history text default null,medications text default null,allergies text default null,observations jsonb default '{}'::jsonb,requested_action text default null,urgency text default 'routine')
returns uuid language plpgsql security definer set search_path='' as $$
declare p public.patients%rowtype; new_handoff_id uuid;
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 select * into p from public.patients where id=patient_id and archived_at is null;
 if not found then raise exception 'Patient not found'; end if;
 if not private.is_facility_member(p.facility_id) then raise exception 'Not authorized for patient'; end if;
 if not exists(select 1 from public.facilities where id=recipient_facility_id) then raise exception 'Destination facility not found'; end if;
 if p.facility_id=recipient_facility_id then raise exception 'Choose a different destination facility'; end if;
 if length(trim(coalesce(referral_reason,'')))<3 then raise exception 'Referral reason is required'; end if;
 if urgency not in ('routine','soon','urgent','emergency') then raise exception 'Invalid urgency'; end if;
 insert into public.handoffs(patient_id,sender_facility_id,recipient_facility_id,created_by)
 values(p.id,p.facility_id,recipient_facility_id,auth.uid()) returning id into new_handoff_id;
 insert into public.handoff_versions(handoff_id,version_number,referral_reason,clinical_summary,history_of_presenting_illness,relevant_history,medications,allergies,observations,requested_action,urgency,created_by)
 values(new_handoff_id,1,trim(referral_reason),clinical_summary,history_of_presenting_illness,relevant_history,medications,allergies,coalesce(observations,'{}'::jsonb),requested_action,urgency,auth.uid());
 insert into public.audit_events(actor_id,facility_id,handoff_id,event_type,event_data)
 values(auth.uid(),p.facility_id,new_handoff_id,'handoff.created',jsonb_build_object('version',1));
 return new_handoff_id;
end; $$;
revoke all on function public.create_handoff(uuid,uuid,text,text,text,text,text,text,jsonb,text,text) from public,anon;
grant execute on function public.create_handoff(uuid,uuid,text,text,text,text,text,text,jsonb,text,text) to authenticated;

create or replace function public.dispatch_handoff(target_handoff uuid)
returns void language plpgsql security definer set search_path='' as $$
declare h public.handoffs%rowtype;
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 select * into h from public.handoffs where id=target_handoff for update;
 if not found or not private.is_facility_member(h.sender_facility_id) then raise exception 'Not authorized'; end if;
 if h.status<>'draft' then raise exception 'Only draft handoffs can be dispatched'; end if;
 update public.handoffs set status='dispatched',dispatched_at=now(),updated_at=now() where id=target_handoff;
 insert into public.audit_events(actor_id,facility_id,handoff_id,event_type) values(auth.uid(),h.sender_facility_id,target_handoff,'handoff.dispatched');
end; $$;
revoke all on function public.dispatch_handoff(uuid) from public,anon;
grant execute on function public.dispatch_handoff(uuid) to authenticated;

create or replace function public.acknowledge_handoff(target_handoff uuid,target_version integer,acknowledgement_note text default null)
returns void language plpgsql security definer set search_path='' as $$
declare h public.handoffs%rowtype; v_id uuid;
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 select * into h from public.handoffs where id=target_handoff for update;
 if not found or not private.is_facility_member(h.recipient_facility_id) then raise exception 'Not authorized'; end if;
 select id into v_id from public.handoff_versions where handoff_id=target_handoff and version_number=target_version;
 if v_id is null then raise exception 'Handoff version not found'; end if;
 if h.status not in ('dispatched','in_transit','received','acknowledged') then raise exception 'Handoff is not ready for acknowledgement'; end if;
 insert into public.acknowledgements(handoff_id,handoff_version_id,facility_id,acknowledged_by,note)
 values(target_handoff,v_id,h.recipient_facility_id,auth.uid(),acknowledgement_note) on conflict(handoff_version_id,facility_id) do nothing;
 update public.handoffs set status='acknowledged',received_at=coalesce(received_at,now()),acknowledged_at=now(),updated_at=now()
 where id=target_handoff and current_version=target_version;
 insert into public.audit_events(actor_id,facility_id,handoff_id,event_type,event_data)
 values(auth.uid(),h.recipient_facility_id,target_handoff,'handoff.acknowledged',jsonb_build_object('version',target_version));
end; $$;
revoke all on function public.acknowledge_handoff(uuid,integer,text) from public,anon;
grant execute on function public.acknowledge_handoff(uuid,integer,text) to authenticated;

create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path='' as $$ begin new.updated_at=now(); return new; end; $$;
create trigger profiles_touch before update on public.profiles for each row execute function public.touch_updated_at();
create trigger facilities_touch before update on public.facilities for each row execute function public.touch_updated_at();
create trigger patients_touch before update on public.patients for each row execute function public.touch_updated_at();
create trigger handoffs_touch before update on public.handoffs for each row execute function public.touch_updated_at();
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.profiles(id,display_name) values(new.id,coalesce(new.raw_user_meta_data->>'full_name',new.raw_user_meta_data->>'name','')) on conflict(id) do nothing;
 return new;
end; $$;
revoke all on function public.handle_new_user() from public,anon,authenticated;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.facilities enable row level security;
alter table public.facility_memberships enable row level security;
alter table public.patients enable row level security;
alter table public.handoffs enable row level security;
alter table public.handoff_versions enable row level security;
alter table public.documents enable row level security;
alter table public.acknowledgements enable row level security;
alter table public.audit_events enable row level security;
create policy "profiles read self" on public.profiles for select to authenticated using(id=(select auth.uid()));
create policy "profiles update self" on public.profiles for update to authenticated using(id=(select auth.uid())) with check(id=(select auth.uid()));
create policy "facilities visible to members or referral counterpart" on public.facilities for select to authenticated using(
 private.is_facility_member(id) or exists(select 1 from public.handoffs h where (h.sender_facility_id=id and private.is_facility_member(h.recipient_facility_id)) or (h.recipient_facility_id=id and private.is_facility_member(h.sender_facility_id)))
);
create policy "facility admins update own facility" on public.facilities for update to authenticated using(
 exists(select 1 from public.facility_memberships fm where fm.facility_id=id and fm.user_id=(select auth.uid()) and fm.active and fm.role in ('owner','admin'))
) with check(
 exists(select 1 from public.facility_memberships fm where fm.facility_id=id and fm.user_id=(select auth.uid()) and fm.active and fm.role in ('owner','admin'))
);
create policy "members read memberships" on public.facility_memberships for select to authenticated using(private.is_facility_member(facility_id));
create policy "patients read within facility" on public.patients for select to authenticated using(private.is_facility_member(facility_id) or exists(select 1 from public.handoffs h where h.patient_id=id and (private.is_facility_member(h.sender_facility_id) or private.is_facility_member(h.recipient_facility_id))));
create policy "clinicians insert patients" on public.patients for insert to authenticated with check(created_by=(select auth.uid()) and private.is_facility_member(facility_id));
create policy "clinicians update own facility patients" on public.patients for update to authenticated using(private.is_facility_member(facility_id)) with check(private.is_facility_member(facility_id));
create policy "handoffs visible to participating facilities" on public.handoffs for select to authenticated using(private.is_facility_member(sender_facility_id) or private.is_facility_member(recipient_facility_id));
create policy "versions visible to participating facilities" on public.handoff_versions for select to authenticated using(private.can_access_handoff(handoff_id));
create policy "documents visible to participating facilities" on public.documents for select to authenticated using(exists(select 1 from public.handoff_versions v where v.id=handoff_version_id and private.can_access_handoff(v.handoff_id)));
create policy "documents metadata insert by sender" on public.documents for insert to authenticated with check(uploaded_by=(select auth.uid()) and exists(select 1 from public.handoff_versions v join public.handoffs h on h.id=v.handoff_id where v.id=handoff_version_id and private.is_facility_member(h.sender_facility_id)));
create policy "acknowledgements visible to participants" on public.acknowledgements for select to authenticated using(private.can_access_handoff(handoff_id));
create policy "audit visible to facility members" on public.audit_events for select to authenticated using(facility_id is not null and private.is_facility_member(facility_id));

grant select,update on public.profiles to authenticated;
grant select,update on public.facilities to authenticated;
grant select on public.facility_memberships to authenticated;
grant select,insert,update on public.patients to authenticated;
grant select on public.handoffs to authenticated;
grant select on public.handoff_versions to authenticated;
grant select,insert on public.documents to authenticated;
grant select on public.acknowledgements to authenticated;
grant select on public.audit_events to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('handoff-documents','handoff-documents',false,15728640,array['application/pdf','image/jpeg','image/png','image/webp']) on conflict(id) do nothing;
create policy "handoff docs upload by sender facility" on storage.objects for insert to authenticated with check(
 bucket_id='handoff-documents' and (storage.foldername(name))[1] in(select h.id::text from public.handoffs h where private.is_facility_member(h.sender_facility_id) and h.status='draft')
);
create policy "handoff docs read by participants" on storage.objects for select to authenticated using(
 bucket_id='handoff-documents' and (storage.foldername(name))[1] in(select h.id::text from public.handoffs h where private.is_facility_member(h.sender_facility_id) or private.is_facility_member(h.recipient_facility_id))
);
