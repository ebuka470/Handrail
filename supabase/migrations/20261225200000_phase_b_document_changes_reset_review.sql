-- Any supporting-document change invalidates the previous clinician approval.
create or replace function private.reset_handoff_review_on_document_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    update public.handoff_versions set reviewed_by = null, reviewed_at = null where id = old.handoff_version_id;
    return old;
  elsif tg_op = 'UPDATE' then
    update public.handoff_versions set reviewed_by = null, reviewed_at = null where id = old.handoff_version_id;
    update public.handoff_versions set reviewed_by = null, reviewed_at = null where id = new.handoff_version_id;
    return new;
  else
    update public.handoff_versions set reviewed_by = null, reviewed_at = null where id = new.handoff_version_id;
    return new;
  end if;
end;
$$;
revoke all on function private.reset_handoff_review_on_document_change() from public, anon, authenticated;
drop trigger if exists documents_reset_handoff_review on public.documents;
create trigger documents_reset_handoff_review
after insert or update or delete on public.documents
for each row execute function private.reset_handoff_review_on_document_change();
