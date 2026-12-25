import { useEffect, useState } from "react";
import { ArrowLeft, Camera, FileDown, FileKey, ShieldAlert } from "lucide-react";
import { decryptHandoff, decryptHandoffBundle, parseEnvelope, type HandoffBundleDocument } from "./lib/secure-transfer";
import OnlineReceivePage from "./OnlineReceivePage";

function openBundleDocument(doc: HandoffBundleDocument) {
 const binary=atob(doc.dataBase64);const bytes=new Uint8Array(binary.length);
 for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
 const blob=new Blob([bytes],{type:doc.mimeType});const url=URL.createObjectURL(blob);
 const anchor=document.createElement("a");anchor.href=url;anchor.download=doc.fileName;anchor.target="_blank";
 document.body.appendChild(anchor);anchor.click();anchor.remove();
 window.setTimeout(()=>URL.revokeObjectURL(url),60_000);
}

export default function ReceivePage(){
 const [onlineLocator,setOnlineLocator]=useState(()=>new URLSearchParams(window.location.search).get("locator")??"");
 const [raw,setRaw]=useState("");const [phrase,setPhrase]=useState("");const [bundleFile,setBundleFile]=useState<File|null>(null);
 const [record,setRecord]=useState<Record<string,unknown>|null>(null);
 const [error,setError]=useState("");const [scanning,setScanning]=useState(false);const [busy,setBusy]=useState(false);
 const bundleMode=(()=>{try{return JSON.parse(raw).protocol==="handrail.bundle.v1"}catch{return false}})();
 useEffect(()=>{
  if(!scanning)return;
  let cancelled=false;
  let stopScanner:(()=>Promise<void>)|null=null;
  (async()=>{
   try{
    const {Html5Qrcode}=await import("html5-qrcode");
    if(cancelled)return;
    const scanner=new Html5Qrcode("handrail-qr-reader");
    stopScanner=()=>scanner.stop();
    await scanner.start({facingMode:"environment"},{fps:10,qrbox:{width:240,height:240}},decoded=>{
     try {
      const scannedUrl = new URL(decoded);
      const scannedLocator = scannedUrl.searchParams.get("locator");
      if (scannedUrl.origin === window.location.origin && scannedUrl.pathname === "/receive" && scannedLocator) {
       setOnlineLocator(scannedLocator);
       window.history.replaceState({}, "", "/receive?locator=" + encodeURIComponent(scannedLocator));
       setScanning(false);stopScanner?.().catch(()=>{});return;
      }
     } catch {}
     setRaw(decoded);setBundleFile(null);setScanning(false);stopScanner?.().catch(()=>{});
    },()=>{});
   }catch(e){if(!cancelled){setError(e instanceof Error?e.message:"Camera access unavailable.");setScanning(false)}}
  })();
  return ()=>{cancelled=true;stopScanner?.().catch(()=>{})};
 },[scanning]);
 async function unlock(){
  setBusy(true);setError("");setRecord(null);
  try{
   const envelope=parseEnvelope(raw);
   let data:Record<string,unknown>;
   if(envelope.protocol==="handrail.bundle.v1"){
    if(!bundleFile)throw new Error("Select the encrypted .hrl bundle file that matches this QR manifest.");
    data=await decryptHandoffBundle(envelope,bundleFile,phrase);
   }else{
    data=await decryptHandoff(envelope,phrase);
   }
   setRecord(data);
   try{
    const key="handrail-local-access-audit";const old=JSON.parse(localStorage.getItem(key)||"[]");
    old.push({packageId:envelope.id,handoffId:envelope.handoffId,version:envelope.version,unlockedAt:new Date().toISOString(),mode:"offline-local",bundle:envelope.protocol==="handrail.bundle.v1"});
    localStorage.setItem(key,JSON.stringify(old.slice(-100)));
   }catch{}
  }catch(e){setError(e instanceof Error?e.message:"Could not unlock this handoff.");}
  finally{setBusy(false)}
 }
 if(onlineLocator) return <OnlineReceivePage locator={onlineLocator}/>;
 const bundleDocuments=(record?.documents as HandoffBundleDocument[]|undefined)??[];
 return <div className="min-h-screen bg-[#f4f6fa] px-4 py-6 sm:px-6">
  <div className="mx-auto max-w-2xl">
   <a href="/" className="inline-flex items-center gap-2 text-sm font-semibold text-brand-600"><ArrowLeft size={16}/>Handrail</a>
   <div className="mt-6 panel p-5 sm:p-7"><div className="flex items-center gap-2"><FileKey className="text-brand-600"/><span className="text-xs font-bold uppercase tracking-widest text-brand-600">Offline secure receiving</span></div>
    <h1 className="mt-2 text-2xl font-extrabold">Receive a patient handoff</h1>
    <p className="mt-2 text-sm leading-6 text-slate-500">Scan the QR manifest, select the matching encrypted bundle file, then enter the separate recovery phrase. Decryption happens on this device.</p>
    <div className="mt-5 rounded-xl border border-blue-100 bg-blue-50 p-3 text-xs leading-5 text-blue-900">The QR contains only package metadata. The encrypted file contains the clinical packet and supporting documents. This offline mode confirms possession of the recovery phrase, not professional identity or hospital affiliation.</div>
    <div className="mt-5"><div className="flex items-center justify-between"><label className="label">Transfer QR manifest</label><button className="btn-secondary inline-flex items-center gap-2" onClick={()=>setScanning(v=>!v)}><Camera size={15}/>{scanning?"Stop camera":"Scan QR"}</button></div>
     <div id="handrail-qr-reader" className={scanning?"mt-2 overflow-hidden rounded-xl border bg-black":"hidden"}/>
     <textarea className="field min-h-[90px] font-mono text-xs" value={raw} onChange={e=>{setRaw(e.target.value);setBundleFile(null)}} placeholder="Scan a QR manifest or paste its contents here…"/>
    </div>
    {bundleMode&&<div className="mt-4"><label className="label">Encrypted .hrl bundle file *</label><input type="file" accept=".hrl,application/octet-stream" className="field" onChange={e=>setBundleFile(e.target.files?.[0]??null)}/><p className="mt-1 text-[10px] text-slate-400">{bundleFile?bundleFile.name+" · "+(bundleFile.size/1024/1024).toFixed(2)+" MB":"Choose the file shared separately from the QR."}</p></div>}
    <div className="mt-4"><label className="label">Separate recovery phrase</label><textarea className="field min-h-[90px]" value={phrase} onChange={e=>setPhrase(e.target.value)} placeholder="Enter the 12-word recovery phrase"/></div>
    {error&&<p className="mt-3 rounded-lg bg-red-50 p-3 text-xs text-red-700">{error}</p>}
    <button className="btn-primary mt-4 w-full" disabled={busy||!raw||!phrase||(bundleMode&&!bundleFile)} onClick={unlock}>{busy?"Decrypting on this device…":"Unlock clinical handoff"}</button>
   </div>
   {record&&<div className="panel mt-5 p-5 sm:p-7"><div className="flex items-center gap-2 text-emerald-700"><ShieldAlert size={17}/><span className="text-xs font-bold uppercase tracking-widest">Decrypted locally</span></div>
    <h2 className="mt-2 text-xl font-extrabold">{String((record.patient as any)?.givenName??"Patient handoff")} {String((record.patient as any)?.familyName??"")}</h2>
    <p className="mt-1 text-xs text-slate-400">Transfer {String(record.handoffId)} · Version {String(record.version)}</p>
    <div className="mt-5 space-y-4">{[["Urgency",record.urgency],["Reason for referral",record.referralReason],["Clinical summary",record.clinicalSummary],["History of presenting illness",record.historyOfPresentingIllness],["Relevant history",record.relevantHistory],["Medications",record.medications],["Allergies",record.allergies],["Observations",JSON.stringify(record.observations??{})],["Requested action",record.requestedAction]].map(([label,value])=><div key={String(label)} className="border-t border-slate-100 pt-3"><p className="label">{String(label)}</p><p className="whitespace-pre-wrap text-sm leading-6 text-slate-700">{value?String(value):"Not provided"}</p></div>)}</div>
    {bundleDocuments.length>0&&<div className="mt-5 border-t border-slate-100 pt-4"><h3 className="font-extrabold">Supporting documents ({bundleDocuments.length})</h3><div className="mt-3 space-y-2">{bundleDocuments.map((doc,i)=><button key={i} onClick={()=>openBundleDocument(doc)} className="flex w-full items-center gap-3 rounded-xl border border-slate-100 p-3 text-left text-sm font-semibold text-brand-700"><FileDown size={16}/><span className="min-w-0 flex-1 truncate">{doc.fileName}</span><span className="text-[10px] text-slate-400">{(doc.fileSize/1024/1024).toFixed(2)} MB</span></button>)}</div></div>}
    <p className="mt-5 rounded-lg bg-amber-50 p-3 text-xs leading-5 text-amber-800">This access event is stored locally on this device. It has not been server-confirmed. Do not treat it as a verified institutional acknowledgement. Offline copies cannot be remotely revoked after decryption.</p>
   </div>}
  </div>
 </div>
}
