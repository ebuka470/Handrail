import { useEffect,useState } from "react";
import { KeyRound, ShieldCheck, Smartphone, RefreshCw, Ban } from "lucide-react";
import { supabase } from "../lib/supabase";
import { createAndStoreDeviceKey,deleteStoredDeviceKey } from "../lib/device-keys";
import type { Facility } from "../types";

type Device={id:string;user_id:string;device_label:string;fingerprint:string;status:"pending"|"active"|"revoked";created_at:string;approved_at:string|null};
export default function FacilityDeviceKeys({facility,userId,isAdmin,isOwner}:{facility:Facility;userId:string;isAdmin:boolean;isOwner:boolean}){
 const [rows,setRows]=useState<Device[]>([]);const [busy,setBusy]=useState(false);const [error,setError]=useState("");const [message,setMessage]=useState("");
 const verified=facility.verification_status==="verified";
 async function load(){
  if(!supabase)return;
  const {data,error}=await supabase.from("facility_device_keys").select("id,user_id,device_label,fingerprint,status,created_at,approved_at").eq("facility_id",facility.id).order("created_at",{ascending:false});
  if(error){setError(error.message);return}setRows((data??[]) as Device[]);
 }
 useEffect(()=>{load()},[facility.id]);
 async function enroll(){
  if(!supabase)return;setBusy(true);setError("");setMessage("");
  let created:{publicKey:JsonWebKey;fingerprint:string}|null=null;
  try{
   created=await createAndStoreDeviceKey(facility.id);
   const label=(navigator.userAgent.includes("Android")?"Android device":navigator.userAgent.includes("iPhone")?"iPhone or iPad":"Browser device").slice(0,80);
   const {error}=await supabase.rpc("register_facility_device",{target_facility:facility.id,device_name:label,device_public_key:created.publicKey,device_fingerprint:created.fingerprint});
   if(error){await deleteStoredDeviceKey(facility.id,created.fingerprint);throw error}
   setMessage("Device key created. It is pending approval by a different facility administrator.");await load();
  }catch(e){setError(e instanceof Error?e.message:"Could not enroll this device.")}
  finally{setBusy(false)}
 }
 async function approve(id:string){
  if(!supabase)return;setBusy(true);setError("");const {error}=await supabase.rpc("approve_facility_device",{target_facility:facility.id,target_device:id});setBusy(false);
  if(error)setError(error.message);else{setMessage("Device approved.");load()}
 }
 async function revoke(row:Device){
  if(!supabase||!window.confirm("Revoke this device key? It will no longer be eligible for new facility transfers."))return;
  setBusy(true);setError("");const {error}=await supabase.rpc("revoke_facility_device",{target_facility:facility.id,target_device:row.id});setBusy(false);
  if(error)setError(error.message);else{setMessage("Device key revoked.");load()}
 }
 return <section className="panel p-5 sm:p-6">
  <div className="flex items-center gap-2"><KeyRound size={18} className="text-brand-600"/><h2 className="font-extrabold">Trusted receiving devices</h2></div>
  <p className="mt-2 text-sm leading-6 text-slate-600">This enrolls this browser for the upcoming registered-facility encrypted-transfer flow. Its non-exportable private key is stored locally and is never uploaded to Handrail; public-key approval is required before the device can be trusted.</p>
  {!verified?<div className="mt-3 rounded-xl bg-amber-50 p-3 text-xs leading-5 text-amber-800">Device enrollment is disabled until Handrail independently verifies this facility. A workspace alone is not sufficient proof.</div>:<button className="btn-primary mt-4" disabled={busy} onClick={enroll}><Smartphone size={15} className="mr-2 inline"/>{busy?"Creating device key…":"Enroll this device"}</button>}
  {error&&<p className="mt-3 rounded-lg bg-red-50 p-3 text-xs text-red-700">{error}</p>}
  {message&&<p className="mt-3 rounded-lg bg-emerald-50 p-3 text-xs text-emerald-800">{message}</p>}
  <div className="mt-4 flex items-center justify-between"><p className="text-xs font-bold uppercase tracking-wider text-slate-400">Enrolled keys</p><button className="text-xs font-semibold text-brand-700" onClick={load}><RefreshCw size={13} className="mr-1 inline"/>Refresh</button></div>
  {rows.length===0?<p className="py-4 text-sm text-slate-400">No device keys enrolled.</p>:<div className="mt-2 divide-y divide-slate-100">{rows.map(row=><div key={row.id} className="flex flex-wrap items-center gap-3 py-3"><div className="rounded-xl bg-slate-100 p-2 text-slate-600"><Smartphone size={17}/></div><div className="min-w-0 flex-1"><p className="text-sm font-bold">{row.device_label}</p><p className="text-[11px] text-slate-400">Key {row.fingerprint.slice(0,12)}… · {new Date(row.created_at).toLocaleDateString()}</p></div><span className={`rounded-full px-2.5 py-1 text-[11px] font-bold capitalize ${row.status==="active"?"bg-emerald-50 text-emerald-700":row.status==="pending"?"bg-amber-50 text-amber-700":"bg-slate-100 text-slate-500"}`}>{row.status}</span>{isAdmin&&row.status==="pending"&&row.user_id!==userId&&<button className="btn-secondary !px-3 !py-2 text-xs" disabled={busy||!verified} onClick={()=>approve(row.id)}><ShieldCheck size={13} className="mr-1 inline"/>Approve</button>}{(isAdmin||row.user_id===userId)&&row.status!=="revoked"&&<button title="Revoke device" className="rounded-lg p-2 text-red-600 hover:bg-red-50" disabled={busy} onClick={()=>revoke(row)}><Ban size={15}/></button>}</div>)}</div>}
  <p className="mt-3 text-[11px] leading-5 text-slate-400">Approval requires a different facility administrator. Revocation prevents future key discovery and new transfers; it cannot erase a clinical package already decrypted or copied to another device.</p>
 </section>
}
