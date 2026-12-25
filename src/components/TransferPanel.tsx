import { useMemo, useState } from "react";
import QRCode from "qrcode";
import { KeyRound, QrCode, Copy, ShieldCheck, Clock3 } from "lucide-react";
import { createRecoveryPassphrase, encryptHandoff } from "../lib/secure-transfer";
import type { Handoff, HandoffVersion, Patient } from "../types";

export default function TransferPanel({ handoff, version, patient, senderName, recipientName, canCreate }:{
 handoff:Handoff; version:HandoffVersion; patient?:Patient; senderName:string; recipientName:string; canCreate:boolean;
}) {
 const [busy,setBusy]=useState(false); const [qr,setQr]=useState(""); const [phrase,setPhrase]=useState(""); const [expires,setExpires]=useState("24"); const [error,setError]=useState("");
 const canGenerate=handoff.status!=="draft" && handoff.status!=="cancelled";
 async function generate(){
  setBusy(true);setError("");setQr("");setPhrase("");
  try{
   const recovery=createRecoveryPassphrase();
   const envelope=await encryptHandoff({
    handoffId:handoff.id,version:version.version_number,senderFacility:senderName,recipientFacility:recipientName,
    expiresInHours:Number(expires),
    clinicalRecord:{
     patient:patient?{givenName:patient.given_name,familyName:patient.family_name,dateOfBirth:patient.date_of_birth,sex:patient.sex,localReference:patient.local_reference}:null,
     referralReason:version.referral_reason,clinicalSummary:version.clinical_summary,
     historyOfPresentingIllness:version.history_of_presenting_illness,relevantHistory:version.relevant_history,
     medications:version.medications,allergies:version.allergies,observations:version.observations,
     requestedAction:version.requested_action,urgency:version.urgency,
    }
   },recovery);
   const data=JSON.stringify(envelope);
   if(data.length>2800) throw new Error("This clinical package is too large for a practical QR code. Reduce the payload or use the online document transfer route.");
   const image=await QRCode.toDataURL(data,{errorCorrectionLevel:"M",margin:2,width:360});
   setPhrase(recovery);setQr(image);
  }catch(e){setError(e instanceof Error?e.message:"Could not create transfer package.");}
  finally{setBusy(false)}
 }
 async function copy(){await navigator.clipboard.writeText(phrase)}
 return <section className="panel p-5">
  <div className="flex items-center gap-2"><QrCode size={18} className="text-brand-600"/><h2 className="font-extrabold">Secure QR handoff</h2></div>
  <p className="mt-2 text-xs leading-5 text-slate-500">Create an encrypted, offline-readable package for this approved handoff version. The QR alone does not reveal clinical information.</p>
  {!canGenerate?<div className="mt-3 rounded-lg bg-amber-50 p-3 text-xs text-amber-800">Dispatch this handoff after clinician review before creating a transfer package.</div>:null}
  <label className="label mt-4">Package expiry</label>
  <select className="field" value={expires} onChange={e=>setExpires(e.target.value)}><option value="6">6 hours</option><option value="24">24 hours</option><option value="48">48 hours</option></select>
  <button className="btn-primary mt-3 w-full" disabled={!canGenerate||!canCreate||busy} onClick={generate}>{busy?"Encrypting clinical package…":!canCreate?"Only the sending facility can create this package":"Generate encrypted QR"}</button>
  {error&&<p className="mt-3 text-xs text-red-700">{error}</p>}
  {qr&&<div className="mt-4 space-y-3">
   <div className="rounded-xl border border-slate-200 bg-white p-3 text-center"><img src={qr} alt="Encrypted Handrail transfer QR" className="mx-auto w-full max-w-[260px]"/><p className="mt-2 text-[11px] text-slate-500">Package {handoff.id.slice(0,8)} · v{version.version_number}</p></div>
   <div className="rounded-xl border border-amber-200 bg-amber-50 p-3"><div className="flex items-center gap-2 text-xs font-bold text-amber-900"><KeyRound size={15}/>Separate recovery phrase</div><p className="mt-2 break-words font-mono text-sm leading-6 text-amber-950">{phrase}</p><button onClick={copy} className="btn-secondary mt-2 inline-flex items-center gap-2"><Copy size={14}/>Copy phrase</button><p className="mt-2 text-[11px] leading-5 text-amber-800">Give this phrase separately to the patient or escort. Do not print it on the QR slip or send it in the same message as the QR.</p></div>
   <div className="flex items-start gap-2 text-[11px] leading-5 text-slate-500"><ShieldCheck size={15} className="mt-0.5 shrink-0"/>AES-256-GCM · PBKDF2-SHA-256 · 128-bit random recovery phrase. This unregistered-facility mode does not independently verify sender identity or facility employment.</div>
   <div className="flex items-start gap-2 text-[11px] leading-5 text-slate-500"><Clock3 size={15} className="mt-0.5 shrink-0"/>Expires {new Date(Date.now()+Number(expires)*3600_000).toLocaleString()}. Offline copies cannot be remotely revoked after decryption.</div>
  </div>}
 </section>
}
