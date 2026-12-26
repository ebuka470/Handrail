-- Only authorized staff roles may create follow-up timeline events.
-- Viewers remain read-only. Facility membership and handoff participation
-- are both required; cancelled handoffs cannot receive new follow-ups.
drop policy if exists "authorized staff add handoff followups"
  on public.handoff_followups;

create policy "authorized staff add handoff followups"
  on public.handoff_followups
  for insert
  to authenticated
  with check (
    created_by = (select auth.uid())
    and private.has_facility_role(
      facility_id,
      array['owner','admin','clinician','coordinator']::public.facility_role[]
    )
    and exists (
      select 1
      from public.handoffs h
      where h.id = handoff_followups.handoff_id
        and (
          handoff_followups.facility_id = h.sender_facility_id
          or handoff_followups.facility_id = h.recipient_facility_id
        )
        and h.status <> 'cancelled'::public.handoff_status
    )
  );
