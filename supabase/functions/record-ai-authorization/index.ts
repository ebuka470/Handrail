import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json"};
const reply=(s:number,b:Record<string,unknown>)=>new Response(JSON.stringify(b),{status:s,headers});
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers});if(req.method!=="POST")return reply(405,{error:"Method not allowed"});
 const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),secret=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),auth=req.headers.get("Authorization");
 if(!url||!anon||!secret)return reply(503,{error:"Authorization service is not configured."});if(!auth)return reply(401,{error:"Sign in required."});
 const uc=createClient(url,anon,{global:{headers:{Authorization:auth}},auth:{persistSession:false,autoRefreshToken:false}}),{data:{user}}=await uc.auth.getUser();if(!user)return reply(401,{error:"Session could not be verified."});
 const admin=createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false}});
 try{const b=await req.json(),patientId=String(b.patient_id||""),facilityId=String(b.facility_id||""),basis=String(b.consent_basis||""),evidence=String(b.consent_evidence_reference||"").trim();
 if(!/^[0-9a-f-]{36}$/i.test(patientId)||!["patient_consent","guardian_consent","legal_authority"].includes(basis)||evidence.length<4)return reply(400,{error:"A documented authorization basis and evidence reference are required."});
 if(b.authorization_confirmed!==true)return reply(400,{error:"Confirm that the referenced consent or legal authority is valid for external AI processing."});
 const {data:member}=await admin.from("facility_memberships").select("id").eq("facility_id",facilityId).eq("user_id",user.id).eq("active",true).in("role",["owner","admin","clinician"]).maybeSingle();if(!member)return reply(403,{error:"Only authorized clinical staff can record this authorization."});
 const {data:patient}=await admin.from("patients").select("id").eq("id",patientId).eq("facility_id",facilityId).single();if(!patient)return reply(404,{error:"Patient not found at this facility."});
 const {error}=await admin.from("patient_ai_authorizations").upsert({patient_id:patientId,facility_id:facilityId,consent_basis:basis,consent_evidence_reference:evidence,recorded_by:user.id,recorded_at:new Date().toISOString(),revoked_at:null},{onConflict:"patient_id,facility_id"});
 if(error)return reply(500,{error:"Could not record the authorization."});
 await admin.from("audit_events").insert({actor_id:user.id,facility_id:facilityId,event_type:"patient.external_ai_authorization_recorded",event_data:{patient_id:patientId,consent_basis:basis,evidence_reference:evidence}});
 return reply(200,{status:"recorded"});
 }catch{return reply(500,{error:"Could not record authorization."});}
});