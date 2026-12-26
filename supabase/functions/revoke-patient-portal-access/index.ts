import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json"};
const reply=(s:number,b:Record<string,unknown>)=>new Response(JSON.stringify(b),{status:s,headers});
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers});if(req.method!=="POST")return reply(405,{error:"Method not allowed"});
 const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),secret=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),auth=req.headers.get("Authorization");
 if(!url||!anon||!secret)return reply(503,{error:"Portal service is not configured."});if(!auth)return reply(401,{error:"Staff sign-in required."});
 const uc=createClient(url,anon,{global:{headers:{Authorization:auth}},auth:{persistSession:false,autoRefreshToken:false}}),{data:{user}}=await uc.auth.getUser();if(!user)return reply(401,{error:"Session could not be verified."});
 const admin=createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false}});
 try{const b=await req.json(),accessId=String(b.access_id||"");if(!/^[0-9a-f-]{36}$/i.test(accessId))return reply(400,{error:"A valid access ID is required."});
 const {data:access}=await admin.from("patient_portal_access").select("id,facility_id,patient_id").eq("id",accessId).maybeSingle();if(!access)return reply(404,{error:"Portal access not found."});
 const {data:member}=await admin.from("facility_memberships").select("id").eq("facility_id",access.facility_id).eq("user_id",user.id).eq("active",true).in("role",["owner","admin","clinician"]).maybeSingle();if(!member)return reply(403,{error:"Only authorized staff at the issuing facility can revoke this access."});
 const {error}=await admin.from("patient_portal_access").update({revoked_at:new Date().toISOString()}).eq("id",accessId).is("revoked_at",null);if(error)return reply(500,{error:"Could not revoke portal access."});
 await admin.from("audit_events").insert({actor_id:user.id,facility_id:access.facility_id,event_type:"patient.portal_access_revoked",event_data:{access_id:accessId,patient_id:access.patient_id}});
 return reply(200,{status:"revoked"});
 }catch{return reply(500,{error:"Could not revoke portal access."});}
});