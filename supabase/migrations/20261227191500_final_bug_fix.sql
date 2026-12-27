-- The receiving-facility claim screen reads the facility row before invoking
-- claim_handoff_facility. Keep row visibility governed by the existing RLS
-- SELECT policy ("authenticated users can discover facilities").
GRANT SELECT ON TABLE public.facilities TO authenticated;
