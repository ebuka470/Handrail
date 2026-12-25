-- Phase E: append-only handoff follow-up timeline.
create table if not exists public.handoff_followups (
  id uuid primary key default gen_random_uuid(),
  handoff_id uuid not null references public.handoffs(id) on delete cascade,
  handoff_version_id uuid not null references public.handoff_versions(id),
  facility_id uuid not null references public.facilities(id),
  created_by uuid not null references auth.users(id),
  event_type text not null check (event_type in ('clarification_request','clarification_response','status_update','action_recorded','note')),
  message text not null check (char_length(trim(message)) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index if not exists handoff_followups_timeline_idx on public.handoff_followups(handoff_id, created_at asc);
alter table public.handoff_followups enable row level security;
create policy "participants read handoff followups"
on public.handoff_followups for select to authenticated
using (private.can_access_handoff(handoff_id));
create policy "participant members add handoff followups"
on public.handoff_followups for insert to authenticated
with check (
  created_by = (select auth.uid())
  and private.is_facility_member(facility_id)
  and exists (
    select 1 from public.handoffs h
    where h.id = handoff_id
      and facility_id in (h.sender_facility_id, h.recipient_facility_id)
      and h.status not in ('cancelled')
  )
);
revoke all on public.handoff_followups from public, anon;
grant select, insert on public.handoff_followups to authenticated;
