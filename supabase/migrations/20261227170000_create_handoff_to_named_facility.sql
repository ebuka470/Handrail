create or replace function private.create_handoff_to_named_facility(patient_id uuid,recipient_facility_name text,referral_reason text,recipient_facility_city text default null,recipient_facility_state text default null,clinical_summary text default null,history_of_presenting_illness text default null,relevant_history text default null,medications text default null,allergies text default null,observations jsonb default '{}'::jsonb,requested_action text default null,urgency text default 'routine') returns uuid language plpgsql security definer set search_path='' as $$
declare patient_row public.patients%rowtype; destination_id uuid;
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 if length(trim(coalesce(recipient_facility_name,'')))<2 then raise exception 'Enter the receiving facility name'; end if;
 if length(trim(coalesce(recipient_facility_city,'')))<2 or length(trim(coalesce(recipient_facility_state,'')))<2 then raise exception 'Enter the receiving facility city and state'; end if;
 select * into patient_row from public.patients where id=patient_id and archived_at is null;
 if not found then raise exception 'Patient not found'; end if;
 if not private.has_facility_role(patient_row.facility_id,array['owner','admin','clinician']::public.facility_role[]) then raise exception 'Not authorized to create clinical handoffs'; end if;
 if exists(select 1 from public.facilities f where f.id=patient_row.facility_id and lower(trim(f.name))=lower(trim(recipient_facility_name)) and lower(trim(coalesce(f.city,'')))=lower(trim(recipient_facility_city)) and lower(trim(coalesce(f.state,'')))=lower(trim(recipient_facility_state))) then raise exception 'Choose a different destination facility'; end if;
 select id into destination_id from public.facilities where lower(trim(name))=lower(trim(recipient_facility_name)) and lower(trim(coalesce(city,'')))=lower(trim(recipient_facility_city)) and lower(trim(coalesce(state,'')))=lower(trim(recipient_facility_state)) order by created_at asc limit 1;
 if destination_id is null then
  insert into public.facilities(name,facility_type,city,state,country,created_by,verification_status) values(trim(recipient_facility_name),'hospital',trim(recipient_facility_city),trim(recipient_facility_state),'Nigeria',auth.uid(),'unverified') returning id into destination_id;
 end if;
 return private.create_handoff(patient_id,destination_id,referral_reason,clinical_summary,history_of_presenting_illness,relevant_history,medications,allergies,coalesce(observations,'{}'::jsonb),requested_action,urgency);
end; $$;
revoke all on function private.create_handoff_to_named_facility(uuid,text,text,text,text,text,text,text,text,text,jsonb,text,text) from public,anon;
grant execute on function private.create_handoff_to_named_facility(uuid,text,text,text,text,text,text,text,text,text,jsonb,text,text) to authenticated;
create or replace function public.create_handoff_to_named_facility(patient_id uuid,recipient_facility_name text,referral_reason text,recipient_facility_city text default null,recipient_facility_state text default null,clinical_summary text default null,history_of_presenting_illness text default null,relevant_history text default null,medications text default null,allergies text default null,observations jsonb default '{}'::jsonb,requested_action text default null,urgency text default 'routine') returns uuid language sql security invoker set search_path='' as $$ select private.create_handoff_to_named_facility(patient_id,recipient_facility_name,referral_reason,recipient_facility_city,recipient_facility_state,clinical_summary,history_of_presenting_illness,relevant_history,medications,allergies,coalesce(observations,'{}'::jsonb),requested_action,urgency); $$;
revoke all on function public.create_handoff_to_named_facility(uuid,text,text,text,text,text,text,text,text,text,jsonb,text,text) from public,anon;
grant execute on function public.create_handoff_to_named_facility(uuid,text,text,text,text,text,text,text,text,text,jsonb,text,text) to authenticated;
