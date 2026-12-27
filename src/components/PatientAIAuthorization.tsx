import { useState } from "react";
import { FileCheck2, Loader2 } from "lucide-react";
import { supabase } from "../lib/supabase";

type Notice = { kind: "error" | "success"; text: string };

export default function PatientAIAuthorization({ patientId, facilityId, canManage, onNotice }: {
  patientId: string;
  facilityId: string;
  canManage: boolean;
  onNotice: (notice: Notice) => void;
}) {
  const [basis, setBasis] = useState("patient_consent");
  const [reference, setReference] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [recorded, setRecorded] = useState(false);

  async function submit() {
    if (!supabase || !canManage) return;
    if (reference.trim().length < 4) {
      onNotice({ kind: "error", text: "Enter the reference for the patient's consent or other legal authority." });
      return;
    }
    if (!confirmed) {
      onNotice({ kind: "error", text: "Confirm that the referenced consent or legal authority is valid for this processing." });
      return;
    }
    setBusy(true);
    const { data, error } = await supabase.functions.invoke("record-ai-authorization", {
      body: {
        patient_id: patientId,
        facility_id: facilityId,
        consent_basis: basis,
        consent_evidence_reference: reference.trim(),
        authorization_confirmed: confirmed,
      },
    });
    setBusy(false);
    if (error || data?.error) {
      let message = data?.error || error?.message || "Could not record patient AI authorisation.";
      const response = (error as unknown as { context?: Response } | null)?.context;
      if (response && typeof response.clone === "function") {
        try { message = (await response.clone().json())?.error || message; } catch { /* retain fallback */ }
      }
      onNotice({ kind: "error", text: message });
      return;
    }
    setRecorded(true);
    onNotice({ kind: "success", text: "Patient-specific AI authorisation recorded. Facility governance approval is also required." });
  }

  return <section className="panel p-5 sm:p-6">
    <div className="flex items-center gap-2"><FileCheck2 size={18} className="text-brand-600"/><h2 className="font-extrabold">Patient-specific AI authorisation</h2></div>
    <p className="mt-2 text-xs leading-5 text-slate-500">Record the applicable authorisation basis and the reference to the consent or legal authority held in the facility's records. This is required before source documents are sent to an external AI provider.</p>
    {canManage ? <>
      <label className="label mt-4">Authorisation basis</label>
      <select className="field" value={basis} onChange={event => setBasis(event.target.value)}>
        <option value="patient_consent">Patient consent</option>
        <option value="guardian_consent">Guardian consent</option>
        <option value="legal_authority">Other legal authority</option>
      </select>
      <label className="label mt-3">Consent or authority record reference</label>
      <input className="field" value={reference} onChange={event => { setReference(event.target.value); setConfirmed(false); }} maxLength={180} placeholder="Enter the facility record reference"/>
      <label className="mt-3 flex items-start gap-2 text-xs leading-5 text-slate-600"><input type="checkbox" className="mt-1" checked={confirmed} onChange={event => setConfirmed(event.target.checked)}/>I confirm this reference identifies valid consent or another legal authority for this patient's information to be processed by the configured external AI provider.</label>
      <button className="btn-primary mt-3 inline-flex items-center gap-2" disabled={busy || recorded || !confirmed} onClick={submit}>
        {busy ? <Loader2 size={14} className="animate-spin"/> : <FileCheck2 size={14}/>}
        {recorded ? "Authorisation recorded" : "Record authorisation"}
      </button>
    </> : <p className="mt-3 text-xs text-slate-500">An authorised clinician at the sending facility must record this authorisation.</p>}
  </section>;
}
