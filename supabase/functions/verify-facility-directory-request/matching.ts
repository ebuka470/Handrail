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
    const city = pick(row, ["city", "lga", "locality", "town", "district", "lga_name"]);
    const state = pick(row, ["state_name", "state", "stateName"]);
    const id = pick(row, ["hfr_id", "facility_id", "facilityId", "registry_id", "id", "code", "global_id"]);
    const activeRaw = row.is_active ?? row.active ?? row.status ?? row.functional;
    const activeText = normalize(activeRaw);
    const active = activeRaw === true || activeRaw === 1 || ["active", "operational", "functional", "yes"].includes(activeText);
    const inactive = activeRaw === false || activeRaw === 0 || ["inactive", "closed", "decommissioned", "non functional", "no"].includes(activeText);
    const exact = normalize(name) === normalize(target.name)
      && normalize(city) === normalize(target.city)
      && normalize(state) === normalize(target.state);
    return { row, name, city, state, id, active, inactive, exact };
  }).filter((candidate) => candidate.exact);
}

function similarity(a: string, b: string) {
  const left = normalize(a), right = normalize(b);
  if (!left || !right) return 0;
  if (left === right) return 1;
  const previous = Array.from({ length: right.length + 1 }, (_, i) => i);
  for (let i = 1; i <= left.length; i++) {
    let diagonal = previous[0];
    previous[0] = i;
    for (let j = 1; j <= right.length; j++) {
      const above = previous[j];
      previous[j] = Math.min(previous[j] + 1, previous[j - 1] + 1, diagonal + (left[i - 1] === right[j - 1] ? 0 : 1));
      diagonal = above;
    }
  }
  return 1 - previous[right.length] / Math.max(left.length, right.length);
}

export function matchPublicFacilities(rows: Record<string, any>[], target: RegistryTarget, source: string) {
  return rows.map((row) => {
    const name = pick(row, ["facility_name", "name", "facilityName", "facility"]);
    const city = pick(row, ["lga_name", "lga", "city", "locality", "town", "addr:city", "addr:town", "addr:suburb"]);
    const state = pick(row, ["state_name", "state", "stateName", "addr:state"]);
    const nameScore = similarity(name, target.name);
    const localityScore = city ? similarity(city, target.city) : 0;
    const stateScore = state ? similarity(state, target.state) : 0;
    const locationCompatible = (!state || stateScore >= 0.78) && (!city || localityScore >= 0.68);
    const score = nameScore * 0.78 + localityScore * 0.14 + stateScore * 0.08;
    return {
      source, source_id: pick(row, ["hfr_id", "facility_id", "nhfr_facility_code", "nhfr_uid", "id", "global_id", "@id", "osm_id", "FID"]) || null,
      name, city: city || null, state: state || null, score: Math.round(score * 100),
      name_score: Math.round(nameScore * 100), location_compatible: locationCompatible,
      functional_status: pick(row, ["functional", "status", "operational", "is_active"]) || null,
      facility_type: pick(row, ["type", "category", "amenity", "healthcare"]) || null,
      source_url: row.source_url || null,
    };
  }).filter((candidate) => candidate.name && candidate.name_score >= 72 && candidate.location_compatible)
    .sort((a, b) => b.score - a.score).slice(0, 8);
}
