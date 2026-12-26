import { describe, expect, it } from "vitest";
import { matchRegistryFacilities } from "./matching.ts";

describe("NHFR facility matching", () => {
  it("matches an exact active facility in the registry", () => {
    const matches = matchRegistryFacilities([
      { hfr_id: "HFR-001", facility_name: "Example General Hospital", lga: "Warri", state_name: "Delta", status: "Active" },
      { hfr_id: "HFR-002", facility_name: "Other Clinic", lga: "Warri", state_name: "Delta", status: "Active" },
    ], { name: "Example General Hospital", city: "Warri", state: "Delta" });
    expect(matches).toHaveLength(1);
    expect(matches[0].id).toBe("HFR-001");
    expect(matches[0].active).toBe(true);
  });

  it("does not accept a same-name facility in a different locality", () => {
    const matches = matchRegistryFacilities([
      { hfr_id: "HFR-003", facility_name: "Example General Hospital", lga: "Sapele", state_name: "Delta", status: "Active" },
    ], { name: "Example General Hospital", city: "Warri", state: "Delta" });
    expect(matches).toHaveLength(0);
  });

  it("returns ambiguity rather than choosing between duplicate exact records", () => {
    const matches = matchRegistryFacilities([
      { hfr_id: "HFR-004", facility_name: "Example General Hospital", lga: "Warri", state_name: "Delta", status: "Active" },
      { hfr_id: "HFR-005", facility_name: "Example General Hospital", lga: "Warri", state_name: "Delta", status: "Active" },
    ], { name: "Example General Hospital", city: "Warri", state: "Delta" });
    expect(matches).toHaveLength(2);
  });

  it("matches a second independent facility without cross-matching", () => {
    const matches = matchRegistryFacilities([
      { hfr_id: "HFR-010", facility_name: "Example General Hospital", lga: "Warri", state_name: "Delta", status: "Active" },
      { hfr_id: "HFR-011", facility_name: "Riverside Medical Clinic", lga: "Udu", state_name: "Delta", status: "Active" },
    ], { name: "Riverside Medical Clinic", city: "Udu", state: "Delta" });
    expect(matches).toHaveLength(1);
    expect(matches[0].id).toBe("HFR-011");
  });
});

describe("public facility discovery matching", () => {
  it("ranks a GRID3-style candidate with matching facility name, LGA and state", async () => {
    const { matchPublicFacilities } = await import("./matching.ts");
    const candidates = matchPublicFacilities([
      { facility_name: "Central General Hospital", lga: "Warri South", state: "Delta", nhfr_facility_code: "GRID3-01" },
      { facility_name: "Other Clinic", lga: "Warri South", state: "Delta", nhfr_facility_code: "GRID3-02" },
    ], { name: "Central General Hospital", city: "Warri South", state: "Delta" }, "GRID3");
    expect(candidates).toHaveLength(1);
    expect(candidates[0].score).toBe(100);
    expect(candidates[0].source_id).toBe("GRID3-01");
  });

  it("does not accept a fuzzy name match from a different state", async () => {
    const { matchPublicFacilities } = await import("./matching.ts");
    const candidates = matchPublicFacilities([
      { name: "Central General Hospital", lga_name: "Warri South", state_name: "Edo" },
    ], { name: "Central General Hospital", city: "Warri South", state: "Delta" }, "HDX");
    expect(candidates).toHaveLength(0);
  });

  it("keeps public matches as candidates rather than assigning official verification", async () => {
    const { matchPublicFacilities } = await import("./matching.ts");
    const candidates = matchPublicFacilities([
      { name: "Central General Hospitl", lga_name: "Warri South", state_name: "Delta", functional: "Unknown" },
    ], { name: "Central General Hospital", city: "Warri South", state: "Delta" }, "HDX");
    expect(candidates.length).toBeGreaterThan(0);
    expect(candidates[0].source).toBe("HDX");
    expect(candidates[0].score).toBeLessThan(100);
  });
});
