import { useEffect, useState } from "react";
import { AlertCircle, ArrowLeft, CheckCircle2, Clock3, FileText, KeyRound, Loader2, ShieldCheck, Copy } from "lucide-react";
import { supabase } from "./lib/supabase";

const shortReference=(id:string)=>id.length>8?`${id.slice(0,4)}-${id.slice(-4)}`.toUpperCase():id.toUpperCase();
const documentDisplayName=(name:string,index:number)=>{
  const base=name.split(/[\\/]/).pop()||name;
  if(/^file_[a-f0-9-]{12,}\\.(png|jpe?g|webp|pdf)$/i.test(base)||/^[a-f0-9-]{32,}\\.(png|jpe?g|webp|pdf)$/i.test(base))return `Source Document ${index+1}`;
  return base.replace(/\\.[^.]+$/,"").replace(/[_-]+/g," ").replace(/\\s+/g," ").trim().replace(/\\b\\w/g,c=>c.toUpperCase())||`Source Document ${index+1}`;
};
const observationLabel=(key:string)=>{
  const labels:Record<string,string>={bp:"BP",blood_pressure:"BP",spo2:"SpO₂",oxygen_saturation:"SpO₂",rr:"RR",hr:"HR",pr:"Pulse",temp:"Temperature",temperature:"Temperature",haemoglobin:"Haemoglobin",hemoglobin:"Haemoglobin",hb:"Haemoglobin",rbs:"Random blood sugar",fbs:"Fasting blood sugar"};
  return labels[key.toLowerCase()]||key.replace(/[_-]+/g," ").replace(/\\b\\w/g,c=>c.toUpperCase());
};
function ObservationsGrid({value}:{value:unknown}){
  const entries=value&&typeof value==="object"&&!Array.isArray(value)?Object.entries(value as Record<string,unknown>):[];
  if(!entries.length)return <p className="text-sm text-slate-500">Not recorded</p>;
  return <div className="mt-3 grid grid-cols-2 gap-2">{entries.map(([key,val])=><div key={key} className="rounded-xl border border-slate-100 bg-slate-50 p-3"><p className="text-[11px] font-semibold text-slate-500">{observationLabel(key)}</p><p className="mt-1 break-words text-sm font-bold text-slate-800">{val==null||val===""?"Not recorded":typeof val==="object"?JSON.stringify(val):String(val)}</p></div>)}</div>;
}

type Preview = {
  sender_facility: string;
  recipient_facility: string;
  referral_type: string;
  urgency: string;
  supporting_documents: number;
  expires_at: string;
};
type FullPacket = {
  handoff: { id: string; status: string; version: number };
  patient: { given_name: string; family_name: string; date_of_birth: string | null; sex: string | null; local_reference: string | null };
  clinical_record: Record<string, unknown>;
  documents: { id: string; file_name: string; mime_type: string; file_size: number; signed_url: string | null }[];
  assurance: string;
  access_expires_at: string;
  recipient_facility: { id: string; name: string; city: string | null; state: string | null; claimed: boolean };
};

