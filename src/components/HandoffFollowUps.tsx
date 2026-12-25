import { useEffect, useState } from "react";
import { Activity, MessageCircle, Plus, RefreshCw, Send } from "lucide-react";
import { supabase } from "../lib/supabase";
import type { Facility } from "../types";

type Notice = { kind: "error" | "success"; text: string };
type Followup = {
  id: string;
  event_type: string;
  message: string;
  created_at: string;
  facility_id: string;
  handoff_version_id: string;
  facilities?: { name: string } | { name: string }[] | null;
  handoff_versions?: { version_number: number } | { version_number: number }[] | null;
};
const eventLabels: Record<string, string> = {
  clarification_request: "Clarification requested",
  clarification_response: "Clarification response",
  status_update: "Status update",
  action_recorded: "Action recorded",
  note: "Note",
};

export default function HandoffFollowUps({ handoffId, versionId, facility, canWrite, onNotice }: {
  handoffId: string;
  versionId: string;
  facility: Facility;
  canWrite: boolean;
  onNotice: (notice: Notice) => void;
}) {
  const [items, setItems] = useState<Followup[]>([]);
  const [eventType, setEventType] = useState("status_update");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    if (!supabase) return;
    const { data, error } = await supabase.from("handoff_followups")
      .select("id,event_type,message,created_at,facility_id,handoff_version_id,facilities(name),handoff_versions(version_number)")
      .eq("handoff_id", handoffId).order("created_at", { ascending: true }).limit(100);
    if (error) {
      onNotice({ kind: "error", text: "Could not load follow-up history: " + error.message });
      return;
    }
    setItems((data ?? []) as unknown as Followup[]);
  }

  useEffect(() => { void load(); }, [handoffId]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase || !message.trim()) return;
    setBusy(true);
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) {
      setBusy(false);
      onNotice({ kind: "error", text: "Sign in again to add a follow-up." });
      return;
    }
    const { error } = await supabase.from("handoff_followups").insert({
      handoff_id: handoffId,
      handoff_version_id: versionId,
      facility_id: facility.id,
      created_by: auth.user.id,
      event_type: eventType,
      message: message.trim(),
    });
    setBusy(false);
    if (error) {
      onNotice({ kind: "error", text: error.message });
      return;
    }
    setMessage("");
    await load();
    onNotice({ kind: "success", text: "Follow-up added to the handoff timeline." });
  }

  return <section className="panel p-5 sm:p-6">
    <div className="flex items-center justify-between gap-3">
      <div className="flex items-center gap-2"><Activity size={18} className="text-brand-600"/><h2 className="font-extrabold">Follow-up timeline</h2></div>
      <button className="rounded-lg p-2 text-slate-400 hover:bg-slate-50" title="Refresh timeline" onClick={() => void load()}><RefreshCw size={15}/></button>
    </div>
    <p className="mt-1 text-xs leading-5 text-slate-500">Clarifications, status updates and actions are appended to this handoff. Earlier entries remain part of the record.</p>
    {items.length ? <div className="mt-5 space-y-4">
      {items.map(item => {
        const facilityRow = Array.isArray(item.facilities) ? item.facilities[0] : item.facilities;
        const versionRow = Array.isArray(item.handoff_versions) ? item.handoff_versions[0] : item.handoff_versions;
        return <div key={item.id} className="relative flex gap-3">
          <div className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-600"><MessageCircle size={15}/></div>
          <div className="min-w-0 flex-1 border-b border-slate-100 pb-4">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="text-sm font-bold text-ink">{eventLabels[item.event_type] || "Follow-up"}</span>
              <span className="text-[10px] text-slate-400">v{versionRow?.version_number ?? "—"}</span>
            </div>
            <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-700">{item.message}</p>
            <p className="mt-2 text-[10px] text-slate-400">{facilityRow?.name ?? "Facility"} · {new Date(item.created_at).toLocaleString()}</p>
          </div>
        </div>;
      })}
    </div> : <div className="mt-5 rounded-xl bg-slate-50 p-4 text-center text-xs text-slate-400">No follow-ups have been recorded yet.</div>}
    {canWrite && <form className="mt-5 border-t border-slate-100 pt-4" onSubmit={submit}>
      <label className="label">Add a follow-up</label>
      <select className="field" value={eventType} onChange={e => setEventType(e.target.value)}>
        <option value="status_update">Status update</option>
        <option value="clarification_request">Request clarification</option>
        <option value="clarification_response">Clarification response</option>
        <option value="action_recorded">Action recorded</option>
        <option value="note">Note</option>
      </select>
      <textarea className="field mt-3 min-h-[90px]" maxLength={4000} value={message} onChange={e => setMessage(e.target.value)} placeholder="Record the update or clarification. Keep it factual and relevant to this handoff."/>
      <div className="mt-2 flex items-center justify-between gap-3">
        <span className="text-[10px] text-slate-400">{message.length}/4000</span>
        <button className="btn-primary inline-flex items-center gap-2" disabled={busy || !message.trim()}><Send size={14}/>{busy ? "Saving…" : "Add follow-up"}</button>
      </div>
    </form>}
    {!canWrite && <p className="mt-4 text-[11px] text-slate-400">This handoff is closed or cancelled. The timeline is read-only.</p>}
  </section>;
}
