type FhirAttachmentInput = {
  id: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  dataBase64: string;
};

type FhirInput = {
  handoff: { id: string; status: string; created_at: string; current_version: number };
  version: {
    id: string; version_number: number; referral_reason: string; clinical_summary: string | null;
    history_of_presenting_illness: string | null; relevant_history: string | null;
    medications: string | null; allergies: string | null; observations: Record<string, unknown>;
    requested_action: string | null; urgency: string; created_at: string;
    reviewed_at: string | null;
  };
  patient: {
    id: string; given_name: string; family_name: string; date_of_birth: string | null;
    sex: string | null; local_reference: string | null;
  };
  sender: { id: string; name: string; facility_type?: string };
  recipient: { id: string; name: string; facility_type?: string };
  documents: FhirAttachmentInput[];
};

function escapeXhtml(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&apos;").replace(/\n/g, "<br/>");
}
function section(title: string, value: unknown) {
  const text = value == null || value === "" ? "Not recorded" : typeof value === "string" ? value : JSON.stringify(value, null, 2);
  return {
    title,
    text: {
      status: "generated",
      div: `<div xmlns="http://www.w3.org/1999/xhtml">${escapeXhtml(text)}</div>`,
    },
  };
}

export function buildHandoffFhirBundle(input: FhirInput) {
  const patientRef = `Patient/${input.patient.id}`;
  const senderRef = `Organization/${input.sender.id}`;
  const recipientRef = `Organization/${input.recipient.id}`;
  const patient = {
    resourceType: "Patient",
    id: input.patient.id,
    identifier: input.patient.local_reference ? [{
      system: "https://handrail.app/identifiers/facility-local-reference",
      value: input.patient.local_reference,
    }] : undefined,
    name: [{ use: "official", family: input.patient.family_name, given: [input.patient.given_name] }],
    birthDate: input.patient.date_of_birth || undefined,
    gender: input.patient.sex?.toLowerCase() === "male" ? "male"
      : input.patient.sex?.toLowerCase() === "female" ? "female"
      : input.patient.sex ? "other" : "unknown",
  };
  const sender = {
    resourceType: "Organization",
    id: input.sender.id,
    name: input.sender.name,
    type: [{ text: input.sender.facility_type || "Healthcare facility" }],
  };
  const recipient = {
    resourceType: "Organization",
    id: input.recipient.id,
    name: input.recipient.name,
    type: [{ text: input.recipient.facility_type || "Healthcare facility" }],
  };
  const serviceStatus = input.handoff.status === "cancelled" ? "revoked"
    : input.handoff.status === "closed" ? "completed"
    : input.handoff.status === "draft" ? "draft" : "active";
  const priority = input.version.urgency === "emergency" ? "stat"
    : input.version.urgency === "urgent" ? "urgent"
    : input.version.urgency === "soon" ? "asap" : "routine";
  const serviceRequest = {
    resourceType: "ServiceRequest",
    id: input.handoff.id,
    status: serviceStatus,
    intent: "order",
    priority,
    code: { text: "Clinical referral" },
    subject: { reference: patientRef },
    requester: { reference: senderRef, display: input.sender.name },
    performer: [{ reference: recipientRef, display: input.recipient.name }],
    reasonCode: [{ text: input.version.referral_reason }],
    note: input.version.clinical_summary ? [{ text: input.version.clinical_summary }] : undefined,
    authoredOn: input.version.created_at,
  };
  const composition = {
    resourceType: "Composition",
    id: input.version.id,
    status: input.version.reviewed_at ? "final" : "preliminary",
    type: { text: "Clinical handoff" },
    subject: { reference: patientRef },
    date: input.version.created_at,
    author: [{ reference: senderRef, display: input.sender.name }],
    title: `Handrail clinical handoff — version ${input.version.version_number}`,
    confidentiality: "R",
    section: [
      section("Referral reason", input.version.referral_reason),
      section("Clinical summary", input.version.clinical_summary),
      section("History of presenting illness", input.version.history_of_presenting_illness),
      section("Relevant history", input.version.relevant_history),
      section("Medications", input.version.medications),
      section("Allergies", input.version.allergies),
      section("Observations", input.version.observations),
      section("Requested action", input.version.requested_action),
      section("Clinician-recorded urgency", input.version.urgency),
    ],
  };
  const entries: { fullUrl: string; resource: Record<string, unknown> }[] = [
    { fullUrl: `urn:uuid:${input.patient.id}`, resource: patient },
    { fullUrl: `urn:uuid:${input.sender.id}`, resource: sender },
    { fullUrl: `urn:uuid:${input.recipient.id}`, resource: recipient },
    { fullUrl: `urn:uuid:${input.handoff.id}`, resource: serviceRequest },
    { fullUrl: `urn:uuid:${input.version.id}`, resource: composition },
  ];
  for (const doc of input.documents) {
    const documentReference = {
      resourceType: "DocumentReference",
      id: doc.id,
      status: "current",
      docStatus: input.version.reviewed_at ? "final" : "preliminary",
      subject: { reference: patientRef },
      date: input.version.created_at,
      content: [{
        attachment: {
          contentType: doc.mimeType,
          title: doc.fileName,
          size: doc.fileSize,
          data: doc.dataBase64,
        },
      }],
    };
    entries.push({ fullUrl: `urn:uuid:${doc.id}`, resource: documentReference });
  }
  return {
    resourceType: "Bundle",
    id: `${input.handoff.id}-v${input.version.version_number}`,
    identifier: {
      system: "https://handrail.app/identifiers/handoff-version",
      value: `${input.handoff.id}:v${input.version.version_number}`,
    },
    type: "collection",
    timestamp: new Date().toISOString(),
    entry: entries,
  };
}
