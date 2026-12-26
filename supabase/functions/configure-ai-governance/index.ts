import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json"};
const reply=(s:number,b:Record<string,unknown>)=>new Response(JSON.stringify(b),{status:s,headers});
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers});if(req.method!=="POST")return reply(405,{error:"Method not allowed"});
 const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),secret=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),auth=req.headers.get("Authorization");
 if(!url||!anon||!secret)return reply(503,{error:"Governance service is not configured."});if(!auth)return reply(401,{error:"Sign in required."});
 const uc=createClient(url,anon,{global:{headers:{Authorization:auth}},auth:{persistSession:false,autoRefreshToken:false}}),{data:{user}}=await uc.auth.getUser();if(!user)return reply(401,{error:"Session could not be verified."});
 const admin=createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false}});
 try{const b=await req.json(),facilityId=String(b.facility_id||""),enabled=b.external_ai_enabled===true,approval=String(b.approval_reference||"").trim(),provider=String(b.provider||"google"),model=String(b.model||"gemini-3.5-flash-lite");
 const {data:member}=await admin.from("facility_memberships").select("id").eq("facility_id",facilityId).eq("user_id",user.id).eq("active",true).in("role",["owner","admin"]).maybeSingle();if(!member)return reply(403,{error:"Only facility owners or administrators can change AI governance."});
 if(enabled&&approval.length<4)return reply(400,{error:"A documented governance and vendor approval reference is required before enabling external AI processing."});
 const {error}=await admin.from("facility_ai_governance").upsert({facility_id:facilityId,external_ai_enabled:enabled,provider:enabled?provider:null,model:enabled?model:null,approval_reference:enabled?approval:null,approved_by:enabled?user.id:null,approved_at:enabled?new Date().toISOString():null,updated_at:new Date().toISOString()},{onConflict:"facility_id"});
 if(error)return reply(500,{error:"Could not update facility AI governance."});
 await admin.from("audit_events").insert({actor_id:user.id,facility_id:facilityId,event_type:enabled?"facility.external_ai_enabled":"facility.external_ai_disabled",event_data:{provider:enabled?provider:null,model:enabled?model:null,approval_reference:enabled?approval:null}});
 return reply(200,{external_ai_enabled:enabled});
 }catch{return reply(500,{error:"Could not update AI governance."});}
});