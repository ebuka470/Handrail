import { supabase } from "./supabase";

export type Workspace = {
  userId: string;
  displayName: string;
  email: string;
  facilityId: string;
  facilityName: string;
  role: "owner" | "admin" | "clinician" | "coordinator" | "viewer";
};

export type HandoffRecord = {
  id: string;
  status: string;
  current_version: number;
  created_at: string;
  dispatched_at: string | null;
  sender_facility_id: string;
  recipient_facility_id: string;
  sender: { name: string } | null;
  recipient: { name: string } | null;
  patient: { local_reference: string | null } | null;
  versions: Array<{ id: string; version_number: number; referral_reason: string; clinical_summary: string | null; urgency: string; created_at: string; documents?: Array<{id:string;file_name:string;mime_type:string;file_size:number;status:string}> }>;
  acknowledgements: Array<{ id: string; handoff_version_id: string; acknowledged_at: string }>;
};

export type FollowupRecord = {
  id: string;
  handoff_id: string;
  facility_id: string;
  event_type: string;
  message: string;
  created_at: string;
};

function client() {
  if (!supabase) throw new Error("Supabase is not configured. Add the project URL and publishable key to the app environment.");
  return supabase;
}

export async function signIn(email: string, password: string) {
  const { data, error } = await client().auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data.session;
}

export async function signOut() {
  const { error } = await client().auth.signOut();
  if (error) throw error;
}

export async function getWorkspace(): Promise<Workspace> {
  const sb = client();
  const { data: { user }, error: authError } = await sb.auth.getUser();
  if (authError || !user) throw new Error("Your session has expired. Sign in again.");
  const [{ data: profile, error: profileError }, { data: memberships, error: membershipError }] = await Promise.all([
    sb.from("profiles").select("display_name,email").eq("id", user.id).maybeSingle(),
    sb.from("facility_memberships")
      .select("facility_id,role,facilities!inner(id,name)")
      .eq("user_id", user.id).eq("active", true).order("created_at", { ascending: true })
  ]);
  if (profileError) throw profileError;
  if (membershipError) throw membershipError;
  const membership = memberships?.[0] as any;
  if (!membership) throw new Error("This account has no active facility membership. Ask a facility administrator to provision access.");
  const facility = Array.isArray(membership.facilities) ? membership.facilities[0] : membership.facilities;
  if (!facility?.id) throw new Error("Your facility workspace could not be loaded.");
  return {
    userId: user.id,
    displayName: profile?.display_name || user.email?.split("@")[0] || "Staff member",
    email: user.email || profile?.email || "",
    facilityId: membership.facility_id,
    facilityName: facility.name,
    role: membership.role
  };
}

export async function getFacilities(excludeId: string) {
  const { data, error } = await client().from("facilities")
    .select("id,name,facility_type,city,state,country,verification_status")
    .neq("id", excludeId).eq("verification_status", "verified")
    .order("name");
  if (error) throw error;
  return data || [];
}

export async function getPatients(facilityId: string) {
  const { data, error } = await client().from("patients")
    .select("id,local_reference").eq("facility_id", facilityId)
    .is("archived_at", null).order("created_at", { ascending: false });
  if (error) throw error;
  return data || [];
}

export async function getHandoffs(facilityId: string): Promise<HandoffRecord[]> {
  const { data, error } = await client().from("handoffs")
    .select(`id,status,current_version,created_at,dispatched_at,sender_facility_id,recipient_facility_id,
      sender:facilities!handoffs_sender_facility_id_fkey(name),
      recipient:facilities!handoffs_recipient_facility_id_fkey(name),
      patient:patients!handoffs_patient_id_fkey(local_reference),
      versions:handoff_versions(id,version_number,referral_reason,clinical_summary,urgency,created_at,documents(id,file_name,mime_type,file_size,status)),
      acknowledgements(id,handoff_version_id,acknowledged_at)`)
    .or(`sender_facility_id.eq.${facilityId},recipient_facility_id.eq.${facilityId}`)
    .order("created_at", { ascending: false }).limit(100);
  if (error) throw error;
  return (data || []) as unknown as HandoffRecord[];
}

