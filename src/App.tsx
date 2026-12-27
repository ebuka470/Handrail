import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowLeftRight, QrCode, Mail, Lock, ArrowDownLeft, ArrowRight, ArrowUpRight, Building2, Check, ChevronDown, ClipboardList, FileText, HeartPulse, LayoutDashboard, LogOut, Plus, Search, Settings, ShieldCheck, Users, X, Upload, Camera, Copy } from "lucide-react";
import { isSupabaseConfigured, supabase } from "./lib/supabase";
import type { Facility, Patient, Handoff, HandoffVersion, DocumentRow } from "./types";
import FacilityAdmin from "./components/FacilityAdmin";
import ExtractionReview from "./components/ExtractionReview";
import OnlineTransferPanel from "./components/OnlineTransferPanel";
import HandoffReceiptPanel from "./components/HandoffReceiptPanel";
import HandoffIntelligence from "./components/HandoffIntelligence";
import NotificationBell from "./components/NotificationBell";
import ReceivePage from "./ReceivePage";

type User = { id:string; email?:string };
const fmtDate=(value?:string|null)=>value?new Date(value).toLocaleDateString("en-NG",{day:"numeric",month:"short",year:"numeric"}):"—";
const initials=(s:string)=>s.split(" ").filter(Boolean).slice(0,2).map(x=>x[0]).join("").toUpperCase();
const statusLabel=(s:string)=>s.replaceAll("_"," ");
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

