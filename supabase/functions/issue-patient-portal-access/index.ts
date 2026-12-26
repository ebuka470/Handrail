import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json"};
const reply=(status:number,body:Record<string,unknown>)=>new Response(JSON.stringify(body),{status,headers});
const enc=new TextEncoder();
async function hash(v:string){const d=await crypto.subtle.digest("SHA-256",enc.encode(v));return Array.from(new Uint8Array(d),x=>x.toString(16).padStart(2,"0")).join("");}
function token(n=24){const b=crypto.getRandomValues(new Uint8Array(n));let s="";for(const x of b)s+=String.fromCharCode(x);return btoa(s).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/g,"");}
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers});
 if(req.method!=="POST")return reply(405,{error:"Method not allowed"});
 const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),secret=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),auth=req.headers.get("Authorization");
 if(!url||!anon||!secret)return reply(503,{error:"Portal service is not configured."});
 if(!auth)return reply(401,{error:"Staff sign-in required."});
 const uc=createClient(url,anon,{global:{headers:{Authorization:auth}},auth:{persistSession:false,autoRefreshToken:false}});
 const {data:{user},error}=await uc.auth.getUser();if(error||!user)return reply(401,{error:"Session could not be verified."});
 const admin=createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false}});
 try{
  const b=await req.json(),patientId=String(b.patient_id||""),facilityId=String(b.facility_id||"");
  const basis=String(b.consent_basis||""),evidence=String(b.consent_evidence_reference||"").trim(),days=Math.min(30,Math.max(1,Number(b.expires_in_days)||14));
  if(!/^[0-9a-f-]{36}$/i.test(patientId)||!["patient_consent","guardian_consent","legal_authority"].includes(basis)||evidence.length<4)return reply(400,{error:"Patient, documented authorization basis and evidence reference are required."});
  const {data:member}=await admin.from("facility_memberships").select("id").eq("facility_id",facilityId).eq("user_id",user.id).eq("active",true).in("role",["owner","admin","clinician"]).maybeSingle();
  if(!member)return reply(403,{error:"Only authorized clinical staff at the patient's facility can issue portal access."});
  const {data:patient}=await admin.from("patients").select("id,facility_id").eq("id",patientId).eq("facility_id",facilityId).is("archived_at",null).single();
  if(!patient)return reply(404,{error:"Patient record not found."});
  const code=token(24),pin=String(crypto.getRandomValues(new Uint32Array(1))[0]%1000000).padStart(6,"0"),salt=token(16);
  const expires=new Date(Date.now()+days*86400000).toISOString();
  const {data:access,error:saveError}=await admin.from("patient_portal_access").insert({
   patient_id:patientId,facility_id:facilityId,referral_code_hash:await hash(code),pin_hash:await hash(salt+":"+pin),pin_salt:salt,
   consent_basis:basis,consent_evidence_reference:evidence,consent_recorded_at:new Date().toISOString(),created_by:user.id,expires_at:expires
  }).select("id").single();
  if(saveError||!access)return reply(500,{error:"Could not issue patient access."});
  await admin.from("audit_events").insert({actor_id:user.id,facility_id:facilityId,event_type:"patient.portal_access_issued",event_data:{patient_id:patientId,access_id:access.id,expires_at:expires,consent_basis:basis}});
  return reply(200,{access_id:access.id,referral_code:code,access_pin:pin,expires_at:expires,delivery_instruction:"Deliver the referral code and PIN through separate verified channels. This response is shown once."});
 }catch{return reply(500,{error:"Could not issue patient portal access."});}
});