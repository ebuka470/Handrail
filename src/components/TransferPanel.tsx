import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { KeyRound, QrCode, Copy, ShieldCheck, Clock3, FileDown } from "lucide-react";
import { createRecoveryPassphrase, encryptHandoffBundle } from "../lib/secure-transfer";
import { supabase } from "../lib/supabase";
import type { Handoff, HandoffVersion, Patient } from "../types";

async function blobToBase64(blob: Blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, Math.min(i + chunkSize, bytes.length)));
  }
  return btoa(binary);
}

export default function TransferPanel({ handoff, version, patient, senderName, recipientName, canCreate }:{
 handoff:Handoff; version:HandoffVersion; patient?:Patient; senderName:string; recipientName:string; canCreate:boolean;
}) {
 const [busy,setBusy]=useState(false); const [qr,setQr]=useState(""); const [phrase,setPhrase]=useState("");
 const [expires,setExpires]=useState("24"); const [error,setError]=useState("");
 const [bundleUrl,setBundleUrl]=useState(""); const [bundleName,setBundleName]=useState("");
 const [bundleSize,setBundleSize]=useState(0); const [documentCount,setDocumentCount]=useState(0);
 const canGenerate=version.version_number===handoff.current_version && handoff.status!=="draft" && handoff.status!=="cancelled";

 useEffect(()=>()=>{if(bundleUrl)URL.revokeObjectURL(bundleUrl)},[bundleUrl]);

 async function generate(){
  if(!supabase){setError("Handrail storage is not configured.");return}
  setBusy(true);setError("");setQr("");setPhrase("");setBundleUrl("");setBundleName("");setBundleSize(0);
  try{
   const {data:rows,error:documentsError}=await supabase.from("documents")
    .select("id,file_name,mime_type,file_size,storage_path,status")
    .eq("handoff_version_id",version.id).eq("status","available");
   if(documentsError)throw new Error("Could not load source documents: "+documentsError.message);
   const sourceDocuments=rows??[];
   const documents=[] as {fileName:string;mimeType:string;fileSize:number;dataBase64:string}[];
   let totalBytes=0;
   for(const doc of sourceDocuments){
    if(!["application/pdf","image/jpeg","image/png","image/webp"].includes(doc.mime_type)){
     throw new Error("Unsupported offline document type: "+doc.file_name);
    }
    const {data:file,error:fileError}=await supabase.storage.from("handoff-documents").download(doc.storage_path);
    if(fileError||!file)throw new Error("Could not download source document "+doc.file_name);
    totalBytes+=file.size;
    if(totalBytes>20*1024*1024)throw new Error("Offline bundles are limited to 20 MB of source documents. Use online transfer for larger files.");
    documents.push({
     fileName:doc.file_name,mimeType:doc.mime_type,fileSize:file.size,dataBase64:await blobToBase64(file)
    });
   }
   const recovery=createRecoveryPassphrase();
   const bundle=await encryptHandoffBundle({
    handoffId:handoff.id,version:version.version_number,senderFacility:senderName,recipientFacility:recipientName,
    expiresInHours:Number(expires),
    clinicalRecord:{
     patient:patient?{givenName:patient.given_name,familyName:patient.family_name,dateOfBirth:patient.date_of_birth,sex:patient.sex,localReference:patient.local_reference}:null,
     referralReason:version.referral_reason,clinicalSummary:version.clinical_summary,
     historyOfPresentingIllness:version.history_of_presenting_illness,relevantHistory:version.relevant_history,
     medications:version.medications,allergies:version.allergies,observations:version.observations,
     requestedAction:version.requested_action,urgency:version.urgency,
    },
    documents,
   },recovery);
   const manifestText=JSON.stringify(bundle.manifest);
   if(manifestText.length>2800)throw new Error("The QR manifest is too large to scan reliably.");
   const image=await QRCode.toDataURL(manifestText,{errorCorrectionLevel:"M",margin:2,width:360});
   const url=URL.createObjectURL(bundle.blob);
   setPhrase(recovery);setQr(image);setBundleUrl(url);setBundleName(bundle.fileName);
   setBundleSize(bundle.blob.size);setDocumentCount(documents.length);
  }catch(e){setError(e instanceof Error?e.message:"Could not create encrypted offline bundle.");}
  finally{setBusy(false)}
 }
 async function copy(){await navigator.clipboard.writeText(phrase)}
 return <section className="panel p-5">
  <div className="flex items-center gap-2"><QrCode size={18} className="text-brand-600"/><h2 className="flex-1 font-extrabold">Protected QR package</h2><span className="rounded bg-slate-100 px-2 py-1 text-[10px] font-bold text-slate-600">{qr?"ENCRYPTED":"NOT CREATED"}</span></div>{qr&&<p className="mt-3 text-2xl font-extrabold">Ready for transfer</p>}
  <p className="mt-2 text-xs leading-5 text-slate-500">Create an encrypted file containing the approved clinical packet and its supporting documents. The QR carries only a small manifest; the encrypted file and recovery phrase travel separately.</p>
  {!canGenerate?<div className="mt-3 rounded-lg bg-amber-50 p-3 text-xs text-amber-800">{version.version_number!==handoff.current_version?"Only the current handoff version can be exported for transfer.": "Dispatch this handoff after clinician review before creating an offline package."}</div>:null}
  <label className="label mt-4">Package expiry</label>
  <select className="field" value={expires} onChange={e=>setExpires(e.target.value)}><option value="6">6 hours</option><option value="24">24 hours</option><option value="48">48 hours</option></select>
  <button className="btn-primary mt-3 w-full" disabled={!canGenerate||!canCreate||busy} onClick={generate}>{busy?"Encrypting packet and documents…":!canCreate?"Only the sending facility can create this package":"Generate encrypted offline bundle"}</button>
  {error&&<p className="mt-3 text-xs text-red-700">{error}</p>}
  {qr&&bundleUrl&&<div className="mt-4 space-y-3">
   <div className="rounded-xl border border-slate-200 bg-white p-3 text-center"><img src={qr} alt="Offline encrypted bundle QR manifest" className="mx-auto w-full max-w-[260px]"/><p className="mt-2 text-[11px] text-slate-500">QR manifest · no patient details or clinical data</p></div>
   <a href={bundleUrl} download={bundleName} className="btn-secondary flex w-full items-center justify-center gap-2"><FileDown size={15}/>Download encrypted bundle ({(bundleSize/1024/1024).toFixed(2)} MB)</a>
   <p className="text-[11px] text-slate-500">{documentCount} supporting document(s) included. Maximum 20 MB of source documents.</p>
   <div className="rounded-xl border border-amber-200 bg-amber-50 p-3"><div className="flex items-center gap-2 text-xs font-bold text-amber-900"><KeyRound size={15}/>Separate recovery phrase · never print with QR</div><p className="mt-2 break-words font-mono text-sm leading-6 text-amber-950">{phrase}</p><button onClick={copy} className="btn-secondary mt-2 inline-flex items-center gap-2"><Copy size={14}/>Copy phrase</button><p className="mt-2 text-[11px] leading-5 text-amber-800">Give this phrase separately from both the QR and encrypted bundle. Anyone with the bundle and phrase can decrypt it.</p></div>
   <div className="flex items-start gap-2 text-[11px] leading-5 text-slate-500"><ShieldCheck size={15} className="mt-0.5 shrink-0"/>AES-256-GCM · PBKDF2-SHA-256 · 128-bit random recovery phrase · SHA-256 bundle integrity check. This offline mode does not independently verify sender or receiver identity.</div>
   <div className="flex items-start gap-2 text-[11px] leading-5 text-slate-500"><Clock3 size={15} className="mt-0.5 shrink-0"/>Expires {new Date(Date.now()+Number(expires)*3600_000).toLocaleString()}. Offline copies cannot be remotely revoked after decryption.</div>
  </div>}
 </section>
}
