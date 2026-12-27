-- Remove the obsolete per-facility and per-patient AI approval gates.
-- Sender authentication and facility membership checks remain in the AI Edge Functions.
drop function if exists public.can_process_ai(uuid, uuid);
drop table if exists public.patient_ai_authorizations;
drop table if exists public.facility_ai_governance;
