create or replace function private.has_facility_role(target_facility uuid, allowed_roles public.facility_role[])
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.facility_memberships fm where fm.facility_id=target_facility and fm.user_id=(select auth.uid()) and fm.active=true and fm.role=any(allowed_roles));
$$;
revoke all on function private.has_facility_role(uuid,public.facility_role[]) from public,anon;
grant execute on function private.has_facility_role(uuid,public.facility_role[]) to authenticated;

drop policy if exists "clinicians insert patients" on public.patients;
create policy "clinical staff insert patients" on public.patients for insert to authenticated
with check(created_by=(select auth.uid()) and private.has_facility_role(facility_id,array['owner','admin','clinician']::public.facility_role[]));
drop policy if exists "clinicians update own facility patients" on public.patients;
create policy "clinical staff update own facility patients" on public.patients for update to authenticated
using(private.has_facility_role(facility_id,array['owner','admin','clinician']::public.facility_role[]))
with check(private.has_facility_role(facility_id,array['owner','admin','clinician']::public.facility_role[]));

create or replace function private.create_handoff(patient_id uuid,recipient_facility_id uuid,referral_reason text,clinical_summary text default null,history_of_presenting_illness text default null,relevant_history text default null,medications text default null,allergies text default null,observations jsonb default '{}'::jsonb,requested_action text default null,urgency text default 'routine')
returns uuid language plpgsql security definer set search_path='' as $$
declare p public.patients%rowtype; new_handoff_id uuid;
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 select * into p from public.patients where id=patient_id and archived_at is null;
 if not found then raise exception 'Patient not found'; end if;
 if not private.has_facility_role(p.facility_id,array['owner','admin','clinician']::public.facility_role[]) then raise exception 'Not authorized to create clinical handoffs'; end if;
 if not exists(select 1 from public.facilities where id=recipient_facility_id) then raise exception 'Destination facility not found'; end if;
 if p.facility_id=recipient_facility_id then raise exception 'Choose a different destination facility'; end if;
 if length(trim(coalesce(referral_reason,'')))<3 then raise exception 'Referral reason is required'; end if;
 if urgency not in ('routine','soon','urgent','emergency') then raise exception 'Invalid urgency'; end if;
 insert into public.handoffs(patient_id,sender_facility_id,recipient_facility_id,created_by) values(p.id,p.facility_id,recipient_facility_id,auth.uid()) returning id into new_handoff_id;
 insert into public.handoff_versions(handoff_id,version_number,referral_reason,clinical_summary,history_of_presenting_illness,relevant_history,medications,allergies,observations,requested_action,urgency,created_by)
 values(new_handoff_id,1,trim(referral_reason),clinical_summary,history_of_presenting_illness,relevant_history,medications,allergies,coalesce(observations,'{}'::jsonb),requested_action,urgency,auth.uid());
 insert into public.audit_events(actor_id,facility_id,handoff_id,event_type,event_data) values(auth.uid(),p.facility_id,new_handoff_id,'handoff.created',jsonb_build_object('version',1));
 return new_handoff_id;
end; $$;

create or replace function private.dispatch_handoff(target_handoff uuid)
returns void language plpgsql security definer set search_path='' as $$
declare h public.handoffs%rowtype;
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 select * into h from public.handoffs where id=target_handoff for update;
 if not found or not private.has_facility_role(h.sender_facility_id,array['owner','admin','clinician']::public.facility_role[]) then raise exception 'Not authorized'; end if;
 if h.status<>'draft' then raise exception 'Only draft handoffs can be dispatched'; end if;
 update public.handoffs set status='dispatched',dispatched_at=now(),updated_at=now() where id=target_handoff;
 insert into public.audit_events(actor_id,facility_id,handoff_id,event_type) values(auth.uid(),h.sender_facility_id,target_handoff,'handoff.dispatched');
end; $$;

create or replace function private.acknowledge_handoff(target_handoff uuid,target_version integer,acknowledgement_note text default null)
returns void language plpgsql security definer set search_path='' as $$
declare h public.handoffs%rowtype; v_id uuid;
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 select * into h from public.handoffs where id=target_handoff for update;
 if not found or not private.has_facility_role(h.recipient_facility_id,array['owner','admin','clinician','coordinator']::public.facility_role[]) then raise exception 'Not authorized'; end if;
 select id into v_id from public.handoff_versions where handoff_id=target_handoff and version_number=target_version;
 if v_id is null then raise exception 'Handoff version not found'; end if;
 if h.status not in ('dispatched','in_transit','received','acknowledged') then raise exception 'Handoff is not ready for acknowledgement'; end if;
 insert into public.acknowledgements(handoff_id,handoff_version_id,facility_id,acknowledged_by,note) values(target_handoff,v_id,h.recipient_facility_id,auth.uid(),acknowledgement_note) on conflict(handoff_version_id,facility_id) do nothing;
 update public.handoffs set status='acknowledged',received_at=coalesce(received_at,now()),acknowledged_at=now(),updated_at=now() where id=target_handoff and current_version=target_version;
 insert into public.audit_events(actor_id,facility_id,handoff_id,event_type,event_data) values(auth.uid(),h.recipient_facility_id,target_handoff,'handoff.acknowledged',jsonb_build_object('version',target_version));
end; $$;

drop policy if exists "documents metadata insert by sender" on public.documents;
create policy "clinical staff upload document metadata" on public.documents for insert to authenticated with check(uploaded_by=(select auth.uid()) and exists(select 1 from public.handoff_versions v join public.handoffs h on h.id=v.handoff_id where v.id=handoff_version_id and private.has_facility_role(h.sender_facility_id,array['owner','admin','clinician']::public.facility_role[])));
drop policy if exists "handoff docs upload by sender facility" on storage.objects;
create policy "clinical staff upload handoff docs" on storage.objects for insert to authenticated with check(bucket_id='handoff-documents' and (storage.foldername(name))[1] in(select h.id::text from public.handoffs h where private.has_facility_role(h.sender_facility_id,array['owner','admin','clinician']::public.facility_role[]) and h.status='draft'));
