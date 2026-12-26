import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { CalendarCheck, ArrowLeftRight, QrCode, Mail, Lock, Activity, ArrowDownLeft, ArrowRight, ArrowUpRight, Bell, Building2, Check, ChevronDown, CircleHelp, ClipboardList, FileText, HeartPulse, LayoutDashboard, LogOut, Menu, Plus, Search, Settings, ShieldCheck, Stethoscope, Users, X, Clock3, AlertCircle, Upload, Paperclip, RefreshCw } from "lucide-react";
import { isSupabaseConfigured, supabase } from "./lib/supabase";
import { getPendingAcknowledgements, notifySyncQueueChanged, queueAcknowledgement, removePendingAcknowledgement } from "./lib/offline";
import { flushPendingAcknowledgements } from "./lib/sync";
import type { Facility, Patient, Handoff, HandoffVersion, DocumentRow } from "./types";
import TransferPanel from "./components/TransferPanel";
import FacilityAdmin from "./components/FacilityAdmin";
import ExtractionReview from "./components/ExtractionReview";
import OnlineTransferPanel from "./components/OnlineTransferPanel";
import HandoffFollowUps from "./components/HandoffFollowUps";
import FhirExportButton from "./components/FhirExportButton";
import HandoffReceiptPanel from "./components/HandoffReceiptPanel";
import ReceivePage from "./ReceivePage";

type User = { id:string; email?:string };
const fmtDate=(value?:string|null)=>value?new Date(value).toLocaleDateString("en-NG",{day:"numeric",month:"short",year:"numeric"}):"—";
const initials=(s:string)=>s.split(" ").filter(Boolean).slice(0,2).map(x=>x[0]).join("").toUpperCase();
const statusLabel=(s:string)=>s.replaceAll("_"," ");
const errorText=(e:unknown)=>e instanceof Error?e.message:"Something went wrong. Please try again.";

