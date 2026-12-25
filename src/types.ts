export type Facility = { id:string; name:string; facility_type:string; city:string|null; state:string|null; verification_status?:"unverified"|"pending_review"|"verified"|"rejected" };
export type Patient = { id:string; given_name:string; family_name:string; date_of_birth:string|null; sex:string|null; local_reference:string|null; facility_id:string };
export type Handoff = {
  id:string; status:"draft"|"dispatched"|"in_transit"|"received"|"acknowledged"|"closed"|"cancelled";
  current_version:number; created_at:string; updated_at:string; dispatched_at:string|null;
  sender_facility_id:string; recipient_facility_id:string; patient_id:string;
  patient?:Patient; sender?:Facility; recipient?:Facility;
};
export type HandoffVersion = {
  id:string; handoff_id:string; version_number:number; referral_reason:string; clinical_summary:string|null;
  history_of_presenting_illness:string|null; relevant_history:string|null; medications:string|null;
  allergies:string|null; observations:Record<string,unknown>; requested_action:string|null; urgency:string; created_at:string;
  reviewed_by:string|null; reviewed_at:string|null; revision_reason:string|null;
};
export type DocumentRow = { id:string; file_name:string; mime_type:string; file_size:number; storage_path:string; created_at:string; status:string };
