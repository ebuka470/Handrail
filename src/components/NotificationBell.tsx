import { useCallback, useEffect, useState } from "react";
import { Bell, CheckCheck, Loader2 } from "lucide-react";
import { supabase } from "../lib/supabase";

type NotificationRow = {
  id: string;
  handoff_id: string | null;
  notification_type: string;
  title: string;
  body: string;
  read_at: string | null;
  created_at: string;
};

export default function NotificationBell({ userId, onSelect }: {
  userId: string;
  onSelect: (handoffId: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<NotificationRow[]>([]);
  const [loading, setLoading] = useState(false);
  const unread = rows.filter(row => !row.read_at).length;

  const load = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    const { data, error } = await supabase.from("notifications")
      .select("id,handoff_id,notification_type,title,body,read_at,created_at")
      .order("created_at", { ascending: false })
      .limit(20);
    setLoading(false);
    if (!error) setRows((data ?? []) as NotificationRow[]);
  }, []);

  useEffect(() => {
    void load();
    if (!supabase) return;
    const channel = supabase.channel("handrail-notifications-" + userId)
      .on("postgres_changes", {
        event: "INSERT",
        schema: "public",
        table: "notifications",
        filter: "user_id=eq." + userId,
      }, () => { void load(); })
      .subscribe();
    return () => { void supabase?.removeChannel(channel); };
  }, [load, userId]);

  async function openNotification(row: NotificationRow) {
    if (!supabase) return;
    if (!row.read_at) {
      const readAt = new Date().toISOString();
      await supabase.from("notifications").update({ read_at: readAt }).eq("id", row.id);
      setRows(current => current.map(item => item.id === row.id ? { ...item, read_at: readAt } : item));
    }
    setOpen(false);
    if (row.handoff_id) onSelect(row.handoff_id);
  }

  async function markAllRead() {
    if (!supabase || !unread) return;
    const readAt = new Date().toISOString();
    const ids = rows.filter(row => !row.read_at).map(row => row.id);
    await supabase.from("notifications").update({ read_at: readAt }).in("id", ids);
    setRows(current => current.map(row => ids.includes(row.id) ? { ...row, read_at: readAt } : row));
  }

  return <div className="relative">
    <button aria-label="Notifications" title="Notifications" className="relative rounded-xl border border-slate-200 bg-white p-2.5 text-slate-500" onClick={() => { setOpen(value => !value); if (!open) void load(); }}>
      <Bell size={17}/>
      {unread > 0 ? <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[9px] font-bold text-white">{unread > 9 ? "9+" : unread}</span> : null}
    </button>
    {open ? <div className="absolute right-0 top-12 z-50 w-[min(360px,calc(100vw-32px))] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
        <div><p className="text-sm font-extrabold">Notifications</p><p className="text-[10px] text-slate-400">{unread} unread</p></div>
        <button className="inline-flex items-center gap-1 text-[10px] font-semibold text-brand-700 disabled:opacity-40" disabled={!unread} onClick={markAllRead}><CheckCheck size={13}/>Mark all read</button>
      </div>
      <div className="max-h-[360px] overflow-y-auto">
        {loading ? <div className="flex items-center justify-center gap-2 p-6 text-xs text-slate-400"><Loader2 size={14} className="animate-spin"/>Loading…</div>
          : !rows.length ? <p className="p-6 text-center text-xs text-slate-400">No notifications yet.</p>
          : rows.map(row => <button key={row.id} onClick={() => openNotification(row)} className={`block w-full border-b border-slate-50 px-4 py-3 text-left hover:bg-slate-50 ${row.read_at ? "" : "bg-blue-50/50"}`}>
            <span className="flex items-start gap-2"><span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${row.read_at ? "bg-slate-200" : "bg-blue-600"}`}/><span className="min-w-0 flex-1"><span className="block text-xs font-bold text-ink">{row.title}</span><span className="mt-1 block text-[11px] leading-5 text-slate-500">{row.body}</span><span className="mt-1 block text-[10px] text-slate-400">{new Date(row.created_at).toLocaleString()}</span></span></span>
          </button>)}
      </div>
    </div> : null}
  </div>;
}
