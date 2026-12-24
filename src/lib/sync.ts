import type { SupabaseClient } from "@supabase/supabase-js";
import { getPendingAcknowledgements, notifySyncQueueChanged, removePendingAcknowledgement } from "./offline";

let activeSync: Promise<number> | null = null;

export function flushPendingAcknowledgements(client: SupabaseClient): Promise<number> {
  if (!navigator.onLine) return Promise.resolve(0);
  if (activeSync) return activeSync;

  activeSync = (async () => {
    let synced = 0;
    const { data: authData, error: authError } = await client.auth.getUser();
    if (authError || !authData.user) return 0;
    const pending = (await getPendingAcknowledgements()).sort(
      (a, b) => a.queuedAt.localeCompare(b.queuedAt),
    );

    for (const item of pending) {
      if (!navigator.onLine) break;
      if (item.actorId !== authData.user.id) continue;
      const { error } = await client.rpc("acknowledge_handoff_synced", {
        target_handoff: item.handoffId,
        target_version: item.version,
        client_event_id: item.eventId,
        acknowledgement_note: null,
      });

      if (error) {
        // A server-side validation error must not be replayed forever.
        // Network/5xx failures stay queued for a later retry.
        const status = (error as { status?: number }).status;
        if (status === 401 || status === 403) break;
        if (status && status >= 400 && status < 500) {
          await removePendingAcknowledgement(item.eventId);
          continue;
        }
        break;
      }

      await removePendingAcknowledgement(item.eventId);
      synced += 1;
    }

    notifySyncQueueChanged();
    return synced;
  })().finally(() => {
    activeSync = null;
  });

  return activeSync;
}
