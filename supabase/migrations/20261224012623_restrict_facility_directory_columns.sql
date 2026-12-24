revoke select on public.facilities from authenticated;
grant select (id,name,facility_type,city,state) on public.facilities to authenticated;