function App(){
  const [user,setUser]=useState<User|null>(null);
  const [loading,setLoading]=useState(true);
  const [facility,setFacility]=useState<Facility|null>(null);
  const [facilities,setFacilities]=useState<Facility[]>([]);
  const [section,setSection]=useState("overview");
  const [handoffs,setHandoffs]=useState<Handoff[]>([]);
  const [patients,setPatients]=useState<Patient[]>([]);
  const [search,setSearch]=useState("");
  const [notice,setNotice]=useState<{kind:"error"|"success";text:string}|null>(null);
  const [busy,setBusy]=useState(false);
  const [reloadKey,setReloadKey]=useState(0);
  const [showFacilityMenu,setShowFacilityMenu]=useState(false);
  const [loadedFor,setLoadedFor]=useState("");
  const [recovery,setRecovery]=useState(false);
  const location=useLocation();
  const navigate=useNavigate();

  useEffect(()=>{
    const path=location.pathname;
    if(path==="/") setSection("overview");
    else if(path==="/received") setSection("received");
    else if(path==="/sent") setSection("sent");
    else if(path==="/handoffs"||path.startsWith("/handoffs/")) setSection("handoffs");
        else if(path==="/patients") setSection("patients");
    else if(path==="/facility") setSection("facility");
    else if(path==="/new-handoff") setSection("new-handoff");
  },[location.pathname]);

  useEffect(()=>{
    if(!supabase){setLoading(false);return}
    supabase.auth.getSession().then(({data})=>{setUser(data.session?.user?{id:data.session.user.id,email:data.session.user.email}:null);setLoading(false)});
    const {data:{subscription}}=supabase.auth.onAuthStateChange((event,session)=>{if(event==="PASSWORD_RECOVERY")setRecovery(true);setUser(session?.user?{id:session.user.id,email:session.user.email}:null);});
    return ()=>subscription.unsubscribe();
  },[]);

  useEffect(()=>{
    if(!user||!supabase)return;
    let alive=true;
    (async()=>{
      const {data:members,error}=await supabase.from("facility_memberships").select("facility_id,role,facilities(id,name,facility_type,city,state)").eq("user_id",user.id).eq("active",true);
      if(!alive)return;
      setLoadedFor(user.id);
      if(error){setNotice({kind:"error",text:error.message});return}
      const list=(members??[]).map((m:any)=>Array.isArray(m.facilities)?m.facilities[0]:m.facilities).filter(Boolean) as Facility[];
      setFacilities(list);
      setFacility(list[0]??null);
      setLoading(false);
    })();
    return ()=>{alive=false};
  },[user]);

  useEffect(()=>{
    if(!facility||!supabase)return;
    let alive=true;
    (async()=>{
      const [h,p]=await Promise.all([
        supabase.from("handoffs").select("id,status,current_version,created_at,updated_at,dispatched_at,sender_facility_id,recipient_facility_id,patient_id").or(`sender_facility_id.eq.${facility.id},recipient_facility_id.eq.${facility.id}`).order("updated_at",{ascending:false}).limit(100),
        supabase.from("patients").select("id,given_name,family_name,date_of_birth,sex,local_reference,facility_id").eq("facility_id",facility.id).is("archived_at",null).order("created_at",{ascending:false}).limit(100)
      ]);
      if(!alive)return;
      if(h.error)setNotice({kind:"error",text:h.error.message});
      const rows=(h.data??[]) as Handoff[];
      const patientIds=[...new Set(rows.map(x=>x.patient_id))];
      const facilityIds=[...new Set(rows.flatMap(x=>[x.sender_facility_id,x.recipient_facility_id]))];
      const [patientRows,facilityRows]=await Promise.all([
        patientIds.length?supabase.from("patients").select("id,given_name,family_name,date_of_birth,sex,local_reference,facility_id").in("id",patientIds):Promise.resolve({data:[] as Patient[]}),
        facilityIds.length?supabase.from("facilities").select("id,name,facility_type,city,state").in("id",facilityIds):Promise.resolve({data:[] as Facility[]})
      ]);
      const pmap=new Map((patientRows.data??[]).map((x:any)=>[x.id,x]));
      const fmap=new Map((facilityRows.data??[]).map((x:any)=>[x.id,x]));
      setHandoffs(rows.map(x=>({...x,patient:pmap.get(x.patient_id) as Patient|undefined,sender:fmap.get(x.sender_facility_id) as Facility|undefined,recipient:fmap.get(x.recipient_facility_id) as Facility|undefined})));
      setPatients((p.data??[]) as Patient[]);
    })();
    return ()=>{alive=false};
  },[facility,section,reloadKey]);

  const refresh=()=>setReloadKey(v=>v+1);
  const filtered=useMemo(()=>handoffs.filter(h=>{
    const text=[h.patient?.given_name,h.patient?.family_name,h.sender?.name,h.recipient?.name,h.id].join(" ").toLowerCase();
    return text.includes(search.toLowerCase());
  }),[handoffs,search]);
  const counts={pending:handoffs.filter(h=>["dispatched","in_transit","received"].includes(h.status)&&h.recipient_facility_id===facility?.id).length, sent:handoffs.filter(h=>h.sender_facility_id===facility?.id).length, acknowledged:handoffs.filter(h=>h.status==="acknowledged").length, drafts:handoffs.filter(h=>h.status==="draft"&&h.sender_facility_id===facility?.id).length};

  async function signOut(){await supabase?.auth.signOut();setFacility(null);setFacilities([]);setHandoffs([]);setPatients([])}
  async function createFacility(data:{name:string;type:string;city:string;state:string;address:string;phone:string}){
    if(!supabase)return;setBusy(true);
    const {data:id,error}=await supabase.rpc("create_facility",{facility_name:data.name,facility_type:data.type,facility_city:data.city||null,facility_state:data.state||null,facility_address:data.address||null,facility_phone:data.phone||null});
    setBusy(false);
    if(error){setNotice({kind:"error",text:error.message});return}
    const {data:row}=await supabase.from("facilities").select("id,name,facility_type,city,state").eq("id",id).single();
    if(row){setFacility(row as Facility);setFacilities([row as Facility]);setNotice({kind:"success",text:"Facility profile created."})}
  }
  async function createPatient(data:Record<string,string>){
    if(!supabase||!facility||!user)return;setBusy(true);
    const {error}=await supabase.from("patients").insert({facility_id:facility.id,created_by:user.id,given_name:data.given_name.trim(),family_name:data.family_name.trim(),date_of_birth:data.date_of_birth||null,sex:data.sex||null,local_reference:data.local_reference||null,phone:data.phone||null});
    setBusy(false);if(error){setNotice({kind:"error",text:error.message});return}
    setNotice({kind:"success",text:"Patient record added."});setSection("patients");refresh();
  }
  async function createHandoff(data:Record<string,string>){
    if(!supabase)return;setBusy(true);
    const {data:id,error}=await supabase.rpc("create_handoff_to_named_facility",{
      patient_id:data.patient_id,recipient_facility_name:data.recipient_facility_name,recipient_facility_city:data.recipient_facility_city,recipient_facility_state:data.recipient_facility_state,referral_reason:data.referral_reason,
      clinical_summary:data.clinical_summary||null,history_of_presenting_illness:data.history||null,
      relevant_history:data.relevant_history||null,medications:data.medications||null,allergies:data.allergies||null,
      requested_action:data.requested_action||null,urgency:data.urgency||"routine",observations:{}
    });
    setBusy(false);if(error){setNotice({kind:"error",text:error.message});return}
    setNotice({kind:"success",text:"Handoff draft created."});setSection("handoffs");refresh();navigate("/handoffs/"+id);
  }

  if(location.pathname==="/receive") return <ReceivePage/>;
  if(!isSupabaseConfigured)return <ConfigScreen/>;
  if(loading)return <LoadingScreen/>;
  if(!user)return <AuthScreen/>;
  if(recovery)return <NewPassword onDone={()=>{setRecovery(false);navigate("/")}}/>;
  if(loadedFor!==user.id)return <LoadingScreen/>;
  const inviteToken=new URLSearchParams(location.hash.replace(/^#/,"")).get("invite") || new URLSearchParams(location.search).get("invite");
  if(inviteToken)return <InviteAcceptScreen token={inviteToken}/>;
  const claimFacilityId=new URLSearchParams(location.search).get("claimFacility");
  const claimHandoffId=new URLSearchParams(location.search).get("claimHandoff");
  if(claimFacilityId&&claimHandoffId)return <FacilityClaimScreen facilityId={claimFacilityId} handoffId={claimHandoffId}/>;
  if(!facility)return <FacilitySetup onCreate={createFacility} busy={busy} email={user.email??""} onSignOut={signOut}/>;

  const nav=[
    {id:"overview",label:"Overview",icon:LayoutDashboard},
    {id:"received",label:"Received",icon:ArrowDownLeft,count:counts.pending},
    {id:"sent",label:"Sent",icon:ArrowUpRight},
    {id:"handoffs",label:"All handoffs",icon:ClipboardList},
    {id:"patients",label:"Patients",icon:Users},
  ];
  const pathId=location.pathname.startsWith("/handoffs/")?location.pathname.split("/")[2]:null;
  const currentHandoff=pathId?handoffs.find(h=>h.id===pathId):null;
  return <div className="app-shell flex min-h-screen bg-canvas">
    <aside className={`sidebar hidden ${location.pathname==="/new-handoff"?"":"md:flex"} flex-col px-4 py-5`}>
      <Brand/>
      <div className="mt-9 px-2 text-[10px] font-bold uppercase tracking-[.16em] text-slate-400">Facility</div>
      <nav className="mt-3 space-y-1">
        {nav.map(n=><button key={n.id} className={`nav-item ${section===n.id&&!pathId?"active":""}`} onClick={()=>{setSection(n.id);navigate(n.id==="overview"?"/":"/"+n.id)}}><n.icon size={18}/><span className="flex-1">{n.label}</span>{n.count? <span className="rounded-full bg-white px-2 py-0.5 text-[11px]">{n.count}</span>:null}</button>)}
      </nav>
      <div className="mt-8 px-2 text-[10px] font-bold uppercase tracking-[.16em] text-slate-400">Facility tools</div>
      <nav className="mt-3 space-y-1">
        <button className="nav-item" onClick={()=>{setSection("facility");navigate("/facility")}}><Building2 size={18}/>Facility & access</button>
      </nav>
      <div className="mt-auto">
        <div className="rounded-2xl bg-brand-50 p-3">
          <div className="flex items-center gap-2 text-brand-700"><ShieldCheck size={16}/><span className="text-xs font-bold">Private facility data</span></div>
          <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">Access is restricted by facility membership and row-level security.</p>
        </div>
        <button onClick={signOut} className="nav-item mt-4"><LogOut size={18}/>Sign out</button>
      </div>
    </aside>
    <div className="main-area flex min-h-screen flex-col">
      {location.pathname!=="/new-handoff"&&<header className="sticky top-0 z-20 flex items-center gap-3 border-b border-slate-200 bg-white px-4 py-3 md:hidden"><Brand compact/><div className="min-w-0 flex-1"><p className="text-sm font-bold">Handrail</p><p className="truncate text-xs text-slate-500">{facility.name}</p></div><button aria-label="Facility settings" className="rounded-lg p-2 text-slate-500" onClick={()=>navigate("/facility")}><Settings size={18}/></button></header>}
      {location.pathname!=="/new-handoff"&&<header className="!hidden md:!flex topbar sticky top-0 z-20 flex items-center justify-between border-b border-slate-200/80 bg-[#f4f6fa]/90 px-8 py-4 backdrop-blur-xl">
        <div className="flex items-center gap-3">
          <div className="md:hidden"><Brand compact/></div>
          <div className="hidden md:block"><p className="text-xs font-semibold text-slate-400">Facility</p><div className="relative mt-0.5"><button onClick={()=>setShowFacilityMenu(!showFacilityMenu)} className="flex items-center gap-2 text-sm font-bold text-ink">{facility.name}<ChevronDown size={14}/></button>{showFacilityMenu&&<div className="absolute left-0 top-8 z-30 w-64 rounded-xl border bg-white p-2 shadow-soft">{facilities.map(f=><button key={f.id} onClick={()=>{setFacility(f);setShowFacilityMenu(false)}} className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-slate-50">{f.name}</button>)}</div>}</div></div>
        </div>
        <div className="flex items-center gap-3">
          <div className="hidden items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-2 text-xs text-slate-500 sm:flex">{user.email}</div>
          <button className="rounded-xl border border-slate-200 bg-white p-2.5 text-slate-500" title="Facility settings" onClick={()=>{setSection("facility");navigate("/facility")}}><Settings size={17}/></button><NotificationBell userId={user.id} onSelect={handoffId=>navigate("/handoffs/"+handoffId)}/>
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-100 text-xs font-bold text-brand-700">{initials(facility.name)}</div>
        </div>
      </header>}
      <main className={`main-content mx-auto w-full max-w-[1440px] flex-1 px-4 py-5 pb-32 md:px-8 md:py-7 md:pb-7 ${location.pathname==="/new-handoff"?"composer-screen":""}`}>
        {notice&&<div className={`mb-5 flex items-center gap-2 rounded-xl border px-4 py-3 text-sm ${notice.kind==="error"?"border-red-200 bg-red-50 text-red-700":"border-emerald-200 bg-emerald-50 text-emerald-800"}`}><span className="flex-1">{notice.text}</span><button onClick={()=>setNotice(null)}><X size={16}/></button></div>}
        {pathId&&currentHandoff?<HandoffDetail handoff={currentHandoff} facility={facility} onBack={()=>navigate("/handoffs")} onNotice={setNotice} onRefresh={refresh}/>:null}
        {!pathId&&location.pathname==="/"&&section==="overview"?<Overview facility={facility} counts={counts} handoffs={handoffs} onNavigate={s=>{setSection(s);navigate("/"+(s==="overview"?"":s))}} onSelect={h=>navigate("/handoffs/"+h.id)}/>:null}
        {!pathId&&location.pathname!=="/new-handoff"&&["received","sent","handoffs"].includes(section)?<HandoffList section={section} facility={facility} handoffs={filtered} search={search} setSearch={setSearch} onSelect={h=>navigate("/handoffs/"+h.id)} onNew={()=>navigate("/new-handoff")}/>:null}
                {!pathId&&location.pathname==="/patients"&&section==="patients"?<PatientList patients={patients} onCreate={createPatient} busy={busy}/>:null}
        {!pathId&&location.pathname==="/facility"&&section==="facility"?<FacilityAdmin facility={facility} userId={user.id} onNotice={setNotice}/>:null}
        {location.pathname==="/new-handoff"?<NewHandoff patients={patients} currentFacility={facility} onCreate={createHandoff} busy={busy}/>:null}
        {pathId&&!currentHandoff?<div className="panel p-8 text-center"><p className="font-semibold">Handoff not found in this facility.</p><button className="btn-secondary mt-4" onClick={()=>navigate("/handoffs")}>Back to handoffs</button></div>:null}
      </main>
      {location.pathname!=="/new-handoff"&&<nav className="mobile-nav fixed bottom-0 left-0 right-0 z-30 justify-around border-t border-slate-200 bg-white px-2 pb-[max(10px,env(safe-area-inset-bottom))] pt-2">
        {([["/","Home",LayoutDashboard],["/handoffs","Handoffs",ArrowLeftRight],["/receive","Scan",QrCode],] as const).map(([to,label,Icon])=>{const on=to==="/"?location.pathname==="/":to==="/handoffs"?/^\/(handoffs|sent|received)/.test(location.pathname):location.pathname===to;return <Link key={to} to={to} className={`flex flex-col items-center gap-1 text-[11px] font-semibold ${on?"text-brand-600":"text-slate-500"}`}><span className={`rounded-full px-5 py-1 ${on?"bg-brand-100":""}`}><Icon size={19}/></span>{label}</Link>})}
      </nav>}
    </div>
  </div>;
}


function InviteAcceptScreen({token}:{token:string}){
 const [busy,setBusy]=useState(false);const [error,setError]=useState("");const [done,setDone]=useState(false);
 async function accept(){if(!supabase)return;setBusy(true);setError("");const {error}=await supabase.rpc("accept_facility_invite",{invite_token:token});setBusy(false);if(error){setError(error.message);return}setDone(true);window.location.replace(window.location.origin);}
 return <div className="flex min-h-screen items-center justify-center bg-[#eef3f9] p-4"><div className="panel w-full max-w-md p-7"><Brand/><h1 className="mt-7 text-2xl font-extrabold">Join a facility</h1><p className="mt-2 text-sm leading-6 text-slate-500">This invitation is single-use, expires after seven days, and only works for the email address it was created for. Make sure you are signed in with that email.</p>{error&&<div className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</div>}<button className="btn-primary mt-6 w-full" onClick={accept} disabled={busy||done}>{busy?"Verifying invitation…":done?"Accepted":"Accept invitation"}</button><p className="mt-4 text-xs text-slate-400">Facility membership grants facility access; it does not independently verify professional licensure.</p></div></div>
}

function FacilityClaimScreen({facilityId,handoffId}:{facilityId:string;handoffId:string}){
 const [facility,setFacility]=useState<{id:string;name:string;city:string|null;state:string|null;claimed_at:string|null}|null>(null);
 const [busy,setBusy]=useState(false);const [error,setError]=useState("");const [loading,setLoading]=useState(true);
 useEffect(()=>{let alive=true;(async()=>{if(!supabase){setError("Handrail is not connected.");setLoading(false);return}
  const {data,error}=await supabase.from("facilities").select("id,name,city,state,claimed_at").eq("id",facilityId).maybeSingle();
  if(!alive)return;if(error||!data){setError(error?.message||"This facility reference could not be found.");setLoading(false);return}
  setFacility(data as typeof facility);setLoading(false);
 })();return()=>{alive=false}},[facilityId]);
 async function claim(){if(!supabase)return;setBusy(true);setError("");const {error}=await supabase.rpc("claim_handoff_facility",{target_facility:facilityId,target_handoff:handoffId});setBusy(false);
  if(error){setError(error.message);return}window.location.replace("/")}
 return <div className="flex min-h-screen items-center justify-center bg-[#eef3f9] p-4"><section className="panel w-full max-w-lg p-7 sm:p-9"><Brand/>
  <p className="mt-8 text-xs font-bold uppercase tracking-[.15em] text-brand-600">Receiving facility</p><h1 className="mt-2 text-2xl font-extrabold">Register this facility</h1>
  <p className="mt-2 text-sm leading-6 text-slate-500">The handoff has already been received. You can now associate this facility with your Handrail account for future handoffs.</p>
  {loading?<p className="mt-5 text-sm text-slate-500">Loading facility details…</p>:facility?<div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4"><p className="font-bold">{facility.name}</p><p className="mt-1 text-xs text-slate-500">{[facility.city,facility.state].filter(Boolean).join(", ")||"Location not provided"}</p><p className="mt-2 break-all text-[10px] text-slate-400">Facility ID: {facility.id}</p></div>:null}
  {facility?.claimed_at?<div className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">This facility has already been registered. Sign in with an existing facility account to continue.</div>:null}
  {error&&<p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
  {!loading&&facility&&!facility.claimed_at&&<button className="btn-primary mt-5 w-full" disabled={busy} onClick={claim}>{busy?"Registering facility…":"Register this facility"}</button>}
  <p className="mt-4 text-[11px] leading-5 text-slate-400">Registration links this facility record to your account. It does not independently verify the facility or professional credentials.</p>
  <button className="mt-5 w-full text-xs font-semibold text-slate-500" onClick={()=>window.location.replace("/")}>Return to Handrail</button>
 </section></div>
}
function Brand({compact=false}:{compact?:boolean}){return <div className="flex items-center gap-3"><div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-500 text-white shadow-sm"><HeartPulse size={22}/></div>{!compact&&<div><div className="display text-[20px] font-extrabold leading-none text-ink">Handrail</div><div className="mt-1 text-[10px] font-semibold tracking-[.11em] text-slate-400">CARE, CONNECTED</div></div>}</div>}
function LoadingScreen(){return <div className="flex min-h-screen items-center justify-center"><div className="text-center"><div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-brand-100 border-t-brand-500"/><p className="mt-4 text-sm text-slate-500">Preparing your facility…</p></div></div>}
function ConfigScreen(){return <div className="flex min-h-screen items-center justify-center p-5"><div className="panel w-full max-w-lg p-8"><Brand/><h1 className="mt-8 text-2xl font-extrabold">Connect Handrail</h1><p className="mt-2 text-sm leading-6 text-slate-500">Add the Supabase project URL and publishable key to your deployment environment to activate authentication and data access.</p><div className="mt-5 rounded-xl bg-slate-50 p-4 font-mono text-xs leading-6 text-slate-600">VITE_SUPABASE_URL<br/>VITE_SUPABASE_PUBLISHABLE_KEY</div><p className="mt-4 text-xs text-slate-400">Never add a Supabase secret or service-role key to browser environment variables.</p></div></div>}
function AuthScreen(){
 const navigate=useNavigate();
 const [mode,setMode]=useState<"signin"|"signup"|"join">("signin");const [email,setEmail]=useState("");const [password,setPassword]=useState("");const [name,setName]=useState("");const [code,setCode]=useState("");const [msg,setMsg]=useState("");const [busy,setBusy]=useState(false);
 const up=mode!=="signin";
 async function submit(e:FormEvent){e.preventDefault();if(!supabase)return;setBusy(true);setMsg("");
  const claimFacility=new URLSearchParams(window.location.search).get("claimFacility");
  const claimHandoff=new URLSearchParams(window.location.search).get("claimHandoff");
  const target=mode==="join"?"/#invite="+encodeURIComponent(code.trim()):claimFacility&&claimHandoff?"/?claimFacility="+encodeURIComponent(claimFacility)+"&claimHandoff="+encodeURIComponent(claimHandoff):"/";
  navigate(target,{replace:true});
  const r=up?await supabase.auth.signUp({email,password,options:{data:{full_name:name},emailRedirectTo:window.location.origin+target}}):await supabase.auth.signInWithPassword({email,password});
  setBusy(false);
  if(r.error)setMsg(r.error.message);else if(up&&!r.data.session)setMsg("Check your email to confirm your account, then sign in.")}
 async function forgot(){if(!supabase)return;if(!email){setMsg("Enter your work email first.");return}const {error}=await supabase.auth.resetPasswordForEmail(email,{redirectTo:window.location.origin});setMsg(error?error.message:"Check your email for a reset link.")}
 const card="block w-full rounded-xl border border-slate-200 p-4 text-left";
 return <div className="min-h-screen bg-white"><div className="mx-auto max-w-md"><div className="border-b border-slate-200 px-5 py-4"><Brand/></div><div className="px-5 py-6">
  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Staff portal</p><h1 className="mt-1 text-2xl font-extrabold">{mode==="signin"?"Sign in to your facility":mode==="join"?"Join your facility":"Create your account"}</h1><p className="mt-2 text-sm text-slate-500">Access your facility patient records and clinical handoffs.</p>
  <form className="mt-6 space-y-4" onSubmit={submit}>
   {mode==="join"&&<label className="block"><span className="label">Invite code</span><input className="field" required value={code} onChange={e=>setCode(e.target.value)}/></label>}
   {up&&<label className="block"><span className="label">Full name</span><input className="field" required value={name} onChange={e=>setName(e.target.value)}/></label>}
   <label className="block"><span className="label">Work email</span><span className="relative block"><Mail size={17} className="absolute left-3 top-3 text-slate-400"/><input className="field !pl-10" type="email" required value={email} onChange={e=>setEmail(e.target.value)}/></span></label>
   <label className="block"><span className="label">Password</span><span className="relative block"><Lock size={17} className="absolute left-3 top-3 text-slate-400"/><input className="field !pl-10" type="password" required minLength={8} value={password} onChange={e=>setPassword(e.target.value)}/></span></label>
   {!up&&<button type="button" onClick={forgot} className="ml-auto block text-sm font-semibold text-brand-600">Forgot password?</button>}
   {msg&&<p role="status" className="text-sm text-slate-700">{msg}</p>}
   <button className="btn-primary w-full" disabled={busy}>{busy?"Please wait…":up?"Create account":"Sign in"}</button>
  </form>
  <p className="my-5 text-center text-xs text-slate-400">OR</p>
  <div className="space-y-3">{up&&<button className={card} onClick={()=>setMode("signin")}><b className="text-sm">Back to sign in</b></button>}
   <button className={card} onClick={()=>setMode("join")}><b className="text-sm">Join existing facility</b><span className="block text-xs text-slate-500">Enter invite code from your administrator</span></button>
   <button className={card} onClick={()=>setMode("signup")}><b className="text-sm">Create a facility</b><span className="block text-xs text-slate-500">Register an independent clinic or hospital unit</span></button></div>
 </div></div></div>
}
function NewPassword({onDone}:{onDone:()=>void}){
 const [password,setPassword]=useState("");const [msg,setMsg]=useState("");
 return <form className="mx-auto max-w-md space-y-4 p-6" onSubmit={async e=>{e.preventDefault();const {error}=await supabase!.auth.updateUser({password});if(error)setMsg(error.message);else onDone()}}><h1 className="text-2xl font-extrabold">Set a new password</h1><input className="field" type="password" required minLength={8} value={password} onChange={e=>setPassword(e.target.value)}/><p>{msg}</p><button className="btn-primary w-full">Save password</button></form>
}
function FacilitySetup({onCreate,busy,email,onSignOut}:{onCreate:(d:any)=>void;busy:boolean;email:string;onSignOut:()=>void}){
 const [name,setName]=useState("");const [type,setType]=useState("clinic");const [city,setCity]=useState("");const [state,setState]=useState("");const [address,setAddress]=useState("");const [phone,setPhone]=useState("");
 return <div className="flex min-h-screen items-center justify-center bg-[#eef3f9] p-4"><div className="panel w-full max-w-xl p-7 sm:p-9"><Brand/><div className="mt-8"><p className="text-xs font-bold uppercase tracking-[.15em] text-brand-600">Facility setup</p><h1 className="mt-2 text-3xl font-extrabold">Create your facility</h1><p className="mt-2 text-sm leading-6 text-slate-500">This creates a private facility and makes you its owner. You can add team members later.</p><div className="mt-5 rounded-xl bg-brand-50 px-4 py-3 text-xs text-brand-700">{email}</div></div><form className="mt-6 space-y-4" onSubmit={e=>{e.preventDefault();onCreate({name,type,city,state,address,phone})}}><div><label className="label">Facility name *</label><input className="field" required value={name} onChange={e=>setName(e.target.value)} placeholder="e.g. Riverside Medical Centre"/></div><div><label className="label">Facility type</label><select className="field" value={type} onChange={e=>setType(e.target.value)}><option value="clinic">Clinic</option><option value="hospital">Hospital</option><option value="diagnostic_centre">Diagnostic centre</option><option value="specialist_centre">Specialist centre</option><option value="other">Other</option></select></div><div className="grid grid-cols-2 gap-3"><div><label className="label">City</label><input className="field" value={city} onChange={e=>setCity(e.target.value)} placeholder="City"/></div><div><label className="label">State</label><input className="field" value={state} onChange={e=>setState(e.target.value)} placeholder="State"/></div></div><div><label className="label">Address</label><input className="field" value={address} onChange={e=>setAddress(e.target.value)} placeholder="Street address"/></div><div><label className="label">Facility phone</label><input className="field" value={phone} onChange={e=>setPhone(e.target.value)} placeholder="Optional"/></div><button className="btn-primary w-full" disabled={busy}>{busy?"Creating facility…":"Create facility"}</button></form><button onClick={onSignOut} className="mt-4 w-full text-center text-xs font-semibold text-slate-400">Sign out</button></div></div>
}
function PageHeading({eyebrow,title,description,action}:{eyebrow:string;title:string;description:string;action?:React.ReactNode}){return <div className="mb-7 flex flex-wrap items-end justify-between gap-4"><div><p className="text-[11px] font-bold uppercase tracking-[.16em] text-brand-600">{eyebrow}</p><h1 className="mt-1 text-3xl font-extrabold text-ink">{title}</h1><p className="mt-2 text-sm text-slate-500">{description}</p></div>{action}</div>}
function Overview({facility,counts,handoffs,onSelect}:{facility:Facility;counts:any;handoffs:Handoff[];onNavigate:(s:string)=>void;onSelect:(h:Handoff)=>void}){
 const today=new Date().toDateString();const sentToday=handoffs.filter(h=>h.sender_facility_id===facility.id&&h.dispatched_at&&new Date(h.dispatched_at).toDateString()===today).length;const gotToday=handoffs.filter(h=>h.recipient_facility_id===facility.id&&h.dispatched_at&&new Date(h.dispatched_at).toDateString()===today).length;
 const draft=handoffs.find(h=>h.status==="draft"&&h.sender_facility_id===facility.id);
 const row="panel flex items-center gap-3 p-4 text-sm font-semibold";
 return <div className="mx-auto max-w-2xl space-y-3"><h1 className="text-2xl font-extrabold">Overview</h1>
  <p className="label pt-2">Action queue</p>
  <Link to="/received" className={row}><span className="flex-1">Awaiting acknowledgement</span><span>{counts.pending}</span>›</Link>
  <Link to={draft?"/handoffs/"+draft.id:"/sent"} className={row}><span className="flex-1">Drafts in progress</span><span>{counts.drafts}</span>›</Link>
  <p className="label pt-2">Facility workflow</p>
  <div className="panel grid grid-cols-2 divide-x p-4 text-sm"><div>Sent today<b className="block text-lg">{sentToday}</b></div><div className="pl-4">Received today<b className="block text-lg">{gotToday}</b></div></div>
  {handoffs.slice(0,3).map(h=><HandoffRow key={h.id} h={h} onClick={()=>onSelect(h)}/>)}
  <Link to="/new-handoff" className="btn-primary fixed bottom-24 right-4 z-20 inline-flex items-center gap-2 shadow-soft md:static"><Plus size={17}/>New Handoff</Link></div>
}
function HandoffRow({h,onClick}:{h:Handoff;onClick:()=>void}){const patient=h.patient?h.patient.given_name+" "+h.patient.family_name:"Patient record";return <button onClick={onClick} className="panel block w-full p-4 text-left"><span className="flex justify-between gap-2"><b>{patient}</b><span className="rounded-full bg-slate-100 px-2 text-xs">v{h.current_version}</span></span><span className="my-2 block text-sm text-slate-500">{h.recipient?.name?"To: "+h.recipient.name+" · ":""}{new Date(h.created_at).toLocaleDateString()}</span><Status value={h.status}/></button>}
function Status({value}:{value:string}){return <span className={`status status-${value}`}>{value==="acknowledged"?<Check size={11}/>:value==="dispatched"?<ArrowUpRight size={11}/>:null}{statusLabel(value)}</span>}
function EmptyState({title,text,action}:{title:string;text:string;action?:React.ReactNode}){return <div className="flex flex-col items-center py-12 text-center"><div className="rounded-2xl bg-slate-50 p-4 text-slate-400"><ClipboardList size={24}/></div><h3 className="mt-4 font-bold text-ink">{title}</h3><p className="mt-1 max-w-xs text-xs leading-5 text-slate-500">{text}</p>{action&&<div className="mt-4">{action}</div>}</div>}
function HandoffList({section,facility,handoffs,search,setSearch,onSelect,onNew}:{section:string;facility:Facility;handoffs:Handoff[];search:string;setSearch:(s:string)=>void;onSelect:(h:Handoff)=>void;onNew:()=>void}){
 const list=handoffs.filter(h=>section==="received"?h.recipient_facility_id===facility.id:section==="sent"?h.sender_facility_id===facility.id:true);
 return <div className="mx-auto max-w-2xl space-y-3"><div className="relative"><Search className="absolute left-3 top-3 text-slate-400" size={17}/><input className="field !pl-10" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search patient or referral ID"/></div>
  <div className="panel grid grid-cols-3 text-center text-sm font-semibold">{[["handoffs","All"],["received","Received"],["sent","Sent"]].map(([id,label])=><Link key={id} to={"/"+id} className={`border-b-2 py-3 ${section===id?"border-brand-500 text-brand-600":"border-transparent text-slate-500"}`}>{label}</Link>)}</div>
  {list.map(h=><HandoffRow key={h.id} h={h} onClick={()=>onSelect(h)}/>)}
  {!list.length&&<EmptyState title="No matching handoffs" text="Referrals will appear here." action={<button className="btn-secondary" onClick={onNew}>Create a handoff</button>}/>}</div>
}
function PatientList({patients,onCreate,busy}:{patients:Patient[];onCreate:(d:Record<string,string>)=>void;busy:boolean}){
 const [open,setOpen]=useState(false);const [q,setQ]=useState("");const [form,setForm]=useState({given_name:"",family_name:"",date_of_birth:"",sex:"",local_reference:"",phone:""});
 const shown=patients.filter(p=>(p.given_name+" "+p.family_name+" "+(p.local_reference??"")).toLowerCase().includes(q.toLowerCase()));
 return <><PageHeading eyebrow="Patient index" title="Patients" description="Patient records created by this facility. A receiving facility sees patient information only through an authorized handoff." action={<button onClick={()=>setOpen(!open)} className="btn-primary inline-flex items-center gap-2"><Plus size={17}/>Add patient</button>}/>
 {open&&<form onSubmit={e=>{e.preventDefault();onCreate(form);setOpen(false);setForm({given_name:"",family_name:"",date_of_birth:"",sex:"",local_reference:"",phone:""})}} className="panel mb-5 p-5"><h2 className="font-bold">New patient record</h2><div className="mt-4 grid gap-3 sm:grid-cols-2">{([["given_name","Given name"],["family_name","Family name"],["local_reference","Local reference"],["phone","Phone"]] as const).map(([k,l])=><div key={k}><label className="label">{l}{k.includes("name")?" *":""}</label><input className="field" required={k.includes("name")} value={form[k]} onChange={e=>setForm({...form,[k]:e.target.value})}/></div>)}<div><label className="label">Date of birth</label><input className="field" type="date" value={form.date_of_birth} onChange={e=>setForm({...form,date_of_birth:e.target.value})}/></div><div><label className="label">Sex (optional)</label><select className="field" value={form.sex} onChange={e=>setForm({...form,sex:e.target.value})}><option value="">Not recorded</option><option value="female">Female</option><option value="male">Male</option><option value="intersex">Intersex</option><option value="unknown">Unknown</option></select></div></div><div className="mt-4 flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={()=>setOpen(false)}>Cancel</button><button className="btn-primary" disabled={busy}>Save patient</button></div></form>}
 <div className="panel p-4 sm:p-5"><div className="relative"><Search className="absolute left-3 top-3 text-slate-400" size={17}/><input className="field pl-10" value={q} onChange={e=>setQ(e.target.value)} placeholder="Find a patient…"/></div>{shown.length?<div className="mt-4 divide-y divide-slate-100">{shown.map(p=><div key={p.id} className="flex items-center gap-3 py-3"><div className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-50 text-xs font-bold text-brand-600">{initials(p.given_name+" "+p.family_name)}</div><div className="flex-1"><div className="text-sm font-bold">{p.given_name} {p.family_name}</div><div className="mt-1 text-xs text-slate-400">{p.local_reference||"No local reference"} · DOB {fmtDate(p.date_of_birth)}</div></div><span className="text-[10px] font-semibold text-slate-400">Facility record</span></div>)}</div>:<EmptyState title="No patient records" text="Add a patient before creating a referral handoff."/>}</div></>
}
function NewHandoff({patients,onCreate,busy}:{patients:Patient[];currentFacility:Facility;onCreate:(d:Record<string,string>)=>void;busy:boolean}){
 const [directoryQuery,setDirectoryQuery]=useState("");
 const [directoryCity,setDirectoryCity]=useState("");
 const [directoryState,setDirectoryState]=useState("");
 const [form,setForm]=useState({patient_id:"",referral_reason:""});
 const set=(k:keyof typeof form,v:string)=>setForm(current=>({...current,[k]:v}));
 const patient=patients.find(p=>p.id===form.patient_id);
 return <div className="mx-auto max-w-2xl space-y-5">
  <div className="flex items-center gap-3">
   <Link to="/handoffs" aria-label="Back to handoffs" className="rounded-lg p-2 text-brand-600 hover:bg-brand-50"><ArrowLeft size={19}/></Link>
   <div><p className="text-[11px] font-bold uppercase tracking-[.14em] text-brand-600">New clinical handoff</p><h1 className="text-2xl font-extrabold">Create handoff</h1></div>
  </div>
  <p className="text-sm leading-6 text-slate-500">Choose the patient and receiving facility, then add the source records. Handrail will extract the information and prepare the handoff for clinician review.</p>
  <form className="space-y-4" onSubmit={e=>{e.preventDefault();onCreate({...form,recipient_facility_name:directoryQuery.trim(),recipient_facility_city:directoryCity.trim(),recipient_facility_state:directoryState.trim()})}}>
   <section className="panel space-y-4 p-5 sm:p-6">
    <div><h2 className="font-extrabold">Patient</h2><p className="mt-1 text-xs text-slate-500">Select an existing patient record from this facility.</p></div>
    <label className="block"><span className="label">Patient record</span><select className="field" required value={form.patient_id} onChange={e=>set("patient_id",e.target.value)}><option value="">Select patient</option>{patients.map(p=><option key={p.id} value={p.id}>{p.given_name} {p.family_name}{p.local_reference?" · "+p.local_reference:""}</option>)}</select></label>
    {!patients.length?<div className="rounded-xl bg-amber-50 p-3 text-xs leading-5 text-amber-800">There are no patient records yet. Add a patient before creating a handoff.</div>:null}
    <Link to="/patients" className="inline-flex text-sm font-semibold text-brand-600">+ Add a patient</Link>
    {patient&&<div className="rounded-xl bg-slate-50 p-3 text-sm"><b>{patient.given_name} {patient.family_name}</b><p className="mt-1 text-xs text-slate-500">DOB: {patient.date_of_birth??"Not recorded"} · Reference: {patient.local_reference??"Not recorded"}</p></div>}
   </section>
   <section className="panel space-y-4 p-5 sm:p-6">
    <div><h2 className="font-extrabold">Receiving facility</h2><p className="mt-1 text-xs text-slate-500">Enter the destination hospital or clinic. It does not need an existing Handrail profile.</p></div>
    <label className="block"><span className="label">Hospital or facility name</span><input className="field" required minLength={2} maxLength={180} value={directoryQuery} onChange={e=>setDirectoryQuery(e.target.value)} placeholder="e.g. Central Hospital"/></label>
    <div className="grid grid-cols-2 gap-3"><label><span className="label">City / town</span><input className="field" required value={directoryCity} onChange={e=>setDirectoryCity(e.target.value)} placeholder="e.g. Warri"/></label><label><span className="label">State</span><input className="field" required value={directoryState} onChange={e=>setDirectoryState(e.target.value)} placeholder="e.g. Delta"/></label></div>
   </section>
   <section className="panel space-y-3 p-5 sm:p-6">
    <div><h2 className="font-extrabold">Reason for referral</h2><p className="mt-1 text-xs text-slate-500">Add a brief reason. Other clinical details can be extracted from the source records and reviewed next.</p></div>
    <textarea className="field min-h-[100px]" required value={form.referral_reason} onChange={e=>set("referral_reason",e.target.value)} placeholder="Why is this patient being referred?"/>
   </section>
   <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end"><Link to="/handoffs" className="btn-secondary text-center">Cancel</Link><button className="btn-primary" disabled={busy||!patients.length}>{busy?"Creating draft…":"Create handoff draft"}</button></div>
  </form>
 </div>
}
function HandoffDetail({handoff:h,facility,onBack,onNotice,onRefresh}:{handoff:Handoff;facility:Facility;onBack:()=>void;onNotice:(n:{kind:"error"|"success";text:string})=>void;onRefresh:()=>void}){
 const [tab,setTab]=useState<"documents"|"clinical"|"transfer">("documents");
 const [version,setVersion]=useState<HandoffVersion|null>(null);
 const [documents,setDocuments]=useState<DocumentRow[]>([]);
 const [busy,setBusy]=useState(false);
 const isSender=h.sender_facility_id===facility.id;
 const canEdit=isSender&&h.status==="draft";
 useEffect(()=>{let alive=true;(async()=>{if(!supabase)return;const {data,error}=await supabase.from("handoff_versions").select("*").eq("handoff_id",h.id).eq("version_number",h.current_version).maybeSingle();if(error){onNotice({kind:"error",text:error.message});return}if(!alive)return;setVersion((data??null) as HandoffVersion|null);if(data){const {data:docs,error:docsError}=await supabase.from("documents").select("*").eq("handoff_version_id",data.id).order("created_at");if(docsError){onNotice({kind:"error",text:docsError.message});return}if(alive)setDocuments((docs??[]) as DocumentRow[])}})();return()=>{alive=false}},[h.id,h.current_version]);
 async function approve(){if(!supabase||!version)return;setBusy(true);const {error}=await supabase.rpc("approve_handoff_version",{target_handoff:h.id,target_version:version.version_number});setBusy(false);if(error){onNotice({kind:"error",text:error.message});return}const {data}=await supabase.from("handoff_versions").select("*").eq("id",version.id).single();if(data)setVersion(data as HandoffVersion);onNotice({kind:"success",text:"Clinician review recorded for this handoff version."});onRefresh()}
 async function dispatch(){if(!supabase||!version)return;if(!version.reviewed_at){onNotice({kind:"error",text:"A clinician must review this handoff before dispatch."});return}setBusy(true);const {error}=await supabase.rpc("dispatch_handoff",{target_handoff:h.id});setBusy(false);if(error)onNotice({kind:"error",text:error.message});else{onNotice({kind:"success",text:"Handoff dispatched."});onRefresh();setTab("transfer")}}
 async function uploadFiles(files:FileList|null){if(!supabase||!version||!files?.length)return;const selected=Array.from(files);const oversized=selected.find(file=>file.size>15*1024*1024);if(oversized){onNotice({kind:"error",text:oversized.name+" exceeds the 15 MB file limit."});return}setBusy(true);const added:DocumentRow[]=[];for(const file of selected){const ext=file.name.split(".").pop()?.toLowerCase()||"file";const path=`${h.id}/v${version.version_number}/${crypto.randomUUID()}.${ext}`;const {error:uploadError}=await supabase.storage.from("handoff-documents").upload(path,file,{contentType:file.type||"application/octet-stream",upsert:false});if(uploadError){setBusy(false);onNotice({kind:"error",text:uploadError.message});return}const {data:userData}=await supabase.auth.getUser();const {data:row,error:rowError}=await supabase.from("documents").insert({handoff_version_id:version.id,uploaded_by:userData.user?.id,storage_path:path,file_name:file.name,mime_type:file.type||"application/octet-stream",file_size:file.size,status:"available"}).select("*").single();if(rowError){setBusy(false);onNotice({kind:"error",text:rowError.message});return}if(row)added.push(row as DocumentRow)}setDocuments(current=>[...current,...added]);setBusy(false);onNotice({kind:"success",text:selected.length===1?"Source document uploaded.":"Source documents uploaded."})}
 async function download(doc:DocumentRow){if(!supabase)return;const {data,error}=await supabase.storage.from("handoff-documents").createSignedUrl(doc.storage_path,60);if(error)onNotice({kind:"error",text:error.message});else if(data?.signedUrl)window.open(data.signedUrl,"_blank","noopener,noreferrer")}
 if(!version)return <div className="panel p-8 text-sm text-slate-500">Loading handoff details…</div>;
 const patientName=h.patient?[h.patient.given_name,h.patient.family_name].filter(Boolean).join(" "):"Referral handoff";
 return <div className="mx-auto max-w-3xl space-y-4">
  <button onClick={onBack} className="inline-flex items-center gap-2 text-sm font-bold text-brand-600"><ArrowLeft size={16}/>All handoffs</button>
  <PageHeading eyebrow="Clinical handoff" title={patientName} description={`To ${h.recipient?.name??"receiving facility"}`} action={<Status value={h.status}/>}/>
  <div className="-mt-2 flex items-center gap-2 text-[11px] text-slate-400"><span>Reference {shortReference(h.id)}</span><button type="button" aria-label="Copy full handoff reference" title="Copy full reference" onClick={()=>{void navigator.clipboard.writeText(h.id);onNotice({kind:"success",text:"Handoff reference copied."})}} className="rounded-md p-1 hover:bg-slate-100"><Copy size={13}/></button></div>
  <div className="panel grid grid-cols-3 text-center text-xs font-semibold">{([["documents","Documents & AI"],["clinical","Clinical summary"],["transfer","QR & receipt"]] as const).map(([id,label])=><button key={id} type="button" onClick={()=>setTab(id)} className={`border-b-2 px-2 py-3 ${tab===id?"border-brand-500 text-brand-600":"border-transparent text-slate-500"}`}>{label}</button>)}</div>
  {tab==="documents"&&<div className="space-y-4">
   <section className="panel p-5 sm:p-6"><div><h2 className="font-extrabold">Source records</h2><p className="mt-1 text-xs leading-5 text-slate-500">Photograph paper records or upload PDFs and images. Original files are preserved; AI suggestions remain drafts until reviewed.</p></div>
    {canEdit&&<div className="mt-4 grid gap-2 sm:grid-cols-2"><label className="btn-secondary inline-flex cursor-pointer items-center justify-center gap-2"><Camera size={16}/>Take a photo<input className="hidden" type="file" accept="image/*" capture="environment" multiple disabled={busy} onChange={e=>{void uploadFiles(e.currentTarget.files);e.currentTarget.value=""}}/></label><label className="btn-secondary inline-flex cursor-pointer items-center justify-center gap-2"><Upload size={16}/>Choose files<input className="hidden" type="file" accept=".pdf,image/png,image/jpeg,image/webp" multiple disabled={busy} onChange={e=>{void uploadFiles(e.currentTarget.files);e.currentTarget.value=""}}/></label></div>}
    {busy&&<p className="mt-3 text-xs text-slate-500">Uploading source records…</p>}
    {documents.length?<div className="mt-4 space-y-3">{documents.map((doc,index)=><div key={doc.id} className="rounded-xl border border-slate-100 p-3"><button onClick={()=>download(doc)} className="flex w-full items-center gap-3 text-left"><FileText size={18} className="shrink-0 text-brand-600"/><span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{documentDisplayName(doc.file_name,index)}</span><span className="text-[11px] text-slate-400">{(doc.file_size/1024/1024).toFixed(2)} MB · {doc.mime_type}</span></span><ArrowDownLeft size={15} className="text-slate-400"/></button><div className="mt-3"><ExtractionReview key={doc.id} document={doc} canReview={canEdit} onNotice={onNotice} onApplied={async()=>{if(supabase&&version){const {data}=await supabase.from("handoff_versions").select("*").eq("id",version.id).single();if(data)setVersion(data as HandoffVersion)}onRefresh()}}/></div></div>)}</div>:<EmptyState title="No source records yet" text="Take a photo of a paper record or choose a PDF/image to begin AI-assisted extraction."/>}
   </section>
  </div>}
  {tab==="clinical"&&<div className="space-y-4">{isSender&&<HandoffIntelligence handoffId={h.id} canRun={canEdit&&documents.length>0} onNotice={onNotice}/>}<section className="panel p-5 sm:p-6"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs text-slate-400">Version {version.version_number} · Created {fmtDate(version.created_at)}</p><h2 className="mt-1 text-xl font-extrabold">{version.referral_reason||"Clinical handoff summary"}</h2></div><span className={`status ${version.urgency==="emergency"||version.urgency==="urgent"?"status-cancelled":"status-dispatched"}`}>{version.urgency} priority</span></div>
   <div className="mt-5 grid gap-4 sm:grid-cols-2"><Info label="Sending facility" value={h.sender?.name??"Sending facility"}/><Info label="Receiving facility" value={h.recipient?.name??"Receiving facility"}/></div>
   {([["Clinical summary",version.clinical_summary],["History of presenting illness",version.history_of_presenting_illness],["Relevant history",version.relevant_history],["Medications",version.medications],["Allergies",version.allergies],["Requested action",version.requested_action]] as [string,string|null|undefined][]).map(([label,value])=><div key={label} className="mt-5 border-t border-slate-100 pt-4"><p className="label">{label}</p><p className="whitespace-pre-wrap text-sm leading-6 text-slate-700">{value||"Not provided"}</p></div>)}
   <div className="mt-5 border-t border-slate-100 pt-4"><p className="label">Observations</p><ObservationsGrid value={version.observations}/></div>
   <p className="mt-5 text-[10px] leading-4 text-slate-400">AI-generated content is a draft. Confirm every field against the original source records. Handrail does not diagnose or recommend treatment.</p></section>
   {isSender&&h.status==="draft"&&version.version_number===h.current_version&&<section className="panel p-5 sm:p-6"><h2 className="font-extrabold">Clinician review & dispatch</h2>{version.reviewed_at?<p className="mt-2 rounded-lg bg-emerald-50 p-3 text-xs leading-5 text-emerald-800">This version was reviewed on {fmtDate(version.reviewed_at)}. You can dispatch it.</p>:<p className="mt-2 text-xs leading-5 text-slate-500">Check the patient details, extracted information, summary and source documents. Approval is a human review step, not an AI decision.</p>}<button onClick={approve} disabled={busy||!!version.reviewed_at} className="btn-secondary mt-4 w-full">{busy?"Saving review…":version.reviewed_at?"Review recorded":"Confirm clinician review"}</button><button onClick={dispatch} disabled={busy||!version.reviewed_at} className="btn-primary mt-2 w-full">{busy?"Dispatching…":"Dispatch handoff"}</button></section>}
  </div>}
  {tab==="transfer"&&<div className="space-y-4">{isSender&&<OnlineTransferPanel handoff={h} versionNumber={version.version_number} canCreate={isSender} onNotice={onNotice}/>}<HandoffReceiptPanel handoffId={h.id} versionId={version.id} versionNumber={version.version_number}/>{!isSender&&<p className="rounded-xl bg-slate-50 p-4 text-xs leading-5 text-slate-500">The designated receiver opens the QR link, enters the separate PIN and acknowledges receipt there.</p>}</div>}
 </div>;
}
function Info({label,value}:{label:string;value:string}){return <div className="rounded-xl bg-slate-50 p-3"><p className="label">{label}</p><p className="text-sm font-semibold">{value}</p></div>}
export default App;
