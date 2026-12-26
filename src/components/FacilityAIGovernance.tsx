import { useState } from "react";
import { Loader2, ShieldCheck, ShieldOff } from "lucide-react";
import { supabase } from "../lib/supabase";

type Notice = { kind: "error" | "success"; text: string };

export default function FacilityAIGovernance({ facilityId, canManage, onNotice }: {
  facilityId: string;
  canManage: boolean;
  onNotice: (notice: Notice | null) => void;
}) {
  const [reference, setReference] = useState("");
  const [busy, setBusy] = useState(false);
  const [enabled, setEnabled] = useState(false);

  async function configure(external_ai_enabled: boolean) {
    if (!supabase || !canManage) return;
    if (external_ai_enabled && reference.trim().length < 4) {
      onNotice({ kind: "error", text: "Enter a demo-only governance reference first." });
      return;
    }
    setBusy(true);
    const { data, error } = await supabase.functions.invoke("configure-ai-governance", {
      body: {
        facility_id: facilityId,
        external_ai_enabled,
        approval_reference: external_ai_enabled ? reference.trim() : null,
        provider: "google",
        model: "gemini-3.5-flash-lite",
      },
    });
    setBusy(false);
    if (error || data?.error) {
      onNotice({ kind: "error", text: data?.error || error?.message || "Could not update AI governance." });
      return;
    }
    setEnabled(external_ai_enabled);
    onNotice({ kind: "success", text: external_ai_enabled ? "External AI processing enabled for this synthetic-data demo facility." : "External AI processing disabled." });
  }

  return <section className="panel p-5 sm:p-6">
    <div className="flex items-center gap-2"><ShieldCheck size={18} className="text-brand-600"/><h2 className="font-extrabold">AI processing governance</h2></div>
    <p className="mt-2 text-xs leading-5 text-slate-500">External AI processing stays disabled until a facility owner or administrator records its governance approval. Patient-specific authorisation is also required before extraction or handoff analysis.</p>
    <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900">
      <b>Hackathon restriction:</b> This build is for synthetic records only. The demo reference below is not legal, vendor or clinical approval and must never be used to authorise processing of real patient information.
    </div>
    {canManage ? <>
      <label className="label mt-4">Synthetic demo reference</label>
      <input className="field" value={reference} onChange={event => setReference(event.target.value)} maxLength={160} placeholder="SYNTHETIC_DEMO_ONLY"/>
      <div className="mt-3 flex flex-wrap gap-2">
        <button className="btn-primary inline-flex items-center gap-2" disabled={busy} onClick={() => configure(true)}>
          {busy ? <Loader2 size={14} className="animate-spin"/> : <ShieldCheck size={14}/>}
          Enable AI for synthetic demo
        </button>
        <button className="btn-secondary inline-flex items-center gap-2" disabled={busy} onClick={() => configure(false)}>
          <ShieldOff size={14}/>Disable external AI
        </button>
      </div>
      <p className="mt-2 text-[10px] text-slate-400">This screen records the facility-level setting. It does not replace patient-specific authorisation.</p>
    </> : <p className="mt-3 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">Only facility owners and administrators can change this setting.</p>}
    <p className="mt-2 text-[10px] text-slate-400">Current session state: {enabled ? "Enabled in this session" : "Not confirmed in this session"}. The backend remains authoritative.</p>
  </section>;
}
