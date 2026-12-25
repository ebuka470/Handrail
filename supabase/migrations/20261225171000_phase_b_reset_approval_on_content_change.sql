-- Any clinical-content edit invalidates the prior review decision.
create or replace function private.reset_handoff_version_review()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.reviewed_by := null;
  new.reviewed_at := null;
  return new;
end;
$$;
revoke all on function private.reset_handoff_version_review() from public, anon, authenticated;

drop trigger if exists handoff_version_content_resets_review on public.handoff_versions;
create trigger handoff_version_content_resets_review
before update of referral_reason, clinical_summary, history_of_presenting_illness,
  relevant_history, medications, allergies, observations, requested_action, urgency
on public.handoff_versions
for each row execute function private.reset_handoff_version_review();
