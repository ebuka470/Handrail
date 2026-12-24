drop policy if exists "handoffs sender may update draft only" on public.handoffs;
revoke update on public.handoffs from authenticated;
