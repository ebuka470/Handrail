import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
function response(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), { status, headers });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return response(405, { error: "Method not allowed." });
  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const authorization = req.headers.get("Authorization");
  if (!url || !anonKey || !serviceKey) return response(503, { error: "Transfer service is not configured." });
  if (!authorization) return response(401, { error: "Sign in to revoke a transfer." });

  const userClient = createClient(url, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: authData, error: authError } = await userClient.auth.getUser();
  if (authError || !authData.user) return response(401, { error: "Your session could not be verified." });
  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

  try {
    const body = await req.json();
    const transferId = typeof body.transfer_id === "string" ? body.transfer_id : "";
    if (!/^[0-9a-f-]{36}$/i.test(transferId)) return response(400, { error: "A valid transfer_id is required." });
    const { data: transfer, error } = await admin.from("handoff_transfers")
      .select("id,handoff_id,sender_facility_id,status")
      .eq("id", transferId).single();
    if (error || !transfer) return response(404, { error: "Transfer not found." });
    const { data: membership } = await admin.from("facility_memberships").select("id,role")
      .eq("facility_id", transfer.sender_facility_id)
      .eq("user_id", authData.user.id).eq("active", true).in("role", ["owner","admin","clinician"]).maybeSingle();
    if (!membership) return response(403, { error: "Only a sending-facility member can revoke this transfer." });
    if (["revoked", "expired"].includes(transfer.status)) return response(200, { status: transfer.status });
    const { data: revoked, error: updateError } = await admin.from("handoff_transfers").update({
      status: "revoked",
      secret_hash: null,
      secret_salt: null,
      grant_hash: null,
      grant_expires_at: null,
      revoked_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }).eq("id", transfer.id).in("status", ["created", "authorized"]).select("id").maybeSingle();
    if (updateError) return response(500, { error: "Could not revoke this transfer." });
    if (!revoked) return response(409, { error: "The transfer changed state before revocation. Refresh and try again." });
    await admin.from("audit_events").insert({
      actor_id: authData.user.id,
      facility_id: transfer.sender_facility_id,
      handoff_id: transfer.handoff_id,
      event_type: "handoff.transfer_revoked",
      event_data: { transfer_id: transfer.id },
    });
    return response(200, { status: "revoked" });
  } catch {
    return response(500, { error: "Could not revoke this transfer. Try again." });
  }
});
