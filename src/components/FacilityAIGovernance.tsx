import { useEffect, useState } from "react";
import { Loader2, ShieldCheck, ShieldOff } from "lucide-react";
import { supabase } from "../lib/supabase";

type Notice = { kind: "error" | "success"; text: string };
type Governance = {
  external_ai_enabled: boolean;
  approval_reference: string | null;
  provider: string | null;
  model: string | null;
  approved_at: string | null;
  approved_by: string | null;
};

const emptyGovernance: Governance = {
  external_ai_enabled: false,
  approval_reference: null,
  provider: null,
  model: null,
  approved_at: null,
  approved_by: null,
};

async function errorMessage(error: any, fallback: string) {
  if (error?.context && typeof error.context.json === "function") {
    try {
      const body = await error.context.clone().json();
      if (typeof body?.error === "string") return body.error;
    } catch { /* use the SDK message below */ }
  }
  return error?.message || fallback;
}

export default function FacilityAIGovernance({ facilityId, canManage, onNotice }: {
  facilityId: string;
  canManage: boolean;
  onNotice: (notice: Notice | null) => void;
}) {
  const [governance, setGovernance] = useState<Governance>(emptyGovernance);
  const [reference, setReference] = useState("");
  const [approvalConfirmed, setApprovalConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  async function load() {
    if (!supabase || !canManage) { setLoading(false); return; }
    setLoading(true);
    const { data, error } = await supabase.functions.invoke("configure-ai-governance", {
      body: { action: "status", facility_id: facilityId },
    });
    if (error || data?.error) {
      onNotice({ kind: "error", text: await errorMessage(error, data?.error || "Could not load facility AI governance.") });
      setLoading(false);
      return;
    }
    const next = { ...emptyGovernance, ...(data?.governance || {}) } as Governance;
    setGovernance(next);
    setReference(next.approval_reference || "");
    setApprovalConfirmed(next.external_ai_enabled);
    setLoading(false);
  }

  useEffect(() => { void load(); }, [facilityId, canManage]);

  async function configure(external_ai_enabled: boolean) {
    if (!supabase || !canManage) return;
    if (external_ai_enabled && reference.trim().length < 4) {
      onNotice({ kind: "error", text: "Enter the facility's approval record reference before enabling external AI processing." });
      return;
    }
    setBusy(true);
    const { data, error } = await supabase.functions.invoke("configure-ai-governance", {
      body: {
        action: "configure",
        facility_id: facilityId,
        external_ai_enabled,
        approval_reference: external_ai_enabled ? reference.trim() : null,
        approval_confirmed: external_ai_enabled && approvalConfirmed,
      },
    });
    setBusy(false);
    if (error || data?.error) {
      onNotice({ kind: "error", text: await errorMessage(error, data?.error || "Could not update facility AI governance.") });
      return;
    }
    await load();
    onNotice({ kind: "success", text: external_ai_enabled ? "Facility approval recorded. External AI processing is enabled for this facility." : "External AI processing has been disabled for this facility." });
  }

  return <section className="panel p-5 sm:p-6">
    <div className="flex items-center gap-2"><ShieldCheck size={18} className="text-brand-600"/><h2 className="font-extrabold">AI processing governance</h2></div>
    <p className="mt-2 text-xs leading-5 text-slate-500">A facility owner or administrator records the facility's approval reference before patient information can be sent to the configured external AI provider. Patient-specific authorisation is also required.</p>
    <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3">
      <div><p className="text-xs font-semibold text-slate-500">External AI processing</p><p className="mt-1 text-sm font-bold">{loading ? "Checking status…" : governance.external_ai_enabled ? "Enabled" : "Disabled"}</p></div>
      {!loading && <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${governance.external_ai_enabled ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>{governance.external_ai_enabled ? "Enabled" : "Approval required"}</span>}
    </div>
    {governance.approved_at && <div className="mt-3 text-xs leading-5 text-slate-500">Approval reference: <span className="font-semibold text-slate-700">{governance.approval_reference}</span><br/>Recorded {new Date(governance.approved_at).toLocaleString()}.</div>}
    {canManage ? <>
      <label className="label mt-4">Facility approval reference</label>
      <input className="field" value={reference} onChange={event => { setReference(event.target.value); setApprovalConfirmed(false); }} maxLength={160} placeholder="Enter the facility governance approval reference"/>
      <label className="mt-3 flex items-start gap-2 text-xs leading-5 text-slate-600"><input type="checkbox" className="mt-1" checked={approvalConfirmed} onChange={event => setApprovalConfirmed(event.target.checked)}/>I confirm this reference identifies the facility&apos;s documented approval to use the configured external AI provider.</label>
      <div className="mt-3 flex flex-wrap gap-2">
        <button className="btn-primary inline-flex items-center gap-2" disabled={busy || loading || !approvalConfirmed} onClick={() => configure(true)}>
          {busy ? <Loader2 size={14} className="animate-spin"/> : <ShieldCheck size={14}/>}
          Enable external AI
        </button>
        <button className="btn-secondary inline-flex items-center gap-2" disabled={busy || loading || !governance.external_ai_enabled} onClick={() => configure(false)}>
          <ShieldOff size={14}/>Disable external AI
        </button>
      </div>
      <p className="mt-2 text-[10px] text-slate-400">The reference should identify the facility's documented governance approval. This setting does not replace patient-specific authorisation.</p>
    </> : <p className="mt-3 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">Only facility owners and administrators can change this setting.</p>}
  </section>;
}
