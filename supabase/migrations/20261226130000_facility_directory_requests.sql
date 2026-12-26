create table if not exists public.facility_directory_requests (
  id uuid primary key default gen_random_uuid(),
  requesting_facility_id uuid not null references public.facilities(id) on delete restrict,
  facility_name text not null check (char_length(trim(facility_name)) between 2 and 180),
  facility_type text not null check (facility_type in ('clinic','hospital','diagnostic_centre','specialist_centre','other')),
  city text not null check (char_length(trim(city)) between 2 and 120),
  state text not null check (char_length(trim(state)) between 2 and 120),
  address text,
  phone text,
  notes text,
  status text not null default 'pending_review' check (status in ('pending_review','approved','rejected','duplicate')),
  requested_by uuid not null references auth.users(id) on delete restrict,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  review_note text,
  created_at timestamptz not null default now()
);
create index if not exists facility_directory_requests_status_created_idx
  on public.facility_directory_requests(status, created_at desc);
create index if not exists facility_directory_requests_requesting_facility_idx
  on public.facility_directory_requests(requesting_facility_id, created_at desc);
alter table public.facility_directory_requests enable row level security;
revoke all on public.facility_directory_requests from anon, authenticated;
create or replace function public.request_facility_directory_listing(
  requesting_facility_id uuid,
  facility_name text,
  facility_type text,
  facility_city text,
  facility_state text,
  facility_address text default null,
  facility_phone text default null,
  request_notes text default null
) returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare request_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  if not exists (
    select 1 from public.facility_memberships fm
    where fm.facility_id = requesting_facility_id
      and fm.user_id = auth.uid()
      and fm.active = true
  ) then
    raise exception 'You must belong to the requesting facility';
  end if;
  if char_length(trim(coalesce(facility_name,''))) < 2
     or char_length(trim(coalesce(facility_city,''))) < 2
     or char_length(trim(coalesce(facility_state,''))) < 2 then
    raise exception 'Facility name, city and state are required';
  end if;
  if facility_type not in ('clinic','hospital','diagnostic_centre','specialist_centre','other') then
    raise exception 'Choose a valid facility type';
  end if;
  if exists (
    select 1 from public.facilities f
    where lower(trim(f.name)) = lower(trim(facility_name))
      and lower(trim(coalesce(f.city,''))) = lower(trim(facility_city))
      and lower(trim(coalesce(f.state,''))) = lower(trim(facility_state))
  ) then
    raise exception 'A facility with these details is already in the directory. Search for it by name or location.';
  end if;
  insert into public.facility_directory_requests(
    requesting_facility_id, facility_name, facility_type, city, state,
    address, phone, notes, requested_by
  ) values (
    requesting_facility_id, trim(facility_name), facility_type, trim(facility_city),
    trim(facility_state), nullif(trim(coalesce(facility_address,'')),''),
    nullif(trim(coalesce(facility_phone,'')),''), nullif(trim(coalesce(request_notes,'')),''),
    auth.uid()
  ) returning id into request_id;
  insert into public.audit_events(actor_id, facility_id, event_type, event_data)
  values (auth.uid(), requesting_facility_id, 'facility.directory_request_submitted',
    jsonb_build_object('request_id', request_id, 'facility_name', trim(facility_name)));
  return request_id;
end;
$function$;
revoke all on function public.request_facility_directory_listing(uuid,text,text,text,text,text,text,text) from public, anon;
grant execute on function public.request_facility_directory_listing(uuid,text,text,text,text,text,text,text) to authenticated;
