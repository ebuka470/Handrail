-- Restrict direct client mutation of handoff lifecycle state.
drop policy if exists "handoffs sender may update draft only" on public.handoffs;
revoke update on public.handoffs from authenticated;

-- Authenticated users can discover the limited facility directory to select referral destinations.
create policy "authenticated users can discover facilities"
on public.facilities for select to authenticated using (true);
