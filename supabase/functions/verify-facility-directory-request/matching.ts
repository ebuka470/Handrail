export const normalize = (value: unknown) =>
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

export type RegistryTarget = { name: string; city: string; state: string };

export function matchRegistryFacilities(rows: Record<string, any>[], target: RegistryTarget) {
  return rows.map((row) => {
    const name = pick(row, ["facility_name", "name", "facilityName", "facility"]);
    const city = pick(row, ["city", "lga", "locality", "town", "district"]);
    const state = pick(row, ["state_name", "state", "stateName"]);
    const id = pick(row, ["hfr_id", "facility_id", "facilityId", "registry_id", "id", "code"]);
    const activeRaw = row.is_active ?? row.active ?? row.status;
    const activeText = normalize(activeRaw);
    const active = activeRaw === true || activeRaw === 1 || ["active", "operational", "functional"].includes(activeText);
    const inactive = activeRaw === false || activeRaw === 0 || ["inactive", "closed", "decommissioned", "non operational"].includes(activeText);
    const exact = normalize(name) === normalize(target.name)
      && normalize(city) === normalize(target.city)
      && normalize(state) === normalize(target.state);
    return { row, name, city, state, id, active, inactive, exact };
  }).filter((candidate) => candidate.exact);
}
