-- Receiver access is now passcode-only. Sender-side authorisation remains required.
alter table public.handoff_transfers
  alter column guest_access_enabled set default true;

update public.handoff_transfers
set guest_access_enabled = true
where status in ('created', 'authorized');
