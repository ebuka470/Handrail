alter table public.handoff_transfers
  add column if not exists recipient_email text;

alter table public.handoff_transfers
  add constraint handoff_transfers_recipient_email_format
  check (recipient_email is null or recipient_email ~* '^[A-Z0-9._%+\-]+@[A-Z0-9.\-]+\.[A-Z]{2,}$');

alter table public.handoff_transfers
  alter column guest_access_enabled set default false;

update public.handoff_transfers
set guest_access_enabled = false
where status = 'created';