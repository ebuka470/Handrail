-- Explicit deny policy documents that transfer locators and passcode hashes are server-only.
create policy "deny client access to handoff transfer secrets"
on public.handoff_transfers
for all
to anon, authenticated
using (false)
with check (false);
