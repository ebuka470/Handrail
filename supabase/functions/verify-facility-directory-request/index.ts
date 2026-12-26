import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { matchRegistryFacilities } from "./matching.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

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
  const attempts = Number(request.verification_attempts ?? 0);
  if (attempts >= 10) return json({ error: "Verification retry limit reached. Contact an administrator." }, 429);
  await admin.from("facility_directory_requests").update({
    registry_status: "checking", verification_attempts: attempts + 1, registry_error: null,
  }).eq("id", requestId);

  const publicFallback = async (reason: string) => {
    const target = { name: request.facility_name, city: request.city, state: request.state };
    const evidence: Record<string, unknown>[] = [];
    const errors: string[] = [];\n    let sourcesSucceeded = 0;

    // GRID3 Nigeria public ArcGIS Feature Service (v2.0; 2024). Search by facility name.
    try {
      const sqlName = request.facility_name.replace(/'/g, "''").slice(0, 70);
      const params = new URLSearchParams({
        where: `UPPER(facility_name) LIKE UPPER('%${sqlName}%')`,
        outFields: "OBJECTID,globalid,nhfr_uid,nhfr_facility_code,state,lga,facility_name,ownership,ownership_type,facility_level,facility_level_option,last_updated",
        returnGeometry: "false", resultRecordCount: "100", f: "json",
      });
      const url = "https://services3.arcgis.com/BU6Aadhn6tbBEdyk/ArcGIS/rest/services/GRID3_NGA_health_facilities_v2_0/FeatureServer/0/query";
      const response = await fetch(`${url}?${params.toString()}`, { signal: AbortSignal.timeout(10000) });
      if (!response.ok) throw new Error(`GRID3 ArcGIS HTTP ${response.status}`);
      const payload = await response.json();
      if (payload.error) throw new Error("GRID3 ArcGIS query returned an error");
      const rows = (payload.features ?? []).map((feature: any) => ({
        ...feature.attributes,
        name: feature.attributes?.facility_name,
        city: feature.attributes?.lga,
        state: feature.attributes?.state,
        id: feature.attributes?.nhfr_facility_code ?? feature.attributes?.nhfr_uid ?? feature.attributes?.globalid ?? feature.attributes?.OBJECTID,
        facility_type: feature.attributes?.facility_level_option ?? feature.attributes?.facility_level,
        source_url: `https://services3.arcgis.com/BU6Aadhn6tbBEdyk/ArcGIS/rest/services/GRID3_NGA_health_facilities_v2_0/FeatureServer/0`,
      }));
      evidence.push(...matchPublicFacilities(rows, target, "GRID3 Nigeria Health Facilities v2.0")
        .map((m) => ({ ...m, source_url: "https://services3.arcgis.com/BU6Aadhn6tbBEdyk/ArcGIS/rest/services/GRID3_NGA_health_facilities_v2_0/FeatureServer/0" })));
    } catch (error) { errors.push(error instanceof Error ? error.message : "GRID3 lookup failed"); }

    // HDX-hosted Nigeria facility CSV (CC BY 4.0; historical public dataset).
    try {
      const url = "https://data.humdata.org/dataset/3b4a119a-309c-4d3f-900f-18a1f6ca2dfa/resource/4658aa59-0554-4fac-8473-377da4b7a0e9/download/nigeriahealthfacilities.csv";
      const response = await fetch(url, { signal: AbortSignal.timeout(12000) });
      if (!response.ok) throw new Error(`HDX HTTP ${response.status}`);
      const csv = await response.text();
      if (csv.length > 15_000_000) throw new Error("HDX dataset exceeded the import size limit");
      const lines = csv.split(/\r?\n/).filter(Boolean);
      const parse = (line: string) => {
        const cells: string[] = []; let cell = "", quoted = false;
        for (let i = 0; i < line.length; i++) {
          const ch = line[i];
          if (ch === '"' && line[i + 1] === '"' && quoted) { cell += '"'; i++; }
          else if (ch === '"') quoted = !quoted;
          else if (ch === "," && !quoted) { cells.push(cell); cell = ""; }
          else cell += ch;
        }
        cells.push(cell); return cells;
      };
      const headers = parse(lines[0]).map((h) => normalize(h).replaceAll(" ", "_"));
      sourcesSucceeded++;\n      const rows = lines.slice(1).map((line) => {
        const cells = parse(line); const row: Record<string, string> = {};
        headers.forEach((h, i) => row[h] = cells[i] ?? "");
        return row;
      });
      evidence.push(...matchPublicFacilities(rows, target, "HDX Nigeria Health Facilities (2020)")
        .map((m) => ({ ...m, source_url: "https://data.humdata.org/dataset/nigeria-health-facilities" })));
    } catch (error) { errors.push(error instanceof Error ? error.message : "HDX lookup failed"); }

    // OpenStreetMap/Overpass discovery by exact facility name. This is discovery evidence only.
    try {
      const escaped = request.facility_name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").slice(0, 100);
      const query = `[out:json][timeout:12];(node["name"~"${escaped}",i]["amenity"~"hospital|clinic|doctors|pharmacy|dentist|health_post"];way["name"~"${escaped}",i]["amenity"~"hospital|clinic|doctors|pharmacy|dentist|health_post"];relation["name"~"${escaped}",i]["amenity"~"hospital|clinic|doctors|pharmacy|dentist|health_post"];);out center tags;`;
      const response = await fetch("https://overpass-api.de/api/interpreter", {
        method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", "Accept": "application/json" },
        body: new URLSearchParams({ data: query }), signal: AbortSignal.timeout(14000),
      });
      if (!response.ok) throw new Error(`OpenStreetMap HTTP ${response.status}`);
      const payload = await response.json();
      sourcesSucceeded++;\n      const rows = (payload.elements ?? []).map((el: any) => ({
        name: el.tags?.name, city: el.tags?.["addr:city"] ?? el.tags?.["addr:town"] ?? el.tags?.["addr:suburb"] ?? el.tags?.["addr:county"],
        state: el.tags?.["addr:state"], amenity: el.tags?.amenity, healthcare: el.tags?.healthcare,
        osm_id: `${el.type}/${el.id}`, source_url: `https://www.openstreetmap.org/${el.type}/${el.id}`,
      }));
      evidence.push(...matchPublicFacilities(rows, target, "OpenStreetMap").map((m) => ({ ...m, source_url: rows.find((r: any) => r.osm_id === m.source_id)?.source_url ?? m.source_url })));
    } catch (error) { errors.push(error instanceof Error ? error.message : "OpenStreetMap lookup failed"); }

    const unique = Array.from(new Map(evidence.map((item) => [`${item.source}:${item.source_id ?? item.name}`, item])).values())
      .sort((a: any, b: any) => b.score - a.score).slice(0, 10);
    const checkedAt = new Date().toISOString();
    const status = unique.length ? "needs_review" : sourcesSucceeded > 0 ? "no_match" : "registry_unavailable";
    const publicEvidence = {
      outcome: status, official_registry: "NHFR unavailable or no exact match",
      fallback_reason: reason, checked_at: checkedAt,
      candidates: unique, sources: [
        { name: "HDX Nigeria Health Facilities", vintage: "2020", licence: "CC BY 4.0", role: "historical discovery only" },
        { name: "OpenStreetMap", licence: "ODbL", role: "community-mapped discovery only" },
        { name: "GRID3 Nigeria Health Facilities v4.0", url: "https://grid3.org/geospatial-data-nigeria", role: "published national dataset; awaiting a stable machine endpoint integration" },
      ],
      source_errors: errors,
      note: "Public-data candidates are not regulatory verification. No facility has been marked verified. An authorized administrator must review evidence and independently confirm identity and operating status.",
    };
    await admin.from("facility_directory_requests").update({
      registry_status: status, registry_checked_at: checkedAt, registry_evidence: publicEvidence,
      registry_error: unique.length ? "Public-data candidates found; administrator review required." : "No usable public-data candidate found. Request remains unverified.",
      registry_match_score: unique.length ? (unique[0] as any).score : null,
    }).eq("id", requestId);
    await admin.from("audit_events").insert({
      actor_id: user.id, facility_id: request.requesting_facility_id,
      event_type: unique.length ? "facility.public_registry_candidates_found" : sourcesSucceeded > 0 ? "facility.public_registry_no_candidate" : "facility.public_registry_sources_unavailable",
      event_data: { request_id: requestId, candidate_count: unique.length, sources: ["GRID3", "HDX", "OpenStreetMap"], official_registry_reason: reason },
    });
    return json({
      registry_status: status, candidates: unique,
      message: unique.length
        ? "Public facility records found. They are discovery evidence only and require administrator review; no automatic verification was performed."
        : sourcesSucceeded > 0 ? "No facility candidate was found in the public datasets. The request remains unverified." : "NHFR and public datasets are unavailable. The request remains unverified.",
    }, 202);
  };

  if (!apiKey) return await publicFallback("NHFR_API_KEY is not configured");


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
    if (!response.ok) return await publicFallback(`NHFR returned HTTP ${response.status}`);
    payload = await response.json();
  } catch {
    return await publicFallback("NHFR request failed or timed out");
  }

  const { rows, paginated } = unwrapFacilities(payload);
  if (!rows.length) return await publicFallback("NHFR response did not contain a recognized facilities list");

  const matches = matchRegistryFacilities(rows, {
    name: request.facility_name, city: request.city, state: request.state,
  });

  const checkedAt = new Date().toISOString();
  if (matches.length === 0) return await publicFallback("NHFR returned no exact name, locality and state match");
  if (paginated || matches.length !== 1 || !matches[0].id || !matches[0].active || matches[0].inactive) {
    const status = matches.length === 0 ? "no_match" : "needs_review";
    const evidence = matches.slice(0, 5).map((m) => ({
      facility_id: m.id || null, name: m.name, locality: m.city, state: m.state,
      active: m.active, inactive: m.inactive,
    }));
    await admin.from("facility_directory_requests").update({
      registry_status: status, registry_checked_at: new Date().toISOString(),
      registry_evidence: { source: "NHFR", endpoint, candidates: evidence, paginated },
      registry_error: "Registry match is ambiguous, incomplete, or lacks an explicit active status.",
    }).eq("id", requestId);
    return await publicFallback("NHFR returned ambiguous or incomplete match evidence");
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

  await admin.from("facilities").update({
    verification_status: "verified",
    verification_reviewed_at: checkedAt,
    verification_note: "Automatically verified against NHFR using an exact facility name, locality and state match.",
    nhfr_verified_at: checkedAt,
    nhfr_evidence: registryEvidence,
  }).eq("id", facilityId);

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
