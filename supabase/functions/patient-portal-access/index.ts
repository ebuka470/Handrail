import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json"};
const reply=(status:number,body:Record<string,unknown>)=>new Response(JSON.stringify(body),{status,headers});
const enc=new TextEncoder();
async function hash(v:string){const d=await crypto.subtle.digest("SHA-256",enc.encode(v));return Array.from(new Uint8Array(d),x=>x.toString(16).padStart(2,"0")).join("");}
function equal(a:string,b:string){if(a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0;}
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers});
 if(req.method!=="POST")return reply(405,{error:"Method not allowed"});
 const url=Deno.env.get("SUPABASE_URL"),secret=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(!url||!secret)return reply(503,{error:"Patient portal is not configured."});
 const admin=createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false}});
 try{
  const b=await req.json(),code=String(b.referral_code||""),pin=String(b.access_pin||"");
  if(code.length<20||pin.length!==6||!/^[0-9]{6}$/.test(pin))return reply(400,{error:"Enter the referral code and six-digit PIN supplied by your care team."});
  const codeHash=await hash(code);
  const {data:access}=await admin.from("patient_portal_access").select("*").eq("referral_code_hash",codeHash).maybeSingle();
  if(!access)return reply(403,{error:"The referral code or PIN is not valid."});
  if(access.revoked_at||Date.now()>Date.parse(access.expires_at))return reply(410,{error:"This patient access has expired or been revoked. Contact your care team."});
  if(access.locked_until&&Date.now()<Date.parse(access.locked_until))return reply(429,{error:"Too many attempts. Try again later or contact your care team."});
  const candidate=await hash(access.pin_salt+":"+pin);
  if(!equal(candidate,access.pin_hash)){
   const attempts=Number(access.failed_attempts||0)+1,locked=attempts>=5?new Date(Date.now()+15*60000).toISOString():null;
   await admin.from("patient_portal_access").update({failed_attempts:attempts,locked_until:locked}).eq("id",access.id);
   return reply(403,{error:"The referral code or PIN is not valid."});
  }
  const [{data:patient},{data:handoffs}]=await Promise.all([
   admin.from("patients").select("id,local_reference,given_name")
    .eq("id",access.patient_id).eq("facility_id",access.facility_id).single(),
   admin.from("handoffs").select("id,status,current_version,created_at,dispatched_at,received_at,acknowledged_at,sender:facilities!handoffs_sender_facility_id_fkey(name),recipient:facilities!handoffs_recipient_facility_id_fkey(name)")
    .eq("patient_id",access.patient_id)
    .or(`sender_facility_id.eq.${access.facility_id},recipient_facility_id.eq.${access.facility_id}`)
    .order("created_at",{ascending:false}).limit(20)
  ]);
  if(!patient)return reply(404,{error:"Patient record is unavailable."});
  await admin.from("patient_portal_access").update({failed_attempts:0,locked_until:null,last_accessed_at:new Date().toISOString()}).eq("id",access.id);
  await admin.from("audit_events").insert({facility_id:access.facility_id,event_type:"patient.portal_accessed",event_data:{access_id:access.id,patient_id:patient.id}});
  const records=(handoffs||[]).map((h:any)=>({id:h.id,status:h.status,version:h.current_version,created_at:h.created_at,dispatched_at:h.dispatched_at,received_at:h.received_at,acknowledged_at:h.acknowledged_at,sending_facility:Array.isArray(h.sender)?h.sender[0]?.name:h.sender?.name,receiving_facility:Array.isArray(h.recipient)?h.recipient[0]?.name:h.recipient?.name}));
  return reply(200,{patient:{reference:patient.local_reference||"Patient record",first_name:patient.given_name||null},referrals:records,read_only:true,notice:"This portal shows referral progress only. For clinical advice or urgent concerns, contact your care team."});
 }catch{return reply(500,{error:"Patient portal could not be opened. Try again later."});}
});
