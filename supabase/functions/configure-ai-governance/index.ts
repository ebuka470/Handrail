import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json"};
const reply=(s:number,b:Record<string,unknown>)=>new Response(JSON.stringify(b),{status:s,headers});
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers});
 if(req.method!=="POST")return reply(405,{error:"Method not allowed"});
 const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),secret=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),auth=req.headers.get("Authorization");
 if(!url||!anon||!secret)return reply(503,{error:"Governance service is not configured."});
 if(!auth)return reply(401,{error:"Sign in required."});
 const uc=createClient(url,anon,{global:{headers:{Authorization:auth}},auth:{persistSession:false,autoRefreshToken:false}});
 const {data:{user},error:authError}=await uc.auth.getUser();
 if(authError||!user)return reply(401,{error:"Session could not be verified."});
 const admin=createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false}});
 try{
  const b=await req.json(),facilityId=String(b.facility_id||""),action=String(b.action||"configure");
  if(!/^[0-9a-f-]{36}$/i.test(facilityId))return reply(400,{error:"A valid facility ID is required."});
  const {data:member}=await admin.from("facility_memberships").select("id").eq("facility_id",facilityId).eq("user_id",user.id).eq("active",true).in("role",["owner","admin"]).maybeSingle();
  if(!member)return reply(403,{error:"Only facility owners or administrators can manage AI processing governance."});
  if(action==="status"){
   const {data,error}=await admin.from("facility_ai_governance").select("external_ai_enabled,approval_reference,provider,model,approved_at,approved_by").eq("facility_id",facilityId).maybeSingle();
   if(error)return reply(500,{error:"Could not load facility AI governance."});
   return reply(200,{governance:data||{external_ai_enabled:false,approval_reference:null,provider:null,model:null,approved_at:null,approved_by:null}});
  }
  if(action!=="configure")return reply(400,{error:"Unsupported governance action."});
  const enabled=b.external_ai_enabled===true,approval=String(b.approval_reference||"").trim();
  if(enabled&&(approval.length<4||approval.length>160))return reply(400,{error:"Enter a valid facility governance approval reference (4–160 characters)."});
  if(enabled&&b.approval_confirmed!==true)return reply(400,{error:"Confirm that the reference identifies the facility documented approval before enabling external AI processing."});
  const provider="google",model="gemini-3.5-flash-lite";
  const {error}=await admin.from("facility_ai_governance").upsert({
   facility_id:facilityId,external_ai_enabled:enabled,provider:enabled?provider:null,model:enabled?model:null,
   approval_reference:enabled?approval:null,approved_by:enabled?user.id:null,approved_at:enabled?new Date().toISOString():null,updated_at:new Date().toISOString()
  },{onConflict:"facility_id"});
  if(error)return reply(500,{error:"Could not update facility AI governance."});
  const {error:auditError}=await admin.from("audit_events").insert({actor_id:user.id,facility_id:facilityId,event_type:enabled?"facility.external_ai_enabled":"facility.external_ai_disabled",event_data:{provider:enabled?provider:null,model:enabled?model:null,approval_reference:enabled?approval:null}});
  if(auditError)console.error("AI governance audit write failed",auditError.message);
  return reply(200,{external_ai_enabled:enabled,approval_reference:enabled?approval:null,approved_at:enabled?new Date().toISOString():null});
 }catch(error){
  console.error("AI governance request failed",error);
  return reply(500,{error:"Could not update AI governance."});
 }
});