export async function getFollowups(handoffIds: string[]): Promise<FollowupRecord[]> {
  if (!handoffIds.length) return [];
  const { data, error } = await client().from("handoff_followups")
    .select("id,handoff_id,facility_id,event_type,message,created_at")
    .in("handoff_id", handoffIds).order("created_at", { ascending: false }).limit(100);
  if (error) throw error;
  return data || [];
}

export async function createAndDispatchHandoff(input: {
  patientId: string;
  recipientFacilityId: string;
  reason: string;
  summary: string;
  allergies: string;
  medications: string;
  urgency: string;
}) {
  const sb = client();
  const { data: handoffId, error: createError } = await sb.rpc("create_handoff", {
    patient_id: input.patientId,
    recipient_facility_id: input.recipientFacilityId,
    referral_reason: input.reason,
    clinical_summary: input.summary || null,
    history_of_presenting_illness: null,
    relevant_history: null,
    medications: input.medications || null,
    allergies: input.allergies || null,
    observations: {},
    requested_action: null,
    urgency: input.urgency.toLowerCase()
  });
  if (createError) throw createError;
  const { error: approveError } = await sb.rpc("approve_handoff_version", {
    target_handoff: handoffId,
    target_version: 1
  });
  if (approveError) throw approveError;
  const { error: dispatchError } = await sb.rpc("dispatch_handoff", { target_handoff: handoffId });
  if (dispatchError) throw dispatchError;
  return handoffId as string;
}

export async function acknowledgeReceipt(input: {
  handoffId: string;
  versionNumber: number;
  clientEventId: string;
}) {
  const { error } = await client().rpc("acknowledge_handoff_synced", {
    target_handoff: input.handoffId,
    target_version: input.versionNumber,
    client_event_id: input.clientEventId,
    acknowledgement_note: "Receipt acknowledged by authenticated receiving-facility staff. This confirms receipt only."
  });
  if (error) throw error;
}

export async function addFollowup(input: {
  handoffId: string;
  handoffVersionId: string;
  facilityId: string;
  userId: string;
  eventType: "clarification_request" | "clarification_response" | "status_update" | "action_recorded";
  message: string;
}) {
  const { error } = await client().from("handoff_followups").insert({
    handoff_id: input.handoffId,
    handoff_version_id: input.handoffVersionId,
    facility_id: input.facilityId,
    created_by: input.userId,
    event_type: input.eventType,
    message: input.message
  });
  if (error) throw error;
}


export type TransferPreview = {
  status: string;
  sender_facility: string;
  recipient_facility: string;
  referral_type: string;
  urgency: string;
  supporting_documents: number;
  expires_at: string;
  guest_access_enabled: boolean;
  identity_assurance: string;
};

export async function createTransferForHandoff(handoffId: string) {
  const { data, error } = await client().functions.invoke("create-handoff-transfer", {
    body: { handoff_id: handoffId, expires_in_hours: 24, guest_access_enabled: false }
  });
  if (error) throw error;
  return data as { transfer_id: string; locator: string; passcode: string; expires_at: string; guest_access_enabled: false };
}

export async function previewTransfer(locator: string) {
  const { data, error } = await client().functions.invoke("resolve-handoff-transfer", {
    body: { action: "preview", locator }
  });
  if (error) throw error;
  return data as TransferPreview;
}

export async function unlockTransfer(locator: string, passcode: string) {
  const { data, error } = await client().functions.invoke("resolve-handoff-transfer", {
    body: { action: "unlock", locator, passcode }
  });
  if (error) throw error;
  return data as { status: "authorized"; grant_token: string; expires_at: string; assurance: string };
}

export function subscribeWorkspace(facilityId: string, onChange: () => void) {
  const sb = client();
  const channel = sb.channel(`handrail-workspace-${facilityId}`)
    .on("postgres_changes", { event: "*", schema: "public", table: "handoffs" }, onChange)
    .on("postgres_changes", { event: "*", schema: "public", table: "handoff_followups" }, onChange)
    .on("postgres_changes", { event: "*", schema: "public", table: "acknowledgements" }, onChange)
    .subscribe();
  return () => { void sb.removeChannel(channel); };
}
