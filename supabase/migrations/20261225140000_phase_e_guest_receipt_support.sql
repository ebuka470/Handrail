-- Phase E foundation: allow an explicitly labelled passcode-only receipt without inventing a human identity.
alter table public.acknowledgements
  alter column acknowledged_by drop not null;
alter table public.acknowledgements
  add column if not exists transfer_id uuid references public.handoff_transfers(id),
  add column if not exists assurance_level text not null default 'authenticated_member'
    check (assurance_level in ('authenticated_member','guest_passcode'));
create index if not exists acknowledgements_transfer_idx on public.acknowledgements(transfer_id)
  where transfer_id is not null;
