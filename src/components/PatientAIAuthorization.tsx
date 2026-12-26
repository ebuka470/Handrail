import { useState } from "react";
import { FileCheck2, Loader2 } from "lucide-react";
import { supabase } from "../lib/supabase";

type Notice = { kind: "error" | "success"; text: string };

export default function PatientAIAuthorization({ patientId, facilityId, canManage, onNotice }: {
  patientId: string;
  facilityId: string;
  canManage: boolean;
  onNotice: (notice: Notice | null) => void;
}) {
  const [basis, setBasis] = useState("patient_consent");
  const [reference, setReference] = useState("");
  const [busy, setBusy] = useState(false);
  const [recorded, setRecorded] = useState(false);

  async function submit() {
    if (!supabase || !canManage) return;
    if (reference.trim().length < 4) {
      onNotice({ kind: "error", text: "Enter a synthetic demo authorisation reference." });
      return;
    }
    setBusy(true);
    const { data, error } = await supabase.functions.invoke("record-ai-authorization", {
      body: {
        patient_id: patientId,
        facility_id: facilityId,
        consent_basis: basis,
        consent_evidence_reference: reference.trim(),
      },
    });
    setBusy(false);
    if (error || data?.error) {
      onNotice({ kind: "error", text: data?.error || error?.message || "Could not record patient AI authorisation." });
      return;
    }
    setRecorded(true);
    onNotice({ kind: "success", text: "Synthetic demo authorisation recorded. AI processing is still subject to facility governance." });
  }

  return <section className="panel p-5 sm:p-6">
    <div className="flex items-center gap-2"><FileCheck2 size={18} className="text-brand-600"/><h2 className="font-extrabold">Patient-specific AI authorisation</h2></div>
    <p className="mt-2 text-xs leading-5 text-slate-500">The AI extraction and handoff-check services require a recorded patient-specific authorisation basis and evidence reference before sending source documents to an external AI provider.</p>
    <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900">
      <b>Synthetic records only.</b> This form records a reference, not a consent document. Do not enter real patient details or use a demo reference as authority to process real patient information.
    </div>
    {canManage ? <>
      <label className="label mt-4">Authorisation basis</label>
      <select className="field" value={basis} onChange={event => setBasis(event.target.value)}>
        <option value="patient_consent">Patient consent (synthetic demo)</option>
        <option value="guardian_consent">Guardian consent (synthetic demo)</option>
        <option value="legal_authority">Legal authority (synthetic demo)</option>
      </select>
      <label className="label mt-3">Synthetic evidence reference</label>
      <input className="field" value={reference} onChange={event => setReference(event.target.value)} maxLength={180} placeholder="SYNTHETIC_DEMO_AUTH_REFERENCE"/>
      <button className="btn-primary mt-3 inline-flex items-center gap-2" disabled={busy || recorded} onClick={submit}>
        {busy ? <Loader2 size={14} className="animate-spin"/> : <FileCheck2 size={14}/>}
        {recorded ? "Demo authorisation recorded" : "Record synthetic demo authorisation"}
      </button>
    </> : <p className="mt-3 text-xs text-slate-500">An authorised clinician at the sending facility must record this reference.</p>}
  </section>;
}
