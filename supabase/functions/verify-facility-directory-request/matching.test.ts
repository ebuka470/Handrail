import { assertEquals } from "jsr:@std/assert@1";
import { matchRegistryFacilities } from "./matching.ts";

Deno.test("matches an exact active facility in registry", () => {
  const matches = matchRegistryFacilities([
    { hfr_id: "HFR-001", facility_name: "Example General Hospital", lga: "Warri", state_name: "Delta", status: "Active" },
    { hfr_id: "HFR-002", facility_name: "Other Clinic", lga: "Warri", state_name: "Delta", status: "Active" },
  ], { name: "Example General Hospital", city: "Warri", state: "Delta" });
  assertEquals(matches.length, 1);
  assertEquals(matches[0].id, "HFR-001");
  assertEquals(matches[0].active, true);
});

Deno.test("does not accept a same-name facility in a different locality", () => {
  const matches = matchRegistryFacilities([
    { hfr_id: "HFR-003", facility_name: "Example General Hospital", lga: "Sapele", state_name: "Delta", status: "Active" },
  ], { name: "Example General Hospital", city: "Warri", state: "Delta" });
  assertEquals(matches.length, 0);
});

Deno.test("returns ambiguity rather than choosing between duplicate exact records", () => {
  const matches = matchRegistryFacilities([
    { hfr_id: "HFR-004", facility_name: "Example General Hospital", lga: "Warri", state_name: "Delta", status: "Active" },
    { hfr_id: "HFR-005", facility_name: "Example General Hospital", lga: "Warri", state_name: "Delta", status: "Active" },
  ], { name: "Example General Hospital", city: "Warri", state: "Delta" });
  assertEquals(matches.length, 2);
});

Deno.test("matches a second independent facility without cross-matching", () => {
  const matches = matchRegistryFacilities([
    { hfr_id: "HFR-010", facility_name: "Example General Hospital", lga: "Warri", state_name: "Delta", status: "Active" },
    { hfr_id: "HFR-011", facility_name: "Riverside Medical Clinic", lga: "Udu", state_name: "Delta", status: "Active" },
  ], { name: "Riverside Medical Clinic", city: "Udu", state: "Delta" });
  assertEquals(matches.length, 1);
  assertEquals(matches[0].id, "HFR-011");
});
