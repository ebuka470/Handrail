import { describe, expect, it } from "vitest";
import { buildHandoffFhirBundle } from "./fhir-export";

const fixture = {
  handoff: {
    id: "10000000-0000-4000-8000-000000000001",
    status: "dispatched",
    created_at: "2026-12-25T10:00:00.000Z",
    current_version: 2,
  },
  version: {
    id: "20000000-0000-4000-8000-000000000002",
    version_number: 2,
    referral_reason: "Synthetic referral reason",
    clinical_summary: "Synthetic summary",
    history_of_presenting_illness: null,
    relevant_history: null,
    medications: null,
    allergies: null,
    observations: { pulse: "synthetic" },
    requested_action: "Review",
    urgency: "urgent",
    created_at: "2026-12-25T10:00:00.000Z",
    reviewed_at: "2026-12-25T10:05:00.000Z",
  },
  patient: {
    id: "30000000-0000-4000-8000-000000000003",
    given_name: "Synthetic",
    family_name: "Patient",
    date_of_birth: "2000-01-01",
    sex: "female",
    local_reference: "SYN-001",
  },
  sender: { id: "40000000-0000-4000-8000-000000000004", name: "Synthetic Sender Facility" },
  recipient: { id: "50000000-0000-4000-8000-000000000005", name: "Synthetic Recipient Facility" },
  documents: [{
    id: "60000000-0000-4000-8000-000000000006",
    fileName: "synthetic.pdf",
    mimeType: "application/pdf",
    fileSize: 5,
    dataBase64: "c3ludGg=",
  }],
};

describe("FHIR R4 handoff export", () => {
  it("creates a collection Bundle with linked clinical resources", () => {
    const bundle = buildHandoffFhirBundle(fixture);
    expect(bundle.resourceType).toBe("Bundle");
    expect(bundle.type).toBe("collection");
    const resources = bundle.entry.map(entry => entry.resource.resourceType);
    expect(resources).toEqual(["Patient", "Organization", "Organization", "ServiceRequest", "Composition", "DocumentReference"]);
  });

  it("uses Bundle fullUrl URNs for internal references", () => {
    const bundle = buildHandoffFhirBundle(fixture);
    const patientUrl = bundle.entry.find(entry => entry.resource.resourceType === "Patient")?.fullUrl;
    const service = bundle.entry.find(entry => entry.resource.resourceType === "ServiceRequest")?.resource as { subject: { reference: string } };
    expect(service.subject.reference).toBe(patientUrl);
  });

  it("marks reviewed content final and preserves source attachment data", () => {
    const bundle = buildHandoffFhirBundle(fixture);
    const composition = bundle.entry.find(entry => entry.resource.resourceType === "Composition")?.resource;
    const document = bundle.entry.find(entry => entry.resource.resourceType === "DocumentReference")?.resource;
    expect(composition?.status).toBe("final");
    expect(document?.docStatus).toBe("final");
    const content = document?.content as { attachment: { data: string; contentType: string } }[];
    expect(content[0].attachment.data).toBe("c3ludGg=");
    expect(content[0].attachment.contentType).toBe("application/pdf");
  });

  it("does not label unreviewed handoffs as final", () => {
    const bundle = buildHandoffFhirBundle({
      ...fixture,
      version: { ...fixture.version, reviewed_at: null },
    });
    const composition = bundle.entry.find(entry => entry.resource.resourceType === "Composition")?.resource;
    expect(composition?.status).toBe("preliminary");
  });
});
