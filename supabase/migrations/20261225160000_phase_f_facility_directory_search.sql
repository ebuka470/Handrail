-- Phase F: authenticated search over Handrail's own facility workspace directory.
create or replace function private.search_facility_directory_impl(
  search_text text,
  search_city text default null,
  search_state text default null
) returns table (
  id uuid,
  name text,
  facility_type text,
  city text,
  state text,
  verification_status text
)
language plpgsql
security definer
set search_path = ''
as $$
declare q text := trim(coalesce(search_text,''));
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if char_length(q) < 2 then raise exception 'Enter at least two characters to search the facility directory'; end if;
  return query
    select f.id, f.name, f.facility_type, f.city, f.state, f.verification_status
    from public.facilities f
    where (
      f.name ilike '%' || q || '%'
      or coalesce(f.city,'') ilike '%' || q || '%'
      or coalesce(f.state,'') ilike '%' || q || '%'
    )
    and (nullif(trim(coalesce(search_city,'')),'') is null or f.city ilike '%' || trim(search_city) || '%')
    and (nullif(trim(coalesce(search_state,'')),'') is null or f.state ilike '%' || trim(search_state) || '%')
    order by case when lower(f.name)=lower(q) then 0 else 1 end, f.name
    limit 50;
end;
$$;
revoke all on function private.search_facility_directory_impl(text,text,text) from public, anon;
grant usage on schema private to authenticated;
grant execute on function private.search_facility_directory_impl(text,text,text) to authenticated;

create or replace function public.search_facility_directory(
  search_text text,
  search_city text default null,
  search_state text default null
) returns table (
  id uuid,
  name text,
  facility_type text,
  city text,
  state text,
  verification_status text
)
language sql
security invoker
set search_path = ''
as $$
  select * from private.search_facility_directory_impl(search_text,search_city,search_state);
$$;
revoke all on function public.search_facility_directory(text,text,text) from public, anon;
grant execute on function public.search_facility_directory(text,text,text) to authenticated;
