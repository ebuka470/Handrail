import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
const encoder = new TextEncoder();
const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function response(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), { status, headers });
}
function randomToken(size = 32) {
  const bytes = crypto.getRandomValues(new Uint8Array(size));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
function randomPasscode(size = 12) {
  const bytes = crypto.getRandomValues(new Uint8Array(size));
  return Array.from(bytes, byte => alphabet[byte & 31]).join("");
}
async function sha256(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(value));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return response(405, { error: "Method not allowed." });

  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const authorization = req.headers.get("Authorization");
  if (!url || !anonKey || !serviceKey) return response(503, { error: "Transfer service is not configured." });
  if (!authorization) return response(401, { error: "Sign in to create a transfer." });

  const userClient = createClient(url, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: authData, error: authError } = await userClient.auth.getUser();
  if (authError || !authData.user) return response(401, { error: "Your session could not be verified." });

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  try {
    const body = await req.json();
    const handoffId = typeof body.handoff_id === "string" ? body.handoff_id : "";
    const expiryHours = [6, 24, 48].includes(Number(body.expires_in_hours)) ? Number(body.expires_in_hours) : 24;
    const recipientEmail = typeof body.recipient_email === "string" ? body.recipient_email.trim().toLowerCase() : "";
    if (recipientEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipientEmail)) {
      return response(400, { error: "Enter the intended receiver's work email address." });
    }
    // Every transfer requires an authenticated, active receiving-facility member plus the separate PIN.
    const guestAccessEnabled = false;
    if (!/^[0-9a-f-]{36}$/i.test(handoffId)) return response(400, { error: "A valid handoff_id is required." });

    const { data: handoff, error: handoffError } = await admin.from("handoffs")
      .select("id,status,current_version,sender_facility_id,recipient_facility_id")
      .eq("id", handoffId).single();
    if (handoffError || !handoff) return response(404, { error: "Handoff not found." });
    if (handoff.status !== "dispatched") return response(409, { error: "Only a dispatched handoff can create an online transfer." });

    const { data: membership } = await admin.from("facility_memberships")
      .select("id,role").eq("facility_id", handoff.sender_facility_id)
      .eq("user_id", authData.user.id).eq("active", true).in("role", ["owner","admin","clinician"]).maybeSingle();
    if (!membership) return response(403, { error: "Only an active sending-facility member can create this transfer." });

    const { data: version, error: versionError } = await admin.from("handoff_versions")
      .select("id,version_number").eq("handoff_id", handoff.id)
      .eq("version_number", handoff.current_version).single();
    if (versionError || !version) return response(409, { error: "The current handoff version could not be resolved." });

    const { count } = await admin.from("handoff_transfers").select("id", { count: "exact", head: true })
      .eq("handoff_id", handoff.id).eq("status", "created")
      .gt("expires_at", new Date().toISOString());
    if ((count ?? 0) >= 3) return response(429, { error: "There are already three active transfer links for this handoff. Revoke or wait for one to expire." });

    const locator = randomToken(32);
    const passcode = randomPasscode(12);
    const salt = randomToken(16);
    const expiresAt = new Date(Date.now() + expiryHours * 60 * 60 * 1000).toISOString();
    const { data: transfer, error: insertError } = await admin.from("handoff_transfers").insert({
      handoff_id: handoff.id,
      handoff_version_id: version.id,
      sender_facility_id: handoff.sender_facility_id,
      recipient_facility_id: handoff.recipient_facility_id,
      recipient_email: recipientEmail,
      locator_hash: await sha256(locator),
      secret_hash: await sha256(salt + ":" + passcode),
      secret_salt: salt,
      guest_access_enabled: guestAccessEnabled,
      status: "created",
      expires_at: expiresAt,
      created_by: authData.user.id,
    }).select("id").single();
    if (insertError || !transfer) return response(500, { error: "Could not create the transfer invitation." });

    await admin.from("audit_events").insert({
      actor_id: authData.user.id,
      facility_id: handoff.sender_facility_id,
      handoff_id: handoff.id,
      event_type: "handoff.transfer_created",
      event_data: { transfer_id: transfer.id, version: version.version_number, recipient_access: "authenticated_receiving_facility_member_plus_pin", expires_at: expiresAt },
    });
    return response(200, {
      transfer_id: transfer.id,
      locator,
      passcode,
      expires_at: expiresAt,
      guest_access_enabled: guestAccessEnabled,
      recipient_access: "authenticated_receiving_facility_member_plus_pin",
    });
  } catch {
    return response(500, { error: "Could not create the transfer. Try again." });
  }
});
