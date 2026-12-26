import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
const encoder = new TextEncoder();
function response(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), { status, headers });
}
async function sha256(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(value));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}
function equalConstantTime(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
function randomToken(size = 32) {
  const bytes = crypto.getRandomValues(new Uint8Array(size));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return response(405, { error: "Method not allowed." });

  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anonKey || !serviceKey) return response(503, { error: "Transfer service is not configured." });
  const authorization = req.headers.get("Authorization");
  const userClient = authorization ? createClient(url, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  }) : null;
  let userId: string | null = null;
  if (userClient) {
    const { data } = await userClient.auth.getUser();
    userId = data.user?.id ?? null;
  }
  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

  try {
    const body = await req.json();
    const action = String(body.action || "");
    const locator = typeof body.locator === "string" ? body.locator : "";
    if (!locator || locator.length > 200) return response(400, { error: "A valid transfer locator is required." });

    const locatorHash = await sha256(locator);
    const { data: transfer, error: transferError } = await admin.from("handoff_transfers")
      .select("id,handoff_id,handoff_version_id,sender_facility_id,recipient_facility_id,locator_hash,secret_hash,secret_salt,grant_hash,grant_expires_at,guest_access_enabled,status,failed_attempts,locked_until,expires_at,authorized_user_id")
      .eq("locator_hash", locatorHash).maybeSingle();
    if (transferError || !transfer) return response(404, { error: "This transfer link is invalid or unavailable." });

    if (transfer.status === "revoked" || transfer.status === "expired" || Date.now() > Date.parse(transfer.expires_at)) {
      if (transfer.status !== "revoked" && transfer.status !== "expired") {
        await admin.from("handoff_transfers").update({ status: "expired", updated_at: new Date().toISOString() }).eq("id", transfer.id);
      }
      return response(410, { error: "This transfer has expired or was revoked." });
    }

    if (action === "preview") {
      const [{ data: sender }, { data: recipient }, { data: version }, { count: documentCount }] = await Promise.all([
        admin.from("facilities").select("name").eq("id", transfer.sender_facility_id).single(),
        admin.from("facilities").select("name").eq("id", transfer.recipient_facility_id).single(),
        admin.from("handoff_versions").select("urgency").eq("id", transfer.handoff_version_id).single(),
        admin.from("documents").select("id", { count: "exact", head: true }).eq("handoff_version_id", transfer.handoff_version_id).eq("status", "available"),
      ]);
      return response(200, {
        status: transfer.status,
        sender_facility: sender?.name ?? "Sending facility",
        recipient_facility: recipient?.name ?? "Receiving facility",
        referral_type: "Clinical referral",
        urgency: version?.urgency ?? "Not specified",
        supporting_documents: documentCount ?? 0,
        expires_at: transfer.expires_at,
        guest_access_enabled: transfer.guest_access_enabled,
        identity_assurance: transfer.guest_access_enabled
          ? "Passcode possession can be used; professional identity is not independently verified."
          : "An authenticated member of the receiving facility is required in addition to the passcode.",
      });
    }

    if (action === "unlock") {
      if (transfer.status !== "created" || !transfer.secret_hash || !transfer.secret_salt) {
        return response(409, { error: "This transfer has already been unlocked or is no longer available." });
      }
      if (transfer.locked_until && Date.now() < Date.parse(transfer.locked_until)) {
        return response(429, { error: "Too many incorrect attempts. Try again after the temporary lockout." });
      }
      const passcode = typeof body.passcode === "string" ? body.passcode.trim().toUpperCase() : "";
      const candidate = await sha256(transfer.secret_salt + ":" + passcode);
      if (!passcode || !equalConstantTime(candidate, transfer.secret_hash)) {
        await admin.rpc("record_transfer_failure", { target_transfer_id: transfer.id });
        return response(401, { error: "The passcode is incorrect or the transfer is unavailable." });
      }

      let member = false;
      if (userId) {
        const { data: membership } = await admin.from("facility_memberships").select("id,role")
          .eq("facility_id", transfer.recipient_facility_id).eq("user_id", userId).eq("active", true).in("role", ["owner","admin","clinician","coordinator"]).maybeSingle();
        member = Boolean(membership);
      }
      if (!transfer.guest_access_enabled && !member) {
        return response(userId ? 403 : 401, {
          error: "Sign in with an active account at the receiving facility to unlock this transfer.",
        });
      }

      const grant = randomToken(32);
      const grantExpiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
      const { data: updatedTransfer, error: updateError } = await admin.from("handoff_transfers").update({
        status: "authorized",
        secret_hash: null,
        secret_salt: null,
        grant_hash: await sha256(grant),
        grant_expires_at: grantExpiresAt,
        authorized_user_id: member ? userId : null,
        authorized_at: new Date().toISOString(),
        failed_attempts: 0,
        locked_until: null,
        updated_at: new Date().toISOString(),
      }).eq("id", transfer.id).eq("status", "created").select("id").maybeSingle();
      if (updateError) return response(500, { error: "Could not authorize this transfer. Contact the sender for a new link." });
      if (!updatedTransfer) return response(409, { error: "This transfer was already unlocked or revoked. Ask the sender for a new link." });

      await admin.from("audit_events").insert({
        facility_id: transfer.recipient_facility_id,
        handoff_id: transfer.handoff_id,
        actor_id: member ? userId : null,
        event_type: "handoff.transfer_authorized",
        event_data: { transfer_id: transfer.id, assurance: member ? "authenticated_facility_member_plus_passcode" : "guest_passcode_possession", version_id: transfer.handoff_version_id },
      });
      return response(200, {
        status: "authorized",
        grant_token: grant,
        expires_at: grantExpiresAt,
        assurance: member ? "Authenticated receiving-facility member + passcode" : "Passcode possession only; identity not verified",
      });
    }

    if (action === "acknowledge") {
      if (transfer.status !== "authorized" || !transfer.grant_hash || !transfer.grant_expires_at) {
        return response(403, { error: "Verify this transfer before acknowledging receipt." });
      }
      if (Date.now() > Date.parse(transfer.grant_expires_at)) {
        return response(410, { error: "The access grant has expired. Ask the sender to create a new transfer." });
      }
      const grant = typeof body.grant_token === "string" ? body.grant_token : "";
      if (!grant || !equalConstantTime(await sha256(grant), transfer.grant_hash)) {
        return response(403, { error: "The access grant is invalid." });
      }

      let assuranceLevel: "authenticated_member" | "guest_passcode";
      if (transfer.authorized_user_id) {
        if (transfer.authorized_user_id !== userId) return response(403, { error: "This receipt belongs to a different signed-in receiver." });
        const { data: membership } = await admin.from("facility_memberships").select("id")
          .eq("facility_id", transfer.recipient_facility_id)
          .eq("user_id", transfer.authorized_user_id).eq("active", true).in("role", ["owner","admin","clinician","coordinator"]).maybeSingle();
        if (!membership) return response(403, { error: "Receiving-facility membership is no longer active." });
        assuranceLevel = "authenticated_member";
      } else {
        if (!transfer.guest_access_enabled) return response(403, { error: "This transfer does not allow guest acknowledgement." });
        assuranceLevel = "guest_passcode";
      }

      const { data: handoff } = await admin.from("handoffs")
        .select("id,status,current_version,received_at,acknowledged_at")
        .eq("id", transfer.handoff_id).single();
      const { data: version } = await admin.from("handoff_versions")
        .select("id,version_number").eq("id", transfer.handoff_version_id).single();
      if (!handoff || !version || handoff.status === "cancelled" || handoff.current_version !== version.version_number) {
        return response(409, { error: "This handoff version is no longer available for acknowledgement." });
      }

      const { data: stillAuthorized } = await admin.from("handoff_transfers")
        .select("status,grant_hash,grant_expires_at")
        .eq("id", transfer.id).single();
      if (!stillAuthorized || stillAuthorized.status !== "authorized" ||
          stillAuthorized.grant_hash !== transfer.grant_hash ||
          Date.now() > Date.parse(stillAuthorized.grant_expires_at)) {
        return response(403, { error: "This transfer was revoked or its access grant expired." });
      }

      const receiverName = typeof body.receiver_name === "string" ? body.receiver_name.trim().slice(0, 120) : "";
      const receiverRole = typeof body.receiver_role === "string" ? body.receiver_role.trim().slice(0, 80) : "";
      const receiverFacility = typeof body.receiver_facility === "string" ? body.receiver_facility.trim().slice(0, 180) : "";
      const receiverClaims = {
        receiver_name: receiverName || null,
        receiver_role: receiverRole || null,
        receiver_facility_name: receiverFacility || null,
        receiver_claimed_at: new Date().toISOString(),
      };
      const { error: claimsError } = await admin.from("handoff_transfers")
        .update(receiverClaims).eq("id", transfer.id);
      if (claimsError) return response(500, { error: "Could not save the optional receiver details. Please retry." });

      const { data: inserted, error: insertError } = await admin.from("acknowledgements").insert({
        handoff_id: transfer.handoff_id,
        handoff_version_id: transfer.handoff_version_id,
        facility_id: transfer.recipient_facility_id,
        acknowledged_by: transfer.authorized_user_id,
        transfer_id: transfer.id,
        assurance_level: assuranceLevel,
        note: null,
      }).select("id,acknowledged_at").maybeSingle();

      let receipt = inserted;
      if (insertError) {
        if (insertError.code !== "23505") return response(500, { error: "The receipt could not be recorded." });
        const { data: existingReceipt } = await admin.from("acknowledgements")
          .select("id,acknowledged_at,assurance_level")
          .eq("handoff_version_id", transfer.handoff_version_id)
          .eq("facility_id", transfer.recipient_facility_id).maybeSingle();
        if (!existingReceipt) return response(500, { error: "The receipt could not be confirmed." });
        return response(200, {
          status: "already_acknowledged",
          acknowledged_at: existingReceipt.acknowledged_at,
          assurance: existingReceipt.assurance_level === "guest_passcode" ? "Passcode-only receipt; receiver identity not verified" : "Authenticated receiving-facility member",
        });
      }

      const acknowledgedAt = receipt?.acknowledged_at ?? new Date().toISOString();
      await admin.from("handoffs").update({
        status: "acknowledged",
        received_at: handoff.received_at ?? acknowledgedAt,
        acknowledged_at: handoff.acknowledged_at ?? acknowledgedAt,
        updated_at: acknowledgedAt,
      }).eq("id", handoff.id);
      await admin.from("audit_events").insert({
        facility_id: transfer.recipient_facility_id,
        handoff_id: transfer.handoff_id,
        actor_id: transfer.authorized_user_id,
        event_type: "handoff.transfer_acknowledged",
        event_data: { transfer_id: transfer.id, version: version.version_number, assurance: assuranceLevel, receiver_name: receiverName || null, receiver_role: receiverRole || null, receiver_facility_name: receiverFacility || null },
      });
      return response(200, {
        status: "acknowledged",
        acknowledged_at: acknowledgedAt,
        assurance: assuranceLevel === "guest_passcode" ? "Passcode-only receipt; receiver identity not verified" : "Authenticated receiving-facility member",
      });
    }

    if (action === "full") {
      if (transfer.status !== "authorized" || !transfer.grant_hash || !transfer.grant_expires_at) {
        return response(403, { error: "Complete passcode verification before requesting the full handoff." });
      }
      if (Date.now() > Date.parse(transfer.grant_expires_at)) return response(410, { error: "This access grant has expired. Ask the sender to create a new transfer." });
      const grant = typeof body.grant_token === "string" ? body.grant_token : "";
      if (!grant || !equalConstantTime(await sha256(grant), transfer.grant_hash)) return response(403, { error: "The access grant is invalid." });
      if (transfer.authorized_user_id && transfer.authorized_user_id !== userId) {
        return response(403, { error: "This access grant belongs to a different signed-in receiver." });
      }

      const { data: handoff, error: handoffError } = await admin.from("handoffs")
        .select("id,status,current_version,patient_id,sender_facility_id,recipient_facility_id")
        .eq("id", transfer.handoff_id).single();
      if (handoffError || !handoff || handoff.status === "cancelled") {
        return response(409, { error: "The handoff is no longer available for this transfer." });
      }
      if (transfer.authorized_user_id) {
        const { data: activeMembership } = await admin.from("facility_memberships").select("id")
          .eq("facility_id", transfer.recipient_facility_id)
          .eq("user_id", transfer.authorized_user_id).eq("active", true).in("role", ["owner","admin","clinician","coordinator"]).maybeSingle();
        if (!activeMembership || transfer.authorized_user_id !== userId) {
          return response(403, { error: "Receiving-facility access is no longer authorized." });
        }
      }
      const [{ data: version, error: versionError }, { data: patient, error: patientError }, { data: documents }] = await Promise.all([
        admin.from("handoff_versions").select("*").eq("id", transfer.handoff_version_id).single(),
        admin.from("patients").select("id,given_name,family_name,date_of_birth,sex,local_reference").eq("id", handoff.patient_id).single(),
        admin.from("documents").select("id,file_name,mime_type,file_size,storage_path").eq("handoff_version_id", transfer.handoff_version_id).eq("status", "available"),
      ]);
      if (versionError || patientError || !version || !patient || handoff.current_version !== version.version_number) {
        return response(409, { error: "The handoff version is no longer available for this transfer." });
      }
      const files = [];
      for (const doc of documents ?? []) {
        const { data: signed } = await admin.storage.from("handoff-documents").createSignedUrl(doc.storage_path, 120);
        files.push({
          id: doc.id, file_name: doc.file_name, mime_type: doc.mime_type,
          file_size: doc.file_size, signed_url: signed?.signedUrl ?? null,
        });
      }
      await admin.from("handoff_transfers").update({ accessed_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq("id", transfer.id);
      await admin.from("audit_events").insert({
        facility_id: transfer.recipient_facility_id,
        handoff_id: transfer.handoff_id,
        actor_id: transfer.authorized_user_id,
        event_type: "handoff.transfer_accessed",
        event_data: { transfer_id: transfer.id, version: version.version_number, assurance: transfer.authorized_user_id ? "authenticated_facility_member_plus_passcode" : "guest_passcode_possession" },
      });
      const { data: latestTransfer } = await admin.from("handoff_transfers")
        .select("status,grant_hash,grant_expires_at")
        .eq("id", transfer.id).single();
      if (!latestTransfer || latestTransfer.status !== "authorized" ||
          latestTransfer.grant_hash !== transfer.grant_hash ||
          Date.now() > Date.parse(latestTransfer.grant_expires_at)) {
        return response(403, { error: "This transfer was revoked or its access grant expired." });
      }
      return response(200, {
        handoff: { id: handoff.id, status: handoff.status, version: version.version_number },
        sender_facility: transfer.sender_facility_id,
        recipient_facility: transfer.recipient_facility_id,
        patient,
        clinical_record: {
          referral_reason: version.referral_reason,
          clinical_summary: version.clinical_summary,
          history_of_presenting_illness: version.history_of_presenting_illness,
          relevant_history: version.relevant_history,
          medications: version.medications,
          allergies: version.allergies,
          observations: version.observations,
          requested_action: version.requested_action,
          urgency: version.urgency,
        },
        documents: files,
        assurance: transfer.authorized_user_id ? "Authenticated receiving-facility member + passcode" : "Passcode possession only; identity not verified",
        access_expires_at: transfer.grant_expires_at,
      });
    }

    return response(400, { error: "Unsupported transfer action." });
  } catch {
    return response(500, { error: "The transfer could not be processed. Try again or contact the sender." });
  }
});
