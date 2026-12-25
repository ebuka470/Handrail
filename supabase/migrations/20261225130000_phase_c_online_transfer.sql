-- Phase C: server-rendezvous transfer invitations. QR locator and passcode are stored only as hashes.
create table if not exists public.handoff_transfers (
  id uuid primary key default gen_random_uuid(),
  handoff_id uuid not null references public.handoffs(id) on delete cascade,
  handoff_version_id uuid not null references public.handoff_versions(id),
  sender_facility_id uuid not null references public.facilities(id),
  recipient_facility_id uuid not null references public.facilities(id),
  locator_hash text not null unique,
  secret_hash text,
  secret_salt text,
  grant_hash text,
  grant_expires_at timestamptz,
  guest_access_enabled boolean not null default false,
  status text not null default 'created' check (status in ('created','authorized','revoked','expired')),
  failed_attempts integer not null default 0 check (failed_attempts between 0 and 5),
  locked_until timestamptz,
  expires_at timestamptz not null,
  created_by uuid not null references auth.users(id),
  authorized_user_id uuid references auth.users(id),
  authorized_at timestamptz,
  accessed_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((secret_hash is null) = (secret_salt is null)),
  check (sender_facility_id <> recipient_facility_id)
);
create index if not exists handoff_transfers_handoff_idx on public.handoff_transfers(handoff_id, created_at desc);
create index if not exists handoff_transfers_recipient_idx on public.handoff_transfers(recipient_facility_id, status, expires_at);
alter table public.handoff_transfers enable row level security;
revoke all on public.handoff_transfers from public, anon, authenticated;

create or replace function public.record_transfer_failure(target_transfer_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.handoff_transfers
  set failed_attempts = case when failed_attempts + 1 >= 5 then 0 else failed_attempts + 1 end,
      locked_until = case when failed_attempts + 1 >= 5 then now() + interval '15 minutes' else locked_until end,
      updated_at = now()
  where id = target_transfer_id and status = 'created';
$$;
revoke all on function public.record_transfer_failure(uuid) from public, anon, authenticated;
grant execute on function public.record_transfer_failure(uuid) to service_role;
