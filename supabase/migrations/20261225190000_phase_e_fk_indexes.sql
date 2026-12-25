-- Add covering indexes for the new and previously flagged foreign keys.
create index if not exists document_extractions_created_by_idx on public.document_extractions(created_by);
create index if not exists document_extractions_reviewed_by_idx on public.document_extractions(reviewed_by);
create index if not exists handoff_followups_created_by_idx on public.handoff_followups(created_by);
create index if not exists handoff_followups_facility_id_idx on public.handoff_followups(facility_id);
create index if not exists handoff_followups_version_idx on public.handoff_followups(handoff_version_id);
create index if not exists handoff_transfers_authorized_user_idx on public.handoff_transfers(authorized_user_id);
create index if not exists handoff_transfers_created_by_idx on public.handoff_transfers(created_by);
create index if not exists handoff_transfers_version_idx on public.handoff_transfers(handoff_version_id);
create index if not exists handoff_transfers_sender_facility_idx on public.handoff_transfers(sender_facility_id);
create index if not exists handoff_versions_reviewed_by_idx on public.handoff_versions(reviewed_by);
create index if not exists facility_device_keys_user_id_idx on public.facility_device_keys(user_id);
create index if not exists facility_device_keys_approved_by_idx on public.facility_device_keys(approved_by);
create index if not exists private_facility_invites_created_by_idx on private.facility_invites(created_by);
