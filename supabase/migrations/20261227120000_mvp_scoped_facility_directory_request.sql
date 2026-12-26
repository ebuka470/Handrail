create or replace function private.request_facility_directory_listing_impl(
  requesting_facility_id uuid,
  facility_name text,
  facility_type text,
  facility_city text,
  facility_state text,
  facility_address text default null,
  facility_phone text default null,
  request_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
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
      and fm.role in ('owner', 'admin')
  ) then
    raise exception 'Only facility owners or administrators can request a directory listing';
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
    trim(facility_state), nullif(trim(coalesce(facility_address,'')), ''),
    nullif(trim(coalesce(facility_phone,'')), ''), nullif(trim(coalesce(request_notes,'')), ''),
    auth.uid()
  ) returning id into request_id;

  insert into public.audit_events(actor_id, facility_id, event_type, event_data)
  values (auth.uid(), requesting_facility_id, 'facility.directory_request_submitted',
    jsonb_build_object('request_id', request_id, 'facility_name', trim(facility_name)));
  return request_id;
end;
$$;

revoke all on function private.request_facility_directory_listing_impl(uuid,text,text,text,text,text,text,text) from public, anon;
grant execute on function private.request_facility_directory_listing_impl(uuid,text,text,text,text,text,text,text) to authenticated;

create or replace function public.request_facility_directory_listing(
  requesting_facility_id uuid,
  facility_name text,
  facility_type text,
  facility_city text,
  facility_state text,
  facility_address text default null,
  facility_phone text default null,
  request_notes text default null
)
returns uuid
language sql
security invoker
set search_path = ''
as $$
  select private.request_facility_directory_listing_impl(
    requesting_facility_id, facility_name, facility_type, facility_city,
    facility_state, facility_address, facility_phone, request_notes
  );
$$;

revoke all on function public.request_facility_directory_listing(uuid,text,text,text,text,text,text,text) from public, anon, authenticated;
grant execute on function public.request_facility_directory_listing(uuid,text,text,text,text,text,text,text) to authenticated;