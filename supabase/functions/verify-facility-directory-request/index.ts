import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const normalize = (value: unknown) =>
  String(value ?? "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

const pick = (row: Record<string, any>, keys: string[]) => {
  for (const key of keys) {
    const value = row[key];
    if (typeof value === "string" || typeof value === "number") return String(value);
    if (value && typeof value === "object" && typeof value.name === "string") return value.name;
  }
  return "";
};

const unwrapFacilities = (payload: any): { rows: Record<string, any>[]; paginated: boolean } => {
  const candidates = [
    payload,
    payload?.data,
    payload?.facilities,
    payload?.data?.facilities,
    payload?.results,
    payload?.data?.results,
  ];
  const rows = candidates.find(Array.isArray);
  const meta = payload?.meta ?? payload?.pagination ?? payload?.data?.meta ?? payload?.data?.pagination;
  const paginated = Boolean(meta && (
    Number(meta.total_pages ?? meta.last_page ?? 1) > Number(meta.current_page ?? meta.page ?? 1)
  ));
  return { rows: Array.isArray(rows) ? rows : [], paginated };
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !anonKey || !serviceKey) return json({ error: "Server configuration is incomplete" }, 500);

  const authHeader = req.headers.get("Authorization") ?? "";
  const token = authHeader.replace(/^Bearer\s+/i, "");
  if (!token) return json({ error: "Authentication required" }, 401);

  const authClient = createClient(supabaseUrl, anonKey, { auth: { persistSession: false } });
  const { data: authData, error: authError } = await authClient.auth.getUser(token);
  const user = authData.user;
  if (authError || !user) return json({ error: "Invalid session" }, 401);

  let requestId = "";
  try {
    const body = await req.json();
    requestId = String(body?.request_id ?? "");
  } catch {
    return json({ error: "A request_id is required" }, 400);
  }
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId)) {
    return json({ error: "A valid request_id is required" }, 400);
  }

  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });
  const { data: request, error: requestError } = await admin
    .from("facility_directory_requests").select("*").eq("id", requestId).maybeSingle();
  if (requestError || !request) return json({ error: "Facility request not found" }, 404);

  const { data: membership } = await admin.from("facility_memberships")
    .select("facility_id").eq("facility_id", request.requesting_facility_id)
    .eq("user_id", user.id).eq("active", true).maybeSingle();
  if (!membership || request.requested_by !== user.id) {
    return json({ error: "You are not authorized to verify this request" }, 403);
  }

  if (request.registry_status === "matched" && request.created_facility_id) {
    return json({ registry_status: "matched", facility_id: request.created_facility_id, already_verified: true });
  }

  const apiKey = Deno.env.get("NHFR_API_KEY");
  if (!apiKey) {
    await admin.from("facility_directory_requests").update({
      registry_status: "awaiting_credentials",
      registry_error: "NHFR_API_KEY has not been configured.",
    }).eq("id", requestId);
    await admin.from("audit_events").insert({
      actor_id: user.id, facility_id: request.requesting_facility_id,
      event_type: "facility.nhfr_verification_waiting_for_credentials",
      event_data: { request_id: requestId, source: "NHFR" },
    });
    return json({ registry_status: "awaiting_credentials", message: "Request saved. NHFR credentials are not configured yet." }, 202);
  }

  const attempts = Number(request.verification_attempts ?? 0);
  if (attempts >= 10) return json({ error: "Verification retry limit reached. Contact an administrator." }, 429);

  await admin.from("facility_directory_requests").update({
    registry_status: "checking", verification_attempts: attempts + 1,
    registry_error: null,
  }).eq("id", requestId);

  const endpoint = Deno.env.get("NHFR_FACILITIES_ENDPOINT")
    ?? "https://backend.hfr.fmohconnect.gov.ng/api/v1/facilities";
  let payload: any;
  try {
    const response = await fetch(endpoint, {
      method: "GET",
      headers: { "X-API-Key": apiKey, "Accept": "application/json" },
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) {
      const status = response.status;
      await admin.from("facility_directory_requests").update({
        registry_status: "registry_unavailable",
        registry_checked_at: new Date().toISOString(),
        registry_error: `NHFR returned HTTP ${status}`,
      }).eq("id", requestId);
      await admin.from("audit_events").insert({
        actor_id: user.id, facility_id: request.requesting_facility_id,
        event_type: "facility.nhfr_verification_unavailable",
        event_data: { request_id: requestId, http_status: status },
      });
      return json({ registry_status: "registry_unavailable", message: "NHFR could not be reached. The request remains unverified." }, 202);
    }
    payload = await response.json();
  } catch {
    await admin.from("facility_directory_requests").update({
      registry_status: "registry_unavailable",
      registry_checked_at: new Date().toISOString(),
      registry_error: "NHFR request failed or timed out.",
    }).eq("id", requestId);
    return json({ registry_status: "registry_unavailable", message: "NHFR could not be reached. The request remains unverified." }, 202);
  }

  const { rows, paginated } = unwrapFacilities(payload);
  if (!rows.length) {
    await admin.from("facility_directory_requests").update({
      registry_status: "registry_unavailable",
      registry_checked_at: new Date().toISOString(),
      registry_error: "NHFR response did not contain a recognized facilities list.",
    }).eq("id", requestId);
    return json({ registry_status: "registry_unavailable", message: "NHFR response format needs adapter confirmation." }, 202);
  }

  const matches = rows.map((row) => {
    const name = pick(row, ["facility_name", "name", "facilityName", "facility"]);
    const city = pick(row, ["city", "lga", "locality", "town", "district"]);
    const state = pick(row, ["state_name", "state", "stateName"]);
    const id = pick(row, ["hfr_id", "facility_id", "facilityId", "registry_id", "id", "code"]);
    const activeRaw = row.is_active ?? row.active ?? row.status;
    const activeText = normalize(activeRaw);
    const active = activeRaw === true || activeRaw === 1 || ["active", "operational", "functional"].includes(activeText);
    const inactive = activeRaw === false || activeRaw === 0 || ["inactive", "closed", "decommissioned", "non operational"].includes(activeText);
    const exact = normalize(name) === normalize(request.facility_name)
      && normalize(city) === normalize(request.city)
      && normalize(state) === normalize(request.state);
    return { row, name, city, state, id, active, inactive, exact };
  }).filter((candidate) => candidate.exact);

  const checkedAt = new Date().toISOString();
  if (paginated || matches.length !== 1 || !matches[0].id || !matches[0].active || matches[0].inactive) {
    const status = matches.length === 0 ? "no_match" : "needs_review";
    const evidence = matches.slice(0, 5).map((m) => ({
      facility_id: m.id || null, name: m.name, locality: m.city, state: m.state,
      active: m.active, inactive: m.inactive,
    }));
    await admin.from("facility_directory_requests").update({
      registry_status: status, registry_checked_at: checkedAt,
      registry_evidence: { source: "NHFR", endpoint, checked_at: checkedAt, candidates: evidence, paginated },
      registry_error: status === "no_match" ? "No exact name, locality and state match was returned." : "Registry match is ambiguous, incomplete, or lacks an explicit active status.",
    }).eq("id", requestId);
    await admin.from("audit_events").insert({
      actor_id: user.id, facility_id: request.requesting_facility_id,
      event_type: "facility.nhfr_verification_needs_review",
      event_data: { request_id: requestId, registry_status: status, candidate_count: matches.length, paginated },
    });
    return json({ registry_status: status, message: "No facility was verified automatically. The request needs review." }, 202);
  }

  const match = matches[0];
  const registryEvidence = {
    source: "NHFR", registry_facility_id: match.id, name: match.name,
    locality: match.city, state: match.state, active: true, checked_at: checkedAt,
    matching_rule: "exact_normalized_name_locality_state",
  };

  const { data: existing } = await admin.from("facilities")
    .select("id").eq("nhfr_facility_id", match.id).maybeSingle();

  let facilityId = existing?.id ?? null;
  if (!facilityId) {
    const { data: inserted, error: insertError } = await admin.from("facilities").insert({
      name: request.facility_name, facility_type: request.facility_type,
      address: request.address, city: request.city, state: request.state,
      country: "Nigeria", phone: request.phone, created_by: request.requested_by,
      verification_status: "verified", verification_reviewed_at: checkedAt,
      verification_note: "Automatically verified against NHFR using an exact facility name, locality and state match.",
      nhfr_facility_id: match.id, nhfr_verified_at: checkedAt, nhfr_evidence: registryEvidence,
    }).select("id").single();
    if (insertError) {
      const { data: raced } = await admin.from("facilities")
        .select("id").eq("nhfr_facility_id", match.id).maybeSingle();
      if (!raced) {
        await admin.from("facility_directory_requests").update({
          registry_status: "needs_review", registry_checked_at: checkedAt,
          registry_evidence: registryEvidence, registry_error: "Registry matched, but Handrail could not create the directory entry.",
        }).eq("id", requestId);
        return json({ registry_status: "needs_review", message: "Registry match found, but directory creation needs review." }, 202);
      }
      facilityId = raced.id;
    } else {
      facilityId = inserted.id;
    }
  }

  await admin.from("facility_directory_requests").update({
    registry_status: "matched", registry_facility_id: match.id,
    registry_checked_at: checkedAt, registry_evidence: registryEvidence,
    registry_match_score: 100, registry_error: null, created_facility_id: facilityId,
  }).eq("id", requestId);

  await admin.from("audit_events").insert({
    actor_id: user.id, facility_id: request.requesting_facility_id,
    event_type: "facility.nhfr_verified",
    event_data: { request_id: requestId, facility_id: facilityId, nhfr_facility_id: match.id, matching_rule: "exact_normalized_name_locality_state" },
  });

  return json({
    registry_status: "matched", facility_id: facilityId,
    message: "Facility identity matched to NHFR. Recipient staff must still be authorized in Handrail before they can access or acknowledge referrals.",
  });
});
