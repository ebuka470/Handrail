-- Handrail MVP: simplify receiving and persist AI handoff intelligence.
alter table public.handoff_transfers
  add column if not exists receiver_name text,
  add column if not exists receiver_role text,
  add column if not exists receiver_facility_name text,
  add column if not exists receiver_claimed_at timestamptz;

alter table public.handoff_transfers
  alter column guest_access_enabled set default true;

update public.handoff_transfers
set guest_access_enabled = true
where status = 'created' and guest_access_enabled = false;

alter table public.handoff_transfers
  add constraint handoff_transfers_receiver_name_length
    check (receiver_name is null or length(receiver_name) <= 120),
  add constraint handoff_transfers_receiver_role_length
    check (receiver_role is null or length(receiver_role) <= 80),
  add constraint handoff_transfers_receiver_facility_length
    check (receiver_facility_name is null or length(receiver_facility_name) <= 180);

create table if not exists public.handoff_intelligence (
  id uuid primary key default gen_random_uuid(),
  handoff_id uuid not null references public.handoffs(id) on delete cascade,
  handoff_version_id uuid not null unique references public.handoff_versions(id) on delete cascade,
  summary text not null default '',
  quality_report jsonb not null default '{"issues":[],"missing_fields":[]}'::jsonb
    check (jsonb_typeof(quality_report) = 'object'),
  discrepancies jsonb not null default '[]'::jsonb
    check (jsonb_typeof(discrepancies) = 'array'),
  model text,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists handoff_intelligence_handoff_idx
  on public.handoff_intelligence(handoff_id, updated_at desc);

alter table public.handoff_intelligence enable row level security;
revoke all on public.handoff_intelligence from public, anon, authenticated;
grant select on public.handoff_intelligence to authenticated;

create policy "participants read handoff intelligence"
on public.handoff_intelligence
for select to authenticated
using (private.can_access_handoff(handoff_id));

-- Notifications are scoped to the individual staff account, not a whole facility.
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  facility_id uuid references public.facilities(id) on delete cascade,
  handoff_id uuid references public.handoffs(id) on delete cascade,
  notification_type text not null,
  title text not null,
  body text not null default '',
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists notifications_user_unread_idx
  on public.notifications(user_id, created_at desc) where read_at is null;

alter table public.notifications enable row level security;
revoke all on public.notifications from public, anon, authenticated;
grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;

create policy "staff read own notifications"
on public.notifications for select to authenticated
using (user_id = (select auth.uid()));

create policy "staff mark own notifications read"
on public.notifications for update to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

create or replace function private.notify_handoff_created()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.notifications(user_id, facility_id, handoff_id, notification_type, title, body)
  select fm.user_id, new.recipient_facility_id, new.id, 'handoff.received',
         'New patient handoff', 'A new clinical handoff has been sent to your facility.'
  from public.facility_memberships fm
  where fm.facility_id = new.recipient_facility_id
    and fm.active = true
    and fm.user_id <> new.created_by;
  return new;
end;
$$;
revoke all on function private.notify_handoff_created() from public, anon, authenticated;

drop trigger if exists handoff_created_notification on public.handoffs;
create trigger handoff_created_notification
after insert on public.handoffs
for each row execute function private.notify_handoff_created();

create or replace function private.notify_handoff_acknowledged()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.status is distinct from new.status and new.status = 'acknowledged' then
    insert into public.notifications(user_id, facility_id, handoff_id, notification_type, title, body)
    select fm.user_id, new.sender_facility_id, new.id, 'handoff.acknowledged',
           'Handoff acknowledged', 'The receiving facility has acknowledged receipt of this handoff.'
    from public.facility_memberships fm
    where fm.facility_id = new.sender_facility_id and fm.active = true;
  end if;
  return new;
end;
$$;
revoke all on function private.notify_handoff_acknowledged() from public, anon, authenticated;

drop trigger if exists handoff_acknowledged_notification on public.handoffs;
create trigger handoff_acknowledged_notification
after update of status on public.handoffs
for each row execute function private.notify_handoff_acknowledged();

create or replace function private.notify_transfer_accessed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.accessed_at is null and new.accessed_at is not null then
    insert into public.notifications(user_id, facility_id, handoff_id, notification_type, title, body)
    select fm.user_id, new.sender_facility_id, new.handoff_id, 'handoff.accessed',
           'Handoff opened', 'The receiving side has opened the handoff.'
    from public.facility_memberships fm
    where fm.facility_id = new.sender_facility_id and fm.active = true;
  end if;
  return new;
end;
$$;
revoke all on function private.notify_transfer_accessed() from public, anon, authenticated;

drop trigger if exists handoff_transfer_accessed_notification on public.handoff_transfers;
create trigger handoff_transfer_accessed_notification
after update of accessed_at on public.handoff_transfers
for each row execute function private.notify_transfer_accessed();
