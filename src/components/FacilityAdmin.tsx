import { useEffect, useState, type FormEvent } from "react";
import { Building2, Copy, KeyRound, MailPlus, ShieldCheck, UserMinus } from "lucide-react";
import { supabase } from "../lib/supabase";
import type { Facility } from "../types";
import FacilityDeviceKeys from "./FacilityDeviceKeys";

type Member = { user_id:string; role:string; profiles?:{display_name:string|null;email:string|null}|{display_name:string|null;email:string|null}[]|null };
type Props = { facility:Facility; userId:string; onNotice:(n:{kind:"error"|"success";text:string}|null)=>void };

export default function FacilityAdmin({facility,userId,onNotice}:Props){
 const [members,setMembers]=useState<Member[]>([]);
 const [myRole,setMyRole]=useState("viewer");
 const [email,setEmail]=useState("");
 const [role,setRole]=useState("clinician");
 const [busy,setBusy]=useState(false);
 const [inviteLink,setInviteLink]=useState("");
 const [verification,setVerification]=useState(facility.verification_status??"unverified");
 const [acceptToken,setAcceptToken]=useState("");
 const [loading,setLoading]=useState(true);
 const isAdmin=myRole==="owner"||myRole==="admin";
 const isOwner=myRole==="owner";

 async function load(){
  if(!supabase)return;
  setLoading(true);
  const {data,error}=await supabase.from("facility_memberships").select("user_id,role,active").eq("facility_id",facility.id).eq("active",true).order("created_at");
  if(error){onNotice({kind:"error",text:error.message});setLoading(false);return}
  const base=(data??[]) as Member[];
  const ids=base.map(x=>x.user_id);
  const {data:profiles}=ids.length?await supabase.from("profiles").select("id,display_name,email").in("id",ids):{data:[] as any[]};
  const profileMap=new Map<string,{display_name:string|null;email:string|null}>((profiles??[]).map((p:any)=>[p.id,{display_name:p.display_name,email:p.email}] as [string,{display_name:string|null;email:string|null}]));
  const rows=base.map(x=>({...x,profiles:profileMap.get(x.user_id)??null}));
  setMembers(rows);
  setMyRole(rows.find(x=>x.user_id===userId)?.role??"viewer");
  const {data:facilityRow}=await supabase.from("facilities").select("verification_status").eq("id",facility.id).single();
  if(facilityRow)setVerification(facilityRow.verification_status);
  setLoading(false);
 }
 useEffect(()=>{load()},[facility.id,userId]);

 async function createInvite(e:FormEvent){
  e.preventDefault();if(!supabase)return;setBusy(true);
  const {data,error}=await supabase.rpc("create_facility_invite",{target_facility:facility.id,invite_email:email.trim(),invite_role:role});
  setBusy(false);
  if(error){onNotice({kind:"error",text:error.message});return}
  const link=`${window.location.origin}/#invite=${encodeURIComponent(data)}`;
  setInviteLink(link);setEmail("");onNotice({kind:"success",text:"Invitation created. Share the link only with the invited email address; it expires in 7 days."});
 }
 async function updateRole(member:Member,newRole:string){
  if(!supabase)return;setBusy(true);
  const {error}=await supabase.rpc("set_facility_member_role",{target_facility:facility.id,target_user:member.user_id,new_role:newRole});
  setBusy(false);if(error){onNotice({kind:"error",text:error.message});return}
  onNotice({kind:"success",text:"Member role updated."});load();
 }
 async function removeMember(member:Member){
  if(!supabase||!window.confirm("Remove this person's access to the facility workspace?"))return;
  setBusy(true);const {error}=await supabase.rpc("remove_facility_member",{target_facility:facility.id,target_user:member.user_id});setBusy(false);
  if(error){onNotice({kind:"error",text:error.message});return}
  onNotice({kind:"success",text:"Facility access removed."});load();
 }
 async function requestVerification(){
  if(!supabase)return;setBusy(true);const {error}=await supabase.rpc("request_facility_verification",{target_facility:facility.id});setBusy(false);
  if(error){onNotice({kind:"error",text:error.message});return}
  setVerification("pending_review");onNotice({kind:"success",text:"Verification request submitted. The facility remains unverified until independently reviewed."});
 }
 async function submitAcceptToken(e:FormEvent){
  e.preventDefault();if(!supabase)return;setBusy(true);
  const {error}=await supabase.rpc("accept_facility_invite",{invite_token:acceptToken.trim()});setBusy(false);
  if(error){onNotice({kind:"error",text:error.message});return}
  setAcceptToken("");onNotice({kind:"success",text:"Invitation accepted. Refreshing your workspace…"});load();
 }
 const profile=(m:Member)=>Array.isArray(m.profiles)?m.profiles[0]:m.profiles;
 return <div className="mx-auto max-w-2xl space-y-3">
  <div><p className="text-[11px] font-bold uppercase tracking-[.16em] text-brand-600">Facility administration</p><h1 className="mt-1 text-3xl font-extrabold text-ink">Facility & Settings</h1><p className="mt-2 text-sm text-slate-500">Manage who can work in this facility and its identity-verification status.</p></div>
  <section className="panel p-5 sm:p-6">
   <div className="flex items-start gap-3"><div className="rounded-xl bg-brand-50 p-3 text-brand-700"><Building2 size={20}/></div><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h2 className="font-extrabold">{facility.name}</h2><span className={`status ${verification==="verified"?"status-acknowledged":verification==="pending_review"?"status-received":"status-draft"}`}>{verification.replace("_"," ")}</span></div><p className="mt-1 text-xs text-slate-500">{[facility.city,facility.state].filter(Boolean).join(", ")||"Location not added"} · {facility.facility_type}</p><p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600">Creating a Handrail workspace does not prove that it represents a real healthcare facility. Verified status requires an independent review; only then can registered-facility cryptographic trust be enabled.</p>{isOwner&&verification!=="verified"&&verification!=="pending_review"&&<button className="btn-secondary mt-4" onClick={requestVerification} disabled={busy}><ShieldCheck size={15} className="mr-2 inline"/>Request facility verification</button>}</div></div>
  </section>
  <section className="panel p-5 sm:p-6">
   <div className="flex items-center justify-between gap-3"><div><h2 className="font-extrabold">Staff Members</h2><p className="mt-1 text-xs text-slate-500">Membership grants workspace access, not independent proof of clinical licensure.</p></div><span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold">{members.length} active</span></div>
   {loading?<p className="py-6 text-sm text-slate-400">Loading team…</p>:<div className="mt-4 divide-y divide-slate-100">{members.map(m=>{const p=profile(m);return <div key={m.user_id} className="flex flex-wrap items-center gap-3 py-3"><div className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-50 text-xs font-bold text-brand-700">{(p?.display_name||p?.email||"U").slice(0,1).toUpperCase()}</div><div className="min-w-0 flex-1"><p className="truncate text-sm font-bold">{p?.display_name||"Handrail member"}</p><p className="truncate text-xs text-slate-500">{p?.email||m.user_id}</p></div><span className="text-xs font-semibold capitalize text-slate-500">{m.role}</span>{isAdmin&&m.role!=="owner"&&(isOwner||m.role!=="admin")&&<div className="flex items-center gap-2"><select className="field !w-auto !py-2 text-xs" value={m.role} disabled={busy} onChange={e=>updateRole(m,e.target.value)}><option value="clinician">Clinician</option><option value="coordinator">Coordinator</option><option value="viewer">Viewer</option>{isOwner&&<option value="admin">Admin</option>}</select><button title="Remove member" className="rounded-lg p-2 text-red-500 hover:bg-red-50" disabled={busy} onClick={()=>removeMember(m)}><UserMinus size={16}/></button></div>}</div>})}</div>}
  </section>
  {isAdmin&&<section className="panel p-5 sm:p-6"><div className="flex items-center gap-2"><MailPlus size={18} className="text-brand-600"/><h2 className="font-extrabold">Invite & Join Requests</h2></div><p className="mt-1 text-xs leading-5 text-slate-500">Create a single-use invitation tied to an email address. The recipient must sign in with that same email. Invitations expire after 7 days.</p><form onSubmit={createInvite} className="mt-4 grid gap-3 sm:grid-cols-[1fr_170px_auto]"><input className="field" type="email" required placeholder="staff@facility.org" value={email} onChange={e=>setEmail(e.target.value)}/><select className="field" value={role} onChange={e=>setRole(e.target.value)}><option value="clinician">Clinician</option><option value="coordinator">Coordinator</option><option value="viewer">Viewer</option>{isOwner&&<option value="admin">Administrator</option>}</select><button className="btn-primary" disabled={busy}>{busy?"Creating…":"Create invite"}</button></form>{inviteLink&&<div className="mt-4 rounded-xl border border-brand-100 bg-brand-50 p-3"><p className="text-xs font-bold text-brand-800">Share this invitation link</p><p className="mt-1 break-all text-xs text-brand-700">{inviteLink}</p><button className="btn-secondary mt-2" onClick={()=>navigator.clipboard.writeText(inviteLink)}><Copy size={14} className="mr-2 inline"/>Copy invite link</button></div>}</section>}
  <section className="panel p-5 sm:p-6"><div className="flex items-center gap-2"><KeyRound size={18} className="text-brand-600"/><h2 className="font-extrabold">Registered-facility security</h2></div><p className="mt-2 text-sm leading-6 text-slate-600">Facility public-key enrollment is deliberately locked until facility identity has been independently verified. A workspace owner or staff login alone is not enough to establish institutional authority.</p><div className="mt-3 rounded-xl bg-amber-50 p-3 text-xs leading-5 text-amber-800">Current state: {verification==="verified"?"Facility identity verified. Device-key provisioning is a separate upcoming step.":"Unverified facility workspaces can use the separate recovery-phrase transfer prototype only. Do not treat it as registered-facility authentication."}</div></section>
  <FacilityDeviceKeys facility={facility} userId={userId} isAdmin={isAdmin} isOwner={isOwner}/>
  <section className="panel p-5 sm:p-6"><h2 className="font-extrabold">Accept an invitation</h2><p className="mt-1 text-xs text-slate-500">If someone sent you a Handrail invite token, enter it here while signed in with the invited email address.</p><form onSubmit={submitAcceptToken} className="mt-3 flex flex-col gap-2 sm:flex-row"><input className="field flex-1" value={acceptToken} onChange={e=>setAcceptToken(e.target.value)} placeholder="Paste invitation token" required/><button className="btn-secondary" disabled={busy}>Accept invitation</button></form></section>
 </div>
}
