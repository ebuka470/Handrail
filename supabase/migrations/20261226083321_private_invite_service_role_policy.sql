-- Private facility invitations are managed only by trusted server-side workflows.
alter table private.facility_invites enable row level security;

drop policy if exists "service role manages facility invitations"
  on private.facility_invites;

create policy "service role manages facility invitations"
  on private.facility_invites
  for all
  to service_role
  using (true)
  with check (true);

-- Do not grant direct invitation-table access to browser roles.
revoke all on table private.facility_invites from anon, authenticated;