function App(){
  const [user,setUser]=useState<User|null>(null);
  const [loading,setLoading]=useState(true);
  const [facility,setFacility]=useState<Facility|null>(null);
  const [facilities,setFacilities]=useState<Facility[]>([]);
  const [section,setSection]=useState("overview");
  const [handoffs,setHandoffs]=useState<Handoff[]>([]);
  const [patients,setPatients]=useState<Patient[]>([]);
  const [selected,setSelected]=useState<Handoff|null>(null);
  const [search,setSearch]=useState("");
  const [notice,setNotice]=useState<{kind:"error"|"success";text:string}|null>(null);
  const [busy,setBusy]=useState(false);
  const [online,setOnline]=useState(()=>typeof navigator==="undefined"?true:navigator.onLine);
  const [pendingSync,setPendingSync]=useState(0);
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
    else if(path==="/follow-ups") setSection("followups");
    else if(path==="/patients") setSection("patients");
    else if(path==="/facility") setSection("facility");
    else if(path==="/new-handoff") setSection("handoffs");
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
      const {data:members,error}=await supabase.from("facility_memberships").select("facility_id,facilities(id,name,facility_type,city,state)").eq("user_id",user.id).eq("active",true);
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
  },[facility,section,selected,reloadKey]);

  useEffect(()=>{
    const update=()=>setOnline(navigator.onLine);
    window.addEventListener("online",update);
    window.addEventListener("offline",update);
    return ()=>{window.removeEventListener("online",update);window.removeEventListener("offline",update)};
  },[]);

  useEffect(()=>{
    if(!user)return;
    let alive=true;
    const updateQueue=()=>{getPendingAcknowledgements().then(items=>{if(alive)setPendingSync(items.length)}).catch(()=>{if(alive)setPendingSync(0)})};
    updateQueue();
    window.addEventListener("handrail:sync-queue-changed",updateQueue);
    return ()=>{alive=false;window.removeEventListener("handrail:sync-queue-changed",updateQueue)};
  },[user]);

  useEffect(()=>{
    if(!user||!supabase||!online)return;
    let alive=true;
    (async()=>{
      try{
        const synced=await flushPendingAcknowledgements(supabase);
        const pending=await getPendingAcknowledgements();
        if(alive){setPendingSync(pending.length);if(synced>0)setReloadKey(v=>v+1)}
      }catch{
        if(alive)setNotice({kind:"error",text:"Offline actions are saved on this device and will retry when the connection is available."});
      }
    })();
    return ()=>{alive=false};
  },[user,online]);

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
    if(row){setFacility(row as Facility);setFacilities([row as Facility]);setNotice({kind:"success",text:"Facility workspace created."})}
  }
  async function createPatient(data:Record<string,string>){
    if(!supabase||!facility||!user)return;setBusy(true);
    const {error}=await supabase.from("patients").insert({facility_id:facility.id,created_by:user.id,given_name:data.given_name.trim(),family_name:data.family_name.trim(),date_of_birth:data.date_of_birth||null,sex:data.sex||null,local_reference:data.local_reference||null,phone:data.phone||null});
    setBusy(false);if(error){setNotice({kind:"error",text:error.message});return}
    setNotice({kind:"success",text:"Patient record added."});setSection("patients");refresh();
  }
  async function createHandoff(data:Record<string,string>){
    if(!supabase)return;setBusy(true);
    const {data:id,error}=await supabase.rpc("create_handoff",{
      patient_id:data.patient_id,recipient_facility_id:data.recipient_facility_id,referral_reason:data.referral_reason,
      clinical_summary:data.clinical_summary||null,history_of_presenting_illness:data.history||null,
      relevant_history:data.relevant_history||null,medications:data.medications||null,allergies:data.allergies||null,
      requested_action:data.requested_action||null,urgency:data.urgency||"routine",observations:{}
    });
    setBusy(false);if(error){setNotice({kind:"error",text:error.message});return}
    setNotice({kind:"success",text:"Handoff draft created."});setSection("handoffs");setSelected(null);refresh();navigate("/handoffs/"+id);
  }

  if(location.pathname==="/receive") return <ReceivePage/>;
  if(!isSupabaseConfigured)return <ConfigScreen/>;
  if(loading)return <LoadingScreen/>;
  if(!user)return <AuthScreen/>;
  if(recovery)return <NewPassword onDone={()=>{setRecovery(false);navigate("/")}}/>;
  if(loadedFor!==user.id)return <LoadingScreen/>;
  const inviteToken=new URLSearchParams(location.hash.replace(/^#/,"")).get("invite") || new URLSearchParams(location.search).get("invite");
  if(inviteToken)return <InviteAcceptScreen token={inviteToken}/>;
  if(!facility)return <FacilitySetup onCreate={createFacility} busy={busy} email={user.email??""} onSignOut={signOut}/>;

  const nav=[
    {id:"overview",label:"Overview",icon:LayoutDashboard},
    {id:"received",label:"Received",icon:ArrowDownLeft,count:counts.pending},
    {id:"sent",label:"Sent",icon:ArrowUpRight},
    {id:"handoffs",label:"All handoffs",icon:ClipboardList},
    {id:"patients",label:"Patients",icon:Users},
  ];
  const pathId=location.pathname.startsWith("/handoffs/")?location.pathname.split("/")[2]:null;
  const currentHandoff=pathId?handoffs.find(h=>h.id===pathId):selected;
  return <div className="app-shell flex min-h-screen bg-canvas">
    <aside className="sidebar hidden md:flex flex-col px-4 py-5">
      <Brand/>
      <div className="mt-9 px-2 text-[10px] font-bold uppercase tracking-[.16em] text-slate-400">Workspace</div>
      <nav className="mt-3 space-y-1">
        {nav.map(n=><button key={n.id} className={`nav-item ${section===n.id&&!pathId?"active":""}`} onClick={()=>{setSection(n.id);navigate(n.id==="overview"?"/":"/"+n.id);setSelected(null)}}><n.icon size={18}/><span className="flex-1">{n.label}</span>{n.count? <span className="rounded-full bg-white px-2 py-0.5 text-[11px]">{n.count}</span>:null}</button>)}
      </nav>
      <div className="mt-8 px-2 text-[10px] font-bold uppercase tracking-[.16em] text-slate-400">Workspace tools</div>
      <nav className="mt-3 space-y-1">
        <button className="nav-item" onClick={()=>setNotice({kind:"success",text:"Follow-up tracking is being added in the next phase."})}><Activity size={18}/>Follow-ups</button>
        <button className="nav-item" onClick={()=>{setSection("facility");navigate("/facility")}}><Building2 size={18}/>Facility & access</button>
      </nav>
      <div className="mt-auto">
        <div className="rounded-2xl bg-brand-50 p-3">
          <div className="flex items-center gap-2 text-brand-700"><ShieldCheck size={16}/><span className="text-xs font-bold">Private workspace</span></div>
          <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">Access is restricted by facility membership and row-level security.</p>
        </div>
        <button onClick={signOut} className="nav-item mt-4"><LogOut size={18}/>Sign out</button>
      </div>
    </aside>
    <div className="main-area flex min-h-screen flex-col">
      <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-slate-200 bg-white px-4 py-3 md:hidden"><Brand compact/><div className="min-w-0 flex-1"><p className="text-sm font-bold">Handrail</p><p className="truncate text-xs text-slate-500">{facility.name}</p></div><span className={`rounded-full px-3 py-1 text-xs font-semibold ${online&&!pendingSync?"bg-emerald-50 text-emerald-700":"bg-amber-50 text-amber-700"}`}>{!online?"Offline":pendingSync?`${pendingSync} queued`:"Online"}</span><button aria-label="Facility and settings" className="px-2 text-xl" onClick={()=>navigate("/facility")}>⋮</button></header>
      <header className="!hidden md:!flex topbar sticky top-0 z-20 flex items-center justify-between border-b border-slate-200/80 bg-[#f4f6fa]/90 px-8 py-4 backdrop-blur-xl">
        <div className="flex items-center gap-3">
          <div className="md:hidden"><Brand compact/></div>
          <div className="hidden md:block"><p className="text-xs font-semibold text-slate-400">Facility workspace</p><div className="relative mt-0.5"><button onClick={()=>setShowFacilityMenu(!showFacilityMenu)} className="flex items-center gap-2 text-sm font-bold text-ink">{facility.name}<ChevronDown size={14}/></button>{showFacilityMenu&&<div className="absolute left-0 top-8 z-30 w-64 rounded-xl border bg-white p-2 shadow-soft">{facilities.map(f=><button key={f.id} onClick={()=>{setFacility(f);setShowFacilityMenu(false)}} className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-slate-50">{f.name}</button>)}</div>}</div></div>
        </div>
        <div className="flex items-center gap-3">
          <div className="hidden items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-2 text-xs text-slate-500 sm:flex"><span className={`h-2 w-2 rounded-full ${online?"bg-mint":"bg-red-500"}`}/>{user.email}</div><div className={`rounded-full px-3 py-2 text-[11px] font-bold ${online?"bg-emerald-50 text-emerald-700":"bg-red-50 text-red-700"}`}>{online?"Online":"Offline"}{pendingSync>0?` · ${pendingSync} pending`: ""}</div>
          <button className="rounded-xl border border-slate-200 bg-white p-2.5 text-slate-500" title="Facility settings" onClick={()=>{setSection("facility");navigate("/facility")}}><Settings size={17}/></button><button className="relative rounded-xl border border-slate-200 bg-white p-2.5 text-slate-500" onClick={()=>setNotice({kind:"success",text:"You're all caught up."})}><Bell size={17}/></button>
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-100 text-xs font-bold text-brand-700">{initials(facility.name)}</div>
        </div>
      </header>
      <main className="main-content mx-auto w-full max-w-[1440px] flex-1 px-8 py-7">
        {notice&&<div className={`mb-5 flex items-center gap-2 rounded-xl border px-4 py-3 text-sm ${notice.kind==="error"?"border-red-200 bg-red-50 text-red-700":"border-emerald-200 bg-emerald-50 text-emerald-800"}`}><span className="flex-1">{notice.text}</span><button onClick={()=>setNotice(null)}><X size={16}/></button></div>}
        {pathId&&currentHandoff?<Progress status={currentHandoff.status}/>:null}
        {pathId&&currentHandoff?<HandoffDetail handoff={currentHandoff} facility={facility} online={online} onBack={()=>navigate("/handoffs")} onNotice={setNotice} onRefresh={refresh}/>:null}
        {!pathId&&section==="overview"?<Overview facility={facility} counts={counts} handoffs={handoffs} onNavigate={s=>{setSection(s);navigate("/"+(s==="overview"?"":s))}} onSelect={h=>navigate("/handoffs/"+h.id)}/>:null}
        {!pathId&&["received","sent","handoffs"].includes(section)?<HandoffList section={section} facility={facility} handoffs={filtered} search={search} setSearch={setSearch} onSelect={h=>navigate("/handoffs/"+h.id)} onNew={()=>navigate("/new-handoff")}/>:null}
        {location.pathname==="/follow-ups"?<FollowUps handoffs={handoffs} facilityId={facility.id}/>:null}
        {!pathId&&section==="patients"?<PatientList patients={patients} onCreate={createPatient} busy={busy}/>:null}
        {!pathId&&section==="facility"?<FacilityAdmin facility={facility} userId={user.id} onNotice={setNotice}/>:null}
        {location.pathname==="/new-handoff"?<NewHandoff patients={patients} currentFacility={facility} onCreate={createHandoff} busy={busy}/>:null}
        {pathId&&!currentHandoff?<div className="panel p-8 text-center"><p className="font-semibold">Handoff not found in this workspace.</p><button className="btn-secondary mt-4" onClick={()=>navigate("/handoffs")}>Back to handoffs</button></div>:null}
      </main>
      <nav className="mobile-nav fixed bottom-0 left-0 right-0 z-30 justify-around border-t border-slate-200 bg-white px-2 pb-[max(10px,env(safe-area-inset-bottom))] pt-2">
        {([["/","Home",LayoutDashboard],["/handoffs","Handoffs",ArrowLeftRight],["/receive","Scan",QrCode],["/follow-ups","Follow-ups",CalendarCheck]] as const).map(([to,label,Icon])=>{const on=to==="/"?location.pathname==="/":to==="/handoffs"?/^\/(handoffs|sent|received)/.test(location.pathname):location.pathname===to;return <Link key={to} to={to} className={`flex flex-col items-center gap-1 text-[11px] font-semibold ${on?"text-brand-600":"text-slate-500"}`}><span className={`rounded-full px-5 py-1 ${on?"bg-brand-100":""}`}><Icon size={19}/></span>{label}</Link>})}
      </nav>
    </div>
  </div>;
}


function InviteAcceptScreen({token}:{token:string}){
 const [busy,setBusy]=useState(false);const [error,setError]=useState("");const [done,setDone]=useState(false);
 async function accept(){if(!supabase)return;setBusy(true);setError("");const {error}=await supabase.rpc("accept_facility_invite",{invite_token:token});setBusy(false);if(error){setError(error.message);return}setDone(true);window.location.replace(window.location.origin);}
 return <div className="flex min-h-screen items-center justify-center bg-[#eef3f9] p-4"><div className="panel w-full max-w-md p-7"><Brand/><h1 className="mt-7 text-2xl font-extrabold">Join a facility workspace</h1><p className="mt-2 text-sm leading-6 text-slate-500">This invitation is single-use, expires after seven days, and only works for the email address it was created for. Make sure you are signed in with that email.</p>{error&&<div className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</div>}<button className="btn-primary mt-6 w-full" onClick={accept} disabled={busy||done}>{busy?"Verifying invitation…":done?"Accepted":"Accept invitation"}</button><p className="mt-4 text-xs text-slate-400">Facility membership grants workspace access; it does not independently verify professional licensure.</p></div></div>
}
function Progress({status}:{status:string}){const at=status==="acknowledged"||status==="closed"?3:status==="received"?2:status==="dispatched"||status==="in_transit"?1:0;return <ol className="mb-4 grid grid-cols-4 text-center text-[11px] font-semibold">{["Created","Dispatched","Received","Acknowledged"].map((l,n)=><li key={l} className={n<=at?"text-emerald-700":"text-slate-400"}><span className={`mx-auto mb-1 flex h-6 w-6 items-center justify-center rounded-full border-2 ${n<=at?"border-emerald-600 bg-emerald-600 text-white":"border-slate-300"}`}>{n<=at?"✓":""}</span>{l}</li>)}</ol>}
function FollowUps({handoffs,facilityId}:{handoffs:Handoff[];facilityId:string}){
 const [rows,setRows]=useState<any[]|null>(null);const [error,setError]=useState("");
 const ids=handoffs.map(h=>h.id).join(",");
 useEffect(()=>{if(!supabase)return;if(!ids){setRows([]);return}
  supabase.from("handoff_followups").select("id,handoff_id,facility_id,event_type,message,created_at").in("handoff_id",ids.split(",")).order("created_at",{ascending:false}).limit(50).then(({data,error})=>{if(error)setError(error.message);else setRows(data??[])})},[ids]);
 return <div className="mx-auto max-w-2xl space-y-3"><h1 className="text-2xl font-extrabold">Follow-ups</h1>
  {error?<p className="text-sm text-red-700">{error}</p>:!rows?<p>Loading…</p>:!rows.length?<p className="text-sm text-slate-500">No follow-ups yet.</p>:rows.map(r=>{const p=handoffs.find(h=>h.id===r.handoff_id)?.patient;return <div key={r.id} className="panel p-4"><p className="text-xs font-semibold uppercase text-slate-500">{r.event_type.replaceAll("_"," ")}</p><b>{p?p.given_name+" "+p.family_name:"Patient record"}</b><p className="text-xs text-slate-500">{r.facility_id===facilityId?"From your facility":"From the other facility"} · {new Date(r.created_at).toLocaleString()}</p><p className="my-3 text-sm">{r.message}</p><Link className="btn-secondary inline-block" to={"/handoffs/"+r.handoff_id}>View referral</Link></div>})}</div>
}
function Brand({compact=false}:{compact?:boolean}){return <div className="flex items-center gap-3"><div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-500 text-white shadow-sm"><HeartPulse size={22}/></div>{!compact&&<div><div className="display text-[20px] font-extrabold leading-none text-ink">Handrail</div><div className="mt-1 text-[10px] font-semibold tracking-[.11em] text-slate-400">CARE, CONNECTED</div></div>}</div>}
function LoadingScreen(){return <div className="flex min-h-screen items-center justify-center"><div className="text-center"><div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-brand-100 border-t-brand-500"/><p className="mt-4 text-sm text-slate-500">Preparing your workspace…</p></div></div>}
function ConfigScreen(){return <div className="flex min-h-screen items-center justify-center p-5"><div className="panel w-full max-w-lg p-8"><Brand/><h1 className="mt-8 text-2xl font-extrabold">Connect Handrail</h1><p className="mt-2 text-sm leading-6 text-slate-500">Add the Supabase project URL and publishable key to your deployment environment to activate authentication and data access.</p><div className="mt-5 rounded-xl bg-slate-50 p-4 font-mono text-xs leading-6 text-slate-600">VITE_SUPABASE_URL<br/>VITE_SUPABASE_PUBLISHABLE_KEY</div><p className="mt-4 text-xs text-slate-400">Never add a Supabase secret or service-role key to browser environment variables.</p></div></div>}
function AuthScreen(){
 const navigate=useNavigate();
 const [mode,setMode]=useState<"signin"|"signup"|"join">("signin");const [email,setEmail]=useState("");const [password,setPassword]=useState("");const [name,setName]=useState("");const [code,setCode]=useState("");const [msg,setMsg]=useState("");const [busy,setBusy]=useState(false);
 const up=mode!=="signin";
 async function submit(e:FormEvent){e.preventDefault();if(!supabase)return;setBusy(true);setMsg("");
  const target=mode==="join"?"/#invite="+encodeURIComponent(code.trim()):"/";
  navigate(target,{replace:true});
  const r=up?await supabase.auth.signUp({email,password,options:{data:{full_name:name},emailRedirectTo:window.location.origin+target}}):await supabase.auth.signInWithPassword({email,password});
  setBusy(false);
  if(r.error)setMsg(r.error.message);else if(up&&!r.data.session)setMsg("Check your email to confirm your account, then sign in.")}
 async function forgot(){if(!supabase)return;if(!email){setMsg("Enter your work email first.");return}const {error}=await supabase.auth.resetPasswordForEmail(email,{redirectTo:window.location.origin});setMsg(error?error.message:"Check your email for a reset link.")}
 const card="block w-full rounded-xl border border-slate-200 p-4 text-left";
 return <div className="min-h-screen bg-white"><div className="mx-auto max-w-md"><div className="border-b border-slate-200 px-5 py-4"><Brand/></div><div className="px-5 py-6">
  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Staff portal</p><h1 className="mt-1 text-2xl font-extrabold">{mode==="signin"?"Sign in to your facility":mode==="join"?"Join your facility":"Create your account"}</h1><p className="mt-2 text-sm text-slate-500">Access your clinical handoffs, referrals, and coordination tools.</p>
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
   <button className={card} onClick={()=>setMode("signup")}><b className="text-sm">Create new facility workspace</b><span className="block text-xs text-slate-500">Register an independent clinic or hospital unit</span></button></div>
 </div></div></div>
}
function NewPassword({onDone}:{onDone:()=>void}){
 const [password,setPassword]=useState("");const [msg,setMsg]=useState("");
 return <form className="mx-auto max-w-md space-y-4 p-6" onSubmit={async e=>{e.preventDefault();const {error}=await supabase!.auth.updateUser({password});if(error)setMsg(error.message);else onDone()}}><h1 className="text-2xl font-extrabold">Set a new password</h1><input className="field" type="password" required minLength={8} value={password} onChange={e=>setPassword(e.target.value)}/><p>{msg}</p><button className="btn-primary w-full">Save password</button></form>
}
function FacilitySetup({onCreate,busy,email,onSignOut}:{onCreate:(d:any)=>void;busy:boolean;email:string;onSignOut:()=>void}){
 const [name,setName]=useState("");const [type,setType]=useState("clinic");const [city,setCity]=useState("");const [state,setState]=useState("");const [address,setAddress]=useState("");const [phone,setPhone]=useState("");
 return <div className="flex min-h-screen items-center justify-center bg-[#eef3f9] p-4"><div className="panel w-full max-w-xl p-7 sm:p-9"><Brand/><div className="mt-8"><p className="text-xs font-bold uppercase tracking-[.15em] text-brand-600">Workspace setup</p><h1 className="mt-2 text-3xl font-extrabold">Create your facility</h1><p className="mt-2 text-sm leading-6 text-slate-500">This creates a private workspace and makes you its owner. You can add team members later.</p><div className="mt-5 rounded-xl bg-brand-50 px-4 py-3 text-xs text-brand-700">{email}</div></div><form className="mt-6 space-y-4" onSubmit={e=>{e.preventDefault();onCreate({name,type,city,state,address,phone})}}><div><label className="label">Facility name *</label><input className="field" required value={name} onChange={e=>setName(e.target.value)} placeholder="e.g. Riverside Medical Centre"/></div><div><label className="label">Facility type</label><select className="field" value={type} onChange={e=>setType(e.target.value)}><option value="clinic">Clinic</option><option value="hospital">Hospital</option><option value="diagnostic_centre">Diagnostic centre</option><option value="specialist_centre">Specialist centre</option><option value="other">Other</option></select></div><div className="grid grid-cols-2 gap-3"><div><label className="label">City</label><input className="field" value={city} onChange={e=>setCity(e.target.value)} placeholder="City"/></div><div><label className="label">State</label><input className="field" value={state} onChange={e=>setState(e.target.value)} placeholder="State"/></div></div><div><label className="label">Address</label><input className="field" value={address} onChange={e=>setAddress(e.target.value)} placeholder="Street address"/></div><div><label className="label">Facility phone</label><input className="field" value={phone} onChange={e=>setPhone(e.target.value)} placeholder="Optional"/></div><button className="btn-primary w-full" disabled={busy}>{busy?"Creating workspace…":"Create facility workspace"}</button></form><button onClick={onSignOut} className="mt-4 w-full text-center text-xs font-semibold text-slate-400">Sign out</button></div></div>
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
function Metric({icon:Icon,label,value,hint,tone}:{icon:any;label:string;value:number;hint:string;tone:string}){const styles:any={blue:"bg-brand-50 text-brand-600",mint:"bg-emerald-50 text-emerald-700",green:"bg-teal-50 text-teal-700",amber:"bg-amber-50 text-amber-700"};return <div className="panel p-5"><div className="flex items-center justify-between"><span className="text-xs font-semibold text-slate-500">{label}</span><span className={`rounded-xl p-2.5 ${styles[tone]}`}><Icon size={18}/></span></div><div className="mt-4 text-3xl font-extrabold text-ink">{value}</div><p className="mt-1 text-[11px] text-slate-400">{hint}</p></div>}
function ActionCard({icon:Icon,title,text,onClick}:{icon:any;title:string;text:string;onClick?:()=>void}){return <button disabled={!onClick} onClick={onClick} className="flex w-full items-start gap-3 rounded-xl border border-slate-100 p-3.5 text-left transition hover:border-brand-100 hover:bg-brand-50/50 disabled:cursor-default"><span className="rounded-lg bg-slate-100 p-2 text-slate-600"><Icon size={17}/></span><span className="min-w-0 flex-1"><span className="block text-sm font-bold text-ink">{title}</span><span className="mt-1 block text-xs leading-5 text-slate-500">{text}</span></span>{onClick&&<ArrowRight size={15} className="mt-1 text-slate-400"/>}</button>}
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
 {open&&<form onSubmit={e=>{e.preventDefault();onCreate(form);setOpen(false);setForm({given_name:"",family_name:"",date_of_birth:"",sex:"",local_reference:"",phone:""})}} className="panel mb-5 p-5"><h2 className="font-bold">New patient record</h2><p className="mt-1 text-xs text-slate-400">Use synthetic records in demo environments.</p><div className="mt-4 grid gap-3 sm:grid-cols-2">{([["given_name","Given name"],["family_name","Family name"],["local_reference","Local reference"],["phone","Phone"]] as const).map(([k,l])=><div key={k}><label className="label">{l}{k.includes("name")?" *":""}</label><input className="field" required={k.includes("name")} value={form[k]} onChange={e=>setForm({...form,[k]:e.target.value})}/></div>)}<div><label className="label">Date of birth</label><input className="field" type="date" value={form.date_of_birth} onChange={e=>setForm({...form,date_of_birth:e.target.value})}/></div><div><label className="label">Sex (optional)</label><select className="field" value={form.sex} onChange={e=>setForm({...form,sex:e.target.value})}><option value="">Not recorded</option><option value="female">Female</option><option value="male">Male</option><option value="intersex">Intersex</option><option value="unknown">Unknown</option></select></div></div><div className="mt-4 flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={()=>setOpen(false)}>Cancel</button><button className="btn-primary" disabled={busy}>Save patient</button></div></form>}
 <div className="panel p-4 sm:p-5"><div className="relative"><Search className="absolute left-3 top-3 text-slate-400" size={17}/><input className="field pl-10" value={q} onChange={e=>setQ(e.target.value)} placeholder="Find a patient…"/></div>{shown.length?<div className="mt-4 divide-y divide-slate-100">{shown.map(p=><div key={p.id} className="flex items-center gap-3 py-3"><div className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-50 text-xs font-bold text-brand-600">{initials(p.given_name+" "+p.family_name)}</div><div className="flex-1"><div className="text-sm font-bold">{p.given_name} {p.family_name}</div><div className="mt-1 text-xs text-slate-400">{p.local_reference||"No local reference"} · DOB {fmtDate(p.date_of_birth)}</div></div><span className="text-[10px] font-semibold text-slate-400">Facility record</span></div>)}</div>:<EmptyState title="No patient records" text="Add a patient before creating a referral handoff."/>}</div></>
}
function NewHandoff({patients,currentFacility,onCreate,busy}:{patients:Patient[];currentFacility:Facility;onCreate:(d:Record<string,string>)=>void;busy:boolean}){
 const [destinations,setDestinations]=useState<Facility[]>([]);
 const [directoryQuery,setDirectoryQuery]=useState("");
 const [directoryCity,setDirectoryCity]=useState("");
 const [directoryState,setDirectoryState]=useState("");
 const [searching,setSearching]=useState(false);
 const [searched,setSearched]=useState(false);
 const [directoryError,setDirectoryError]=useState("");
 const [unverifiedCount,setUnverifiedCount]=useState(0);
 const [showRequest,setShowRequest]=useState(false);
 const [requestBusy,setRequestBusy]=useState(false);
 const [requestNotice,setRequestNotice]=useState("");
 const [verificationRequestId,setVerificationRequestId]=useState("");
 const [verificationStatus,setVerificationStatus]=useState("");
 const [verificationBusy,setVerificationBusy]=useState(false);
 const [requestForm,setRequestForm]=useState({name:"",type:"clinic",city:"",state:"",address:"",phone:"",notes:""});
 const [form,setForm]=useState({patient_id:"",recipient_facility_id:"",referral_reason:"",clinical_summary:"",history:"",relevant_history:"",medications:"",allergies:"",requested_action:"",urgency:"routine"});
 async function searchDirectory(){
  if(!supabase)return;
  if(directoryQuery.trim().length<2){setDirectoryError("Enter at least two characters to search.");return}
  setSearching(true);setDirectoryError("");
  const {data,error}=await supabase.rpc("search_facility_directory",{
   search_text:directoryQuery.trim(),search_city:directoryCity.trim()||null,search_state:directoryState.trim()||null
  });
  setSearching(false);setSearched(true);
  if(error){setDirectoryError(error.message);setDestinations([]);setUnverifiedCount(0);return}
  const matches=((data??[]) as Facility[]).filter(f=>f.id!==currentFacility.id);
  setDestinations(matches.filter(f=>f.verification_status==="verified"));
  setUnverifiedCount(matches.filter(f=>f.verification_status!=="verified").length);
 }
 async function runFacilityVerification(requestId:string){
  if(!supabase||!requestId)return;
  setVerificationBusy(true);
  const {data,error}=await supabase.functions.invoke("verify-facility-directory-request",{body:{request_id:requestId}});
  setVerificationBusy(false);
  if(error){setVerificationStatus("registry_unavailable");setRequestNotice("Request saved. NHFR verification could not run yet; the facility remains unavailable for referrals. You can retry this check later.");return}
  const status=String(data?.registry_status??"registry_unavailable");
  setVerificationStatus(status);
  const messages:Record<string,string>={
   awaiting_credentials:"Request saved. NHFR API access is pending; the facility remains unavailable for referrals. Retry the check after the NHFR key is configured.",
   matched:"NHFR matched this facility. Its directory entry has been created; receiving staff must still be authorized in Handrail before accessing referrals.",
   needs_review:"Public facility records were found or the official registry result needs review. This is discovery evidence, not proof of licensing or current operation. The facility remains unavailable for referrals until an authorized administrator reviews it.",
   no_match:"No exact NHFR match or public-data candidate was found. The request remains saved and unverified.",
   registry_unavailable:"NHFR and the public fallback sources could not be reached. The request is saved and can be retried."
  };
  const candidates=Array.isArray(data?.candidates)?data.candidates:[];
  const candidateSummary=candidates.slice(0,5).map((item:any)=>`${item.name??"Unnamed facility"} — ${item.city??"locality unknown"}, ${item.state??"state unknown"} (${item.source??"public source"}, ${item.score??"?"}% match)`).join("; ");
  setRequestNotice(candidateSummary?`${messages[status]??"Public candidates need review."} Candidates: ${candidateSummary}`:messages[status]??"Request saved. Verification is pending; the facility remains unavailable for referrals.");
 }
 async function requestUnlistedFacility(){
  if([requestForm.name,requestForm.city,requestForm.state].some(value=>value.trim().length<2)){setRequestNotice("Enter the facility name, city and state.");return}
  if(!supabase)return;
  setRequestBusy(true);setRequestNotice("");
  const {data:requestId,error}=await supabase.rpc("request_facility_directory_listing",{
   requesting_facility_id:currentFacility.id,facility_name:requestForm.name,facility_type:requestForm.type,
   facility_city:requestForm.city,facility_state:requestForm.state,facility_address:requestForm.address||null,
   facility_phone:requestForm.phone||null,request_notes:requestForm.notes||null
  });
  setRequestBusy(false);
  if(error){setRequestNotice(error.message);return}
  setVerificationRequestId(String(requestId));
  setRequestForm({name:"",type:"clinic",city:"",state:"",address:"",phone:"",notes:""});
  setShowRequest(false);
  await runFacilityVerification(String(requestId));
 }
 const [step,setStep]=useState(0);
 const set=(k:keyof typeof form,v:string)=>setForm({...form,[k]:v});
 const patient=patients.find(p=>p.id===form.patient_id);
 const area=(k:keyof typeof form,label:string,required=false)=><label className="block"><span className="label">{label}</span><textarea className="field min-h-[72px]" required={required} value={form[k]} onChange={e=>set(k,e.target.value)}/></label>;
 return <div className="mx-auto max-w-md">
  <div className="flex items-center gap-3"><button type="button" aria-label="Back" onClick={()=>step?setStep(0):history.back()} className="text-xl">←</button><h1 className="text-xl font-extrabold">New Handoff</h1></div>
  <p className="label mt-4">{step?"Step 3 of 7 · Clinical info":"Step 1 & 2 of 7 · Patient & destination"}</p>
  <div className="mb-4 mt-2 grid grid-cols-7 gap-1">{[0,1,2,3,4,5,6].map(n=><i key={n} className={`h-1.5 rounded-full ${n<(step?3:2)?"bg-brand-500":"bg-slate-200"}`}/>)}</div>
  <form className="space-y-4" onSubmit={e=>{e.preventDefault();step?onCreate(form):setStep(1)}}>
  {step===0?<>
   <label className="block"><span className="label">Patient</span><select className="field" required value={form.patient_id} onChange={e=>set("patient_id",e.target.value)}><option value="">Select patient</option>{patients.map(p=><option key={p.id} value={p.id}>{p.given_name} {p.family_name}</option>)}</select></label>
   <Link to="/patients" className="block text-sm font-semibold text-brand-600">+ Add a new patient</Link>
   <label className="block"><span className="label">Find receiving facility</span><span className="flex gap-2"><input className="field" value={directoryQuery} onChange={e=>setDirectoryQuery(e.target.value)} placeholder="Name, city or state"/><button type="button" className="btn-secondary" onClick={searchDirectory} disabled={searching}>{searching?"…":"Search"}</button></span></label>
   {directoryError&&<p className="text-xs text-red-700">{directoryError}</p>}
   {searched&&!destinations.length&&<p className="text-xs text-amber-700">No verified receiving facility matched your search.{unverifiedCount ? " "+unverifiedCount+" matching listing(s) are not yet verified." : ""}</p>}
   <label className="block"><span className="label">Receiving facility <span className="font-normal text-slate-400">· verified destinations only</span></span><select className="field" required value={form.recipient_facility_id} onChange={e=>set("recipient_facility_id",e.target.value)}><option value="">Select a verified facility</option>{destinations.map(f=><option key={f.id} value={f.id}>{f.name}{f.city?", "+f.city:""}</option>)}</select></label>
   <div className="rounded-xl border border-slate-200 p-3">
    <div className="flex items-center justify-between gap-3"><div><p className="text-sm font-bold">Facility not listed?</p><p className="mt-1 text-xs leading-5 text-slate-500">Submit its details for directory review. It cannot receive referrals until verified.</p></div><button type="button" className="btn-secondary shrink-0" onClick={()=>setShowRequest(v=>!v)}>{showRequest?"Close":"Request listing"}</button></div>
    {requestNotice&&<div className="mt-3 rounded-lg bg-slate-50 p-3"><p className="text-xs leading-5 text-slate-700">{requestNotice}</p>{verificationRequestId&&verificationStatus!=="matched"&&<button type="button" className="mt-2 text-xs font-semibold text-brand-700 underline" disabled={verificationBusy} onClick={()=>runFacilityVerification(verificationRequestId)}>{verificationBusy?"Checking NHFR…":"Retry NHFR verification"}</button>}</div>}
    {showRequest&&<div className="mt-4 space-y-3 border-t border-slate-100 pt-4">
     <label className="block"><span className="label">Facility name *</span><input className="field" required minLength={2} maxLength={180} value={requestForm.name} onChange={e=>setRequestForm({...requestForm,name:e.target.value})} placeholder="Registered facility name"/></label>
     <label className="block"><span className="label">Facility type *</span><select className="field" value={requestForm.type} onChange={e=>setRequestForm({...requestForm,type:e.target.value})}><option value="clinic">Clinic</option><option value="hospital">Hospital</option><option value="diagnostic_centre">Diagnostic centre</option><option value="specialist_centre">Specialist centre</option><option value="other">Other</option></select></label>
     <div className="grid grid-cols-2 gap-2"><label><span className="label">City *</span><input className="field" required minLength={2} value={requestForm.city} onChange={e=>setRequestForm({...requestForm,city:e.target.value})}/></label><label><span className="label">State / region *</span><input className="field" required minLength={2} value={requestForm.state} onChange={e=>setRequestForm({...requestForm,state:e.target.value})}/></label></div>
     <label className="block"><span className="label">Street address</span><input className="field" value={requestForm.address} onChange={e=>setRequestForm({...requestForm,address:e.target.value})}/></label>
     <label className="block"><span className="label">Facility phone</span><input className="field" value={requestForm.phone} onChange={e=>setRequestForm({...requestForm,phone:e.target.value})}/></label>
     <label className="block"><span className="label">Additional verification information</span><textarea className="field min-h-[64px]" maxLength={1000} value={requestForm.notes} onChange={e=>setRequestForm({...requestForm,notes:e.target.value})} placeholder="Optional details to help verify the facility"/></label>
     <button type="button" onClick={requestUnlistedFacility} className="btn-primary w-full" disabled={requestBusy}>{requestBusy?"Submitting request…":"Submit for directory review"}</button>
    </div>}
   </div>
  </>:<>
   {patient&&<div className="panel p-4 text-sm">Patient: <b>{patient.given_name} {patient.family_name}</b><span className="block text-xs text-slate-500">DOB: {patient.date_of_birth??"not recorded"} · ID: {patient.local_reference??"none"}</span></div>}
   {area("referral_reason","Reason for referral",true)}{area("allergies","Allergies")}{area("medications","Current medications")}{area("clinical_summary","Clinical notes & vitals")}{area("history","History of presenting illness")}{area("relevant_history","Relevant medical history")}{area("requested_action","Requested action")}
   <label className="block"><span className="label">Urgency</span><select className="field" value={form.urgency} onChange={e=>set("urgency",e.target.value)}>{["routine","soon","urgent","emergency"].map(u=><option key={u}>{u}</option>)}</select></label>
  </>}
  <div className="grid grid-cols-2 gap-3 border-t border-slate-200 pt-4">{step?<button type="button" className="btn-secondary" onClick={()=>setStep(0)}>Back</button>:<Link to="/handoffs" className="btn-secondary text-center">Cancel</Link>}<button className="btn-primary" disabled={busy}>{busy?"Saving…":step?"Save & Next":"Save & Continue"}</button></div>
  </form></div>
}
function SectionTitle({number,title,text}:{number:string;title:string;text:string}){return <div className="flex items-start gap-3"><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-xs font-extrabold text-brand-600">{number}</span><div><h2 className="font-extrabold text-ink">{title}</h2><p className="mt-1 text-xs leading-5 text-slate-400">{text}</p></div></div>}
function HandoffDetail({handoff:h,facility,online,onBack,onNotice,onRefresh}:{handoff:Handoff;facility:Facility;online:boolean;onBack:()=>void;onNotice:(n:{kind:"error"|"success";text:string})=>void;onRefresh:()=>void}){
 const [tab,setTab]=useState("summary");
 const [version,setVersion]=useState<HandoffVersion|null>(null);const [documents,setDocuments]=useState<DocumentRow[]>([]);const [busy,setBusy]=useState(false);const [note,setNote]=useState("");const [history,setHistory]=useState<HandoffVersion[]>([]);const [revisionReason,setRevisionReason]=useState("");
 const isSender=h.sender_facility_id===facility.id;
 useEffect(()=>{let alive=true;(async()=>{if(!supabase)return;const {data,error}=await supabase.from("handoff_versions").select("*").eq("handoff_id",h.id).order("version_number",{ascending:false});if(error){onNotice({kind:"error",text:error.message});return}if(!alive)return;setHistory((data??[]) as HandoffVersion[]);const current=(data??[]).find((v:any)=>v.version_number===h.current_version)??data?.[0];setVersion((current??null) as HandoffVersion|null);if(current){const {data:docs}=await supabase.from("documents").select("*").eq("handoff_version_id",current.id).order("created_at");if(alive)setDocuments((docs??[]) as DocumentRow[])}})();return()=>{alive=false}},[h.id,h.current_version]);
 async function createRevision(){
  if(!supabase)return;
  setBusy(true);
  const {data,error}=await supabase.rpc("create_handoff_revision",{target_handoff:h.id,revision_reason:revisionReason.trim()});
  setBusy(false);
  if(error){onNotice({kind:"error",text:error.message});return}
  setRevisionReason("");
  onNotice({kind:"success",text:"A new draft version was created. Previous versions and receipt history remain preserved; active online transfers for the old version were revoked."});
  onRefresh();
 }
 async function approve(){
  if(!supabase||!version)return;
  setBusy(true);
  const {error}=await supabase.rpc("approve_handoff_version",{target_handoff:h.id,target_version:version.version_number});
  setBusy(false);
  if(error){onNotice({kind:"error",text:error.message});return}
  const {data}=await supabase.from("handoff_versions").select("*").eq("id",version.id).single();
  if(data)setVersion(data as HandoffVersion);
  onNotice({kind:"success",text:"Current handoff version marked as reviewed by your facility account."});
  onRefresh();
 }
 async function dispatch(){
  if(!supabase||!version)return;
  if(!version.reviewed_at){onNotice({kind:"error",text:"A clinician must approve this version before dispatch."});return}
  setBusy(true);const {error}=await supabase.rpc("dispatch_handoff",{target_handoff:h.id});setBusy(false);
  if(error)onNotice({kind:"error",text:error.message});else{onNotice({kind:"success",text:"Handoff dispatched."});onRefresh()}
 }
 async function acknowledge(){
  if(!supabase||!version)return;
  setBusy(true);
  try{
    const {data:{session}}=await supabase.auth.getSession();
    if(!session?.user)throw new Error("Sign in again before syncing this acknowledgement.");
    const queued=await queueAcknowledgement(h.id,version.version_number,session.user.id);
    notifySyncQueueChanged();
    if(!online){
      setBusy(false);
      onNotice({kind:"success",text:"Receipt acknowledgement saved on this device. It is not yet recorded by the receiving server; it will sync when online. Any note was not saved offline."});
      return;
    }
    const {error}=await supabase.rpc("acknowledge_handoff_synced",{
      target_handoff:h.id,
      target_version:version.version_number,
      client_event_id:queued.eventId,
      acknowledgement_note:note||null
    });
    setBusy(false);
    if(error){
      const status=(error as {status?:number}).status;
      if(status&&status>=400&&status<500&&status!==401&&status!==403){
        await removePendingAcknowledgement(queued.eventId);
        notifySyncQueueChanged();
        onNotice({kind:"error",text:error.message});
      }else{
        onNotice({kind:"success",text:"Connection interrupted. The acknowledgement is queued on this device and will retry. It is not yet confirmed by the server."});
      }
      return;
    }
    await removePendingAcknowledgement(queued.eventId);
    notifySyncQueueChanged();
    onNotice({kind:"success",text:"Receipt acknowledged for version "+version.version_number+"."});
    onRefresh();
  }catch(error){
    setBusy(false);
    onNotice({kind:"error",text:error instanceof Error?error.message:"Could not save the offline acknowledgement."});
  }
 }
 async function upload(file:File){if(!supabase||!version)return;if(file.size>15*1024*1024){onNotice({kind:"error",text:"Files must be 15 MB or smaller."});return}setBusy(true);const ext=file.name.split(".").pop()?.toLowerCase()||"file";const path=`${h.id}/v${version.version_number}/${crypto.randomUUID()}.${ext}`;const {error:uploadError}=await supabase.storage.from("handoff-documents").upload(path,file,{contentType:file.type||"application/octet-stream",upsert:false});if(uploadError){setBusy(false);onNotice({kind:"error",text:uploadError.message});return}const {error:rowError}=await supabase.from("documents").insert({handoff_version_id:version.id,uploaded_by:(await supabase.auth.getUser()).data.user?.id,storage_path:path,file_name:file.name,mime_type:file.type||"application/octet-stream",file_size:file.size,status:"available"});setBusy(false);if(rowError){onNotice({kind:"error",text:rowError.message});return}const {data}=await supabase.from("documents").select("*").eq("handoff_version_id",version.id);setDocuments((data??[]) as DocumentRow[]);onNotice({kind:"success",text:"Document uploaded to private storage."})}
 async function download(doc:DocumentRow){const {data,error}=await supabase!.storage.from("handoff-documents").createSignedUrl(doc.storage_path,60);if(error)onNotice({kind:"error",text:error.message});else window.open(data.signedUrl,"_blank","noopener,noreferrer")}
 if(!version)return <div className="panel p-8">Loading handoff details…</div>;
 return <><button onClick={onBack} className="mb-5 text-sm font-bold text-brand-600">← Back to handoffs</button><PageHeading eyebrow="Handoff record" title={h.patient?[h.patient.given_name,h.patient.family_name].join(" "):"Referral handoff"} description={h.id} action={<Status value={h.status}/>}/>
 <div role="tablist" className="panel mb-4 grid grid-cols-4 text-center text-xs font-semibold">{[["summary","Summary"],["docs","Documents & AI"],["history","History"],["share","Share & follow-up"]].map(([id,label])=><button type="button" role="tab" aria-selected={tab===id} key={id} onClick={()=>setTab(id)} className={`border-b-2 px-1 py-3 ${tab===id?"border-brand-500 text-brand-600":"border-transparent text-slate-500"}`}>{label}</button>)}</div>
 <div className={"tabbed tab-"+tab}><div className="space-y-5"><section data-tab="summary" className="panel p-5 sm:p-6"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs text-slate-400">Version {version.version_number} · Created {fmtDate(version.created_at)}</p><h2 className="mt-1 text-xl font-extrabold">{version.referral_reason}</h2></div><span className={`status ${version.urgency==="emergency"||version.urgency==="urgent"?"status-cancelled":"status-dispatched"}`}>{version.urgency} priority</span></div><div className="mt-5 grid gap-4 sm:grid-cols-2"><Info label="From" value={h.sender?.name??"Sending facility"}/><Info label="To" value={h.recipient?.name??"Receiving facility"}/></div>{[["Clinical summary",version.clinical_summary],["History of presenting illness",version.history_of_presenting_illness],["Relevant history",version.relevant_history],["Medications",version.medications],["Allergies",version.allergies],["Requested action",version.requested_action]].map(([label,value])=><div key={label as string} className="mt-5 border-t border-slate-100 pt-4"><p className="label">{label}</p><p className="whitespace-pre-wrap text-sm leading-6 text-slate-700">{value||"Not provided"}</p></div>)}</section>
 <section data-tab="docs" className="panel p-5 sm:p-6"><div className="flex items-center justify-between"><div><h2 className="font-extrabold">Documents</h2><p className="mt-1 text-xs text-slate-400">Private files shared with the handoff participants</p></div>{isSender&&h.status==="draft"&&<label className="btn-secondary inline-flex cursor-pointer items-center gap-2"><Upload size={15}/>Upload<input type="file" className="hidden" accept=".pdf,image/png,image/jpeg,image/webp" onChange={e=>{const f=e.target.files?.[0];if(f)upload(f);e.currentTarget.value=""}}/></label>}</div>{documents.length?<div className="mt-4 space-y-2">{documents.map(d=><button key={d.id} onClick={()=>download(d)} className="flex w-full items-center gap-3 rounded-xl border border-slate-100 p-3 text-left hover:bg-slate-50"><FileText size={18} className="text-brand-600"/><span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{d.file_name}</span><span className="text-[11px] text-slate-400">{(d.file_size/1024/1024).toFixed(2)} MB · {d.mime_type}</span></span><ArrowDownLeft size={15} className="text-slate-400"/></button>)}</div>:<p className="mt-5 text-sm text-slate-400">No documents attached to this version.</p>}{documents.length&&isSender&&h.status==="draft"?<div className="mt-5 space-y-3">{documents.map(d=><ExtractionReview key={d.id} document={d} canReview={isSender&&h.status==="draft"} onNotice={onNotice} onApplied={async()=>{if(supabase&&version){const {data}=await supabase.from("handoff_versions").select("*").eq("id",version.id).single();if(data)setVersion(data as HandoffVersion)}onRefresh()}}/>)}</div>:null}</section>
 <section data-tab="history" className="panel p-5 sm:p-6"><h2 className="font-extrabold">Version history</h2><div className="mt-4 space-y-3">{history.map(v=><button key={v.id} onClick={()=>setVersion(v)} className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left ${v.id===version.id?"border-brand-200 bg-brand-50":"border-slate-100"}`}><span className="rounded-lg bg-white px-2.5 py-1 text-xs font-extrabold text-brand-600">v{v.version_number}</span><span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{v.referral_reason}</span><span className="text-[11px] text-slate-400">{fmtDate(v.created_at)}</span></span>{v.id===version.id&&<Check size={16} className="text-brand-600"/>}</button>)}</div><p className="mt-3 text-[11px] text-slate-400">Clinical versions are immutable. A later update will create a new version rather than overwrite this one.</p></section><div data-tab="share"><HandoffFollowUps handoffId={h.id} versionId={version.id} facility={facility} canWrite={!["closed","cancelled"].includes(h.status)} onNotice={onNotice}/></div></div>
 <aside className="space-y-4"><section data-tab="none" className="panel p-5"><h2 className="font-extrabold">Handoff progress</h2><div className="mt-4 space-y-3">{["draft","dispatched","in_transit","received","acknowledged"].map((s,i)=>{const order=["draft","dispatched","in_transit","received","acknowledged"];const done=order.indexOf(h.status)>=i;return <div key={s} className="flex items-center gap-3"><span className={`flex h-6 w-6 items-center justify-center rounded-full ${done?"bg-emerald-100 text-emerald-700":"bg-slate-100 text-slate-400"}`}>{done?<Check size={13}/>:<span className="text-[10px]">{i+1}</span>}</span><span className={`text-sm capitalize ${done?"font-bold text-ink":"text-slate-400"}`}>{statusLabel(s)}</span></div>})}</div></section><div data-tab="summary"><HandoffReceiptPanel handoffId={h.id} versionId={version.id} versionNumber={version.version_number}/></div>
 {isSender&&["dispatched","in_transit","received","acknowledged"].includes(h.status)?<section data-tab="history" className="panel p-5"><h2 className="font-extrabold">Create a corrected version</h2><p className="mt-2 text-xs leading-5 text-slate-500">Corrections never overwrite a dispatched version. A new draft version is created, active online transfers for the previous version are revoked, and the earlier receipt history remains attached to that version.</p><label className="label mt-4">Reason for correction *</label><textarea className="field min-h-[80px]" maxLength={1000} value={revisionReason} onChange={e=>setRevisionReason(e.target.value)} placeholder="Explain why a corrected handoff version is needed…"/><p className="mt-2 text-[10px] leading-5 text-slate-400">Supporting documents are not copied to the new version. Upload the required source files again. Offline copies already decrypted by a recipient cannot be remotely revoked.</p><button onClick={createRevision} disabled={busy||revisionReason.trim().length<5} className="btn-secondary mt-3 w-full">{busy?"Creating version…":"Create new draft version"}</button></section>:null}
 {isSender&&h.status==="draft"&&version.version_number===h.current_version?<section data-tab="summary" className="panel p-5"><h2 className="font-extrabold">Clinician review & dispatch</h2>{version.reviewed_at?<p className="mt-2 rounded-lg bg-emerald-50 p-3 text-xs leading-5 text-emerald-800">Reviewed by an authorized sending-facility account on {fmtDate(version.reviewed_at)}. You can now dispatch this exact version.</p>:<p className="mt-2 text-xs leading-5 text-slate-500">Check the patient, referral fields and every source document against the original. The approval records that your facility reviewed this packet; it is not an AI clinical decision.</p>}<button onClick={approve} disabled={busy||!!version.reviewed_at} className="btn-secondary mt-4 w-full">{busy?"Working…":version.reviewed_at?"Review recorded":"Confirm clinician review"}</button><button onClick={dispatch} disabled={busy||!version.reviewed_at} className="btn-primary mt-2 w-full">{busy?"Working…":"Dispatch handoff"}</button></section>:null}
 {!isSender&&["dispatched","in_transit","received","acknowledged"].includes(h.status)&&<section data-tab="summary" className="panel p-5"><h2 className="font-extrabold">Acknowledge receipt</h2><p className="mt-2 text-xs leading-5 text-slate-500">Acknowledgement confirms receipt of this version, not clinical acceptance or transfer of responsibility. Offline acknowledgements remain pending until the server confirms synchronization.</p><label className="label mt-4">Optional note</label><textarea className="field min-h-[70px]" value={note} onChange={e=>setNote(e.target.value)} placeholder="Receipt note…"/><button onClick={acknowledge} disabled={busy||history.some(v=>v.version_number===version.version_number&&false)} className="btn-primary mt-3 w-full">Acknowledge v{version.version_number}</button></section>}
 <div data-tab="share" className="space-y-4"><TransferPanel handoff={h} version={version} patient={h.patient} senderName={h.sender?.name??"Sending facility"} recipientName={h.recipient?.name??"Receiving facility"} canCreate={isSender}/><OnlineTransferPanel handoff={h} versionNumber={version.version_number} canCreate={isSender} onNotice={onNotice}/><FhirExportButton handoff={h} version={version} patient={h.patient} sender={h.sender??facility} recipient={h.recipient??facility} onNotice={onNotice}/><div className="rounded-xl border border-amber-100 bg-amber-50 p-4"><div className="flex items-center gap-2 text-xs font-bold text-amber-800"><AlertCircle size={15}/>Development build</div><p className="mt-2 text-[11px] leading-5 text-amber-800/80">The app shell is cached. A receipt acknowledgement can be queued only for a handoff already loaded in the active session. Patient records and documents are not cached by the app; only an explicitly generated encrypted offline bundle can be opened offline. Online QR transfer uses a separate passcode. Registered-device cryptographic trust and automatic offline receipt synchronization are not complete. Do not use this build for real patient care.</p></div></div></aside></div></>
}
function Info({label,value}:{label:string;value:string}){return <div className="rounded-xl bg-slate-50 p-3"><p className="label">{label}</p><p className="text-sm font-semibold">{value}</p></div>}
export default App;