export default function OnlineReceivePage({ locator, facilityId }: { locator: string; facilityId: string | null }) {
  const [preview, setPreview] = useState<Preview | null>(null);
  const [passcode, setPasscode] = useState("");
  const [packet, setPacket] = useState<FullPacket | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [grantToken, setGrantToken] = useState("");
  const [receipt, setReceipt] = useState<{ acknowledged_at: string; assurance: string } | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      if (!supabase) { setError("Handrail is not connected to its secure transfer service."); return; }
      const { data, error } = await supabase.functions.invoke("resolve-handoff-transfer", {
        body: { action: "preview", locator, facility_id: facilityId },
      });
      if (!alive) return;
      if (error || data?.error) setError(data?.error || error?.message || "Could not load this transfer.");
      else setPreview(data as Preview);
    })();
    return () => { alive = false; };
  }, [locator]);

  async function unlock() {
    if (!supabase) return;
    setBusy(true);
    setError("");
    const { data: unlocked, error: unlockError } = await supabase.functions.invoke("resolve-handoff-transfer", {
      body: { action: "unlock", locator, passcode, facility_id: facilityId },
    });
    if (unlockError || unlocked?.error) {
      setBusy(false);
      setError(unlocked?.error || unlockError?.message || "Could not verify the passcode.");
      return;
    }
    setGrantToken(String(unlocked.grant_token || ""));
    const { data: full, error: fullError } = await supabase.functions.invoke("resolve-handoff-transfer", {
      body: { action: "full", locator, grant_token: unlocked.grant_token, facility_id: facilityId },
    });
    setBusy(false);
    if (fullError || full?.error) {
      setError(full?.error || fullError?.message || "The full handoff could not be opened.");
      return;
    }
    setPacket(full as FullPacket);
    setPasscode("");
  }

  async function acknowledge() {
    if (!supabase || !grantToken) return;
    setBusy(true);
    setError("");
    const { data, error } = await supabase.functions.invoke("resolve-handoff-transfer", {
      body: { action: "acknowledge", locator, grant_token: grantToken, facility_id: facilityId },
    });
    setBusy(false);
    if (error || data?.error) {
      setError(data?.error || error?.message || "Could not record receipt.");
      return;
    }
    setReceipt({
      acknowledged_at: String(data.acknowledged_at || new Date().toISOString()),
      assurance: String(data.assurance || "Receipt recorded"),
    });
  }

  if (packet) {
    const record = packet.clinical_record;
    const patientName = [packet.patient.given_name, packet.patient.family_name].filter(Boolean).join(" ");
    return <div className="min-h-screen bg-[#f4f6fa] px-4 py-6 sm:px-6">
      <div className="mx-auto max-w-3xl">
        <a href="/receive" className="inline-flex items-center gap-2 text-sm font-semibold text-brand-600"><ArrowLeft size={16}/>Receive another handoff</a>
        <section className="panel mt-6 p-5 sm:p-7">
          <div className="flex items-center gap-2 text-emerald-700"><CheckCircle2 size={17}/><span className="text-xs font-bold uppercase tracking-widest">Full handoff unlocked</span></div>
          <h1 className="mt-2 text-2xl font-extrabold">{patientName || "Patient handoff"}</h1>
          <div className="mt-1 flex items-center gap-2 text-xs text-slate-400"><span>Handoff {shortReference(packet.handoff.id)} · Version {packet.handoff.version}</span><button type="button" aria-label="Copy full handoff reference" title="Copy full reference" onClick={()=>{void navigator.clipboard.writeText(packet.handoff.id)}} className="rounded-md p-1 hover:bg-slate-100"><Copy size={13}/></button></div>
          <div className="mt-4 rounded-xl border border-blue-100 bg-blue-50 p-3 text-xs leading-5 text-blue-900"><ShieldCheck size={14} className="mr-1 inline"/>{packet.assurance}. Access grant expires {new Date(packet.access_expires_at).toLocaleTimeString()}.</div>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl bg-slate-50 p-3"><p className="label">Date of birth</p><p className="text-sm font-semibold">{packet.patient.date_of_birth || "Not recorded"}</p></div>
            <div className="rounded-xl bg-slate-50 p-3"><p className="label">Sex</p><p className="text-sm font-semibold">{packet.patient.sex || "Not recorded"}</p></div>
            <div className="rounded-xl bg-slate-50 p-3 sm:col-span-2"><p className="label">Local reference</p><p className="text-sm font-semibold">{packet.patient.local_reference || "Not recorded"}</p></div>
          </div>
          {[
            ["Referral reason", record.referral_reason],
            ["AI handoff summary", record.ai_summary],
            ["Clinical summary / notes", record.clinical_summary],
            ["History of presenting illness", record.history_of_presenting_illness],
            ["Relevant history", record.relevant_history],
            ["Medications", record.medications],
            ["Allergies", record.allergies],
            ["Requested action", record.requested_action],
            ["Urgency", record.urgency],
          ].map(([label, value]) => <div key={String(label)} className="mt-5 border-t border-slate-100 pt-4">
            <p className="label">{String(label)}</p>
            <p className="whitespace-pre-wrap text-sm leading-6 text-slate-700">{value ? String(value) : "Not provided"}</p>
          </div>)}
          <div className="mt-5 border-t border-slate-100 pt-4"><p className="label">Observations</p><ObservationsGrid value={record.observations}/></div>
          <div className="mt-6 border-t border-slate-100 pt-4">
            {error && <p className="mb-3 rounded-lg bg-red-50 p-3 text-xs text-red-700">{error}</p>}
            {receipt ? <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
              <div className="flex items-center gap-2 text-sm font-bold text-emerald-800"><CheckCircle2 size={16}/>Receipt acknowledged</div>
              <p className="mt-2 text-xs leading-5 text-emerald-900">Version {packet.handoff.version} · {new Date(receipt.acknowledged_at).toLocaleString()}</p>
              <p className="mt-1 text-[11px] leading-5 text-emerald-800">{receipt.assurance}. This confirms receipt of the packet, not clinical acceptance or transfer of responsibility.</p>
            </div> : <div>
              <h2 className="font-extrabold">Acknowledge receipt</h2>
              <p className="mt-1 text-xs leading-5 text-slate-500">Confirm that this exact version reached your receiving workflow. This records receipt only, not clinical acceptance or transfer of responsibility.</p>
              <button className="btn-primary mt-3 w-full" disabled={busy} onClick={acknowledge}>{busy ? "Recording receipt…" : "Acknowledge version " + packet.handoff.version}</button>
            </div>}
          </div>
          {receipt && !packet.recipient_facility.claimed && <div className="mt-5 rounded-xl border border-blue-200 bg-blue-50 p-4">
            <div className="flex items-center gap-2 text-sm font-bold text-blue-900"><ShieldCheck size={16}/>Register your receiving facility</div>
            <p className="mt-2 text-xs leading-5 text-blue-900">You have received the handoff for <strong>{packet.recipient_facility.name}</strong>. Register this facility now to associate it with a Handrail account. Registration is optional and does not affect the handoff you just received.</p>
            <a className="btn-primary mt-3 inline-flex w-full justify-center" href={"/?claimFacility="+encodeURIComponent(packet.recipient_facility.id)+"&claimHandoff="+encodeURIComponent(packet.handoff.id)}>Register facility</a>
          </div>}
          {receipt && packet.recipient_facility.claimed && <p className="mt-4 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">This receiving facility is already registered with Handrail.</p>}
          <div className="mt-6 border-t border-slate-100 pt-4">
            <h2 className="font-extrabold">Supporting documents</h2>
            {packet.documents.length ? <div className="mt-3 space-y-2">{packet.documents.map((doc,index) => <a key={doc.id} href={doc.signed_url || undefined} target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-xl border border-slate-100 p-3 text-sm font-semibold text-brand-700">
              <FileText size={17}/><span className="min-w-0 flex-1 truncate">{documentDisplayName(doc.file_name,index)}</span><span className="text-[10px] text-slate-400">{(doc.file_size / 1024 / 1024).toFixed(2)} MB</span>
            </a>)}</div> : <p className="mt-3 text-sm text-slate-400">No supporting documents attached.</p>}
            <p className="mt-3 text-[10px] leading-4 text-slate-400">Document links are short-lived. If one expires, ask the sender to create a new transfer. Receipt acknowledgement is a separate workflow.</p>
          </div>
        </section>
      </div>
    </div>;
  }

  return <div className="min-h-screen bg-[#f4f6fa] px-4 py-6 sm:px-6">
    <div className="mx-auto max-w-xl">
      <a href="/" className="inline-flex items-center gap-2 text-sm font-semibold text-brand-600"><ArrowLeft size={16}/>Handrail</a>
      <section className="panel mt-6 p-5 sm:p-7">
        <div className="flex items-center gap-2"><ShieldCheck className="text-brand-600"/><span className="text-xs font-bold uppercase tracking-widest text-brand-600">Online secure receiving</span></div>
        <h1 className="mt-2 text-2xl font-extrabold">Review incoming handoff</h1>
        <p className="mt-2 text-sm leading-6 text-slate-500">The QR identifies the transfer but does not unlock patient records. Enter the separate one-time PIN supplied by the sender to open the full handoff. No Handrail account, email verification or facility setup is required.</p>
        {error && <div className="mt-4 flex items-start gap-2 rounded-xl bg-red-50 p-3 text-xs leading-5 text-red-700"><AlertCircle size={15} className="mt-0.5 shrink-0"/>{error}</div>}
        {preview ? <>
          <div className="mt-5 rounded-xl border border-slate-200 p-4">
            <div className="flex items-center justify-between gap-3"><p className="text-xs font-bold uppercase tracking-wider text-slate-400">Limited preview · Tier 1</p><span className="status status-dispatched">{preview.urgency}</span></div>
            <h2 className="mt-3 text-lg font-extrabold">{preview.referral_type}</h2>
            <div className="mt-4 space-y-3 text-sm">
              <div><p className="label">Sending facility</p><p className="font-semibold">{preview.sender_facility}</p></div>
              <div><p className="label">Intended receiving facility</p><p className="font-semibold">{preview.recipient_facility}</p></div>
              <div className="flex justify-between gap-3"><span className="text-slate-500">Supporting documents</span><span className="font-semibold">{preview.supporting_documents}</span></div>
              <div className="flex items-center gap-2 text-xs text-slate-500"><Clock3 size={14}/>Expires {new Date(preview.expires_at).toLocaleString()}</div>
            </div>
            <p className="mt-4 rounded-lg bg-slate-50 p-3 text-[11px] leading-5 text-slate-600">Patient identity and source documents are hidden at this stage. The full packet is unlocked only after the separate one-time PIN is accepted.</p>
          </div>
          <div className="mt-5 rounded-xl border border-blue-100 bg-blue-50 p-4">
            <div className="flex items-center gap-2 text-sm font-bold text-blue-900"><KeyRound size={16}/>Enter transfer PIN</div>
            <p className="mt-1 text-xs leading-5 text-blue-800">Enter the 12-character PIN supplied separately by the sender. Do not share the PIN in the same channel as the QR code.</p>
            <label className="label mt-3">One-time transfer PIN</label>
            <input className="field text-center font-mono text-lg tracking-[.15em]" autoComplete="one-time-code" value={passcode} onChange={e => setPasscode(e.target.value.toUpperCase())} placeholder="Enter 12-character PIN" maxLength={12}/>
            <button className="btn-primary mt-3 w-full inline-flex items-center justify-center gap-2" disabled={busy || passcode.trim().length < 12} onClick={unlock}>
              {busy ? <Loader2 size={15} className="animate-spin"/> : <KeyRound size={15}/>}
              {busy ? "Verifying and opening…" : "Verify PIN and open handoff"}
            </button>
          </div>
        </> : !error ? <div className="mt-6 flex items-center gap-2 text-sm text-slate-500"><Loader2 size={16} className="animate-spin"/>Loading limited preview…</div> : null}
      </section>
    </div>
  </div>;
}
