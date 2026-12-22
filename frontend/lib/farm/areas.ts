import { readFileSync } from "node:fs";
import path from "node:path";
import type { FeatureCollection, MultiPolygon, Polygon } from "geojson";
import { FarmToolError } from "./errors";
import { travelTimeOutline } from "./mapbox";
import { getStore, type Store } from "./store";
import type { Area, AreaRecord, AreaRef } from "./types";

export const REGION_ID = "SSA";
export const REGION_NAME = "Sub-Saharan Africa";
const KIND = ["country", "admin1", "admin2"] as const;

export function parentChain(store: Store, record: AreaRecord): AreaRecord[] {
  const chain: AreaRecord[] = [];
  let parent = record.parent ? store.areaById.get(record.parent) : undefined;
  while (parent) {
    chain.push(parent);
    parent = parent.parent ? store.areaById.get(parent.parent) : undefined;
  }
  return chain;
}

export function fullName(store: Store, record: AreaRecord): string {
  return [record.name, ...parentChain(store, record).map((p) => p.name)].join(", ");
}

export function fromRecord(store: Store, record: AreaRecord): Area {
  return {
    id: record.id,
    name: record.name,
    kind: KIND[record.level],
    fullName: fullName(store, record),
    isos: [record.iso],
    bbox: record.bbox,
    centre: record.centre,
    cells: store.weightCells.subarray(record.offset, record.offset + record.count),
    weights: store.weightValues.subarray(record.offset, record.offset + record.count),
  };
}

/**
 * Turn an area id into cells and weights. Ids are self-contained, so the
 * assistant, the map and MCP clients can all pass them around:
 *   SSA, ETH, MWI-2-6, circle:34.3,-14.4,25, travel:34.3,-14.4,driving,45
 */
export async function getArea(id: string): Promise<Area> {
  const store = getStore();
  const clean = id.trim();
  if (clean === REGION_ID) {
    return {
      id: REGION_ID,
      name: REGION_NAME,
      kind: "region",
      fullName: REGION_NAME,
      isos: store.areas.filter((a) => a.level === 0).map((a) => a.iso),
      bbox: [-17.6, -34.9, 51.5, 27.4],
      centre: [20, 0],
      cells: Uint32Array.from({ length: store.count }, (_, i) => i),
      weights: new Float32Array(store.count).fill(1),
    };
  }
  const record = store.areaById.get(clean);
  if (record) return fromRecord(store, record);

  const circle = /^circle:(-?[\d.]+),(-?[\d.]+),([\d.]+)$/.exec(clean);
  if (circle) {
    const [lon, lat, km] = circle.slice(1).map(Number);
    if (!(km >= 1 && km <= 300)) throw new FarmToolError("A circle must be between 1 and 300 km in radius.");
    return shapeArea(store, clean, "circle", `Within ${km} km of ${coordinates(lon, lat)}`, circleOutline(lon, lat, km), [lon, lat]);
  }
  const travel = /^travel:(-?[\d.]+),(-?[\d.]+),(driving|walking|cycling),(\d+)$/.exec(clean);
  if (travel) {
    const [lon, lat] = [Number(travel[1]), Number(travel[2])];
    const minutes = Number(travel[4]);
    const outline = await travelTimeOutline(lon, lat, travel[3], minutes);
    return shapeArea(store, clean, "travel_time", `Within ${minutes} minutes ${travel[3]} of ${coordinates(lon, lat)}`, outline, [lon, lat]);
  }
  throw new FarmToolError(`There is no area with the id "${clean}". Use resolve_place to find one.`);
}

export function coordinates(lon: number, lat: number): string {
  const part = (v: number, plus: string, minus: string) => `${Math.abs(v).toFixed(2)}°${v < 0 ? minus : plus}`;
  return `${part(lat, "N", "S")}, ${part(lon, "E", "W")}`;
}

export function toRef(area: Area): AreaRef {
  const { id, name, kind, fullName, bbox, centre, outline } = area;
  return { id, name, kind, fullName, bbox, centre, ...(outline ? { outline } : {}) };
}

/* ---------- shapes that are not administrative areas ---------- */

function circleOutline(lon: number, lat: number, km: number): Polygon {
  const ring: [number, number][] = [];
  const dLat = km / 111.32;
  const dLon = dLat / Math.max(0.1, Math.cos((lat * Math.PI) / 180));
  for (let i = 0; i <= 64; i++) {
    const a = (i / 64) * 2 * Math.PI;
    ring.push([lon + dLon * Math.cos(a), lat + dLat * Math.sin(a)]);
  }
  return { type: "Polygon", coordinates: [ring] };
}

export function insideRings(x: number, y: number, rings: number[][][]): boolean {
  let inside = false;
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i];
      const [xj, yj] = ring[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
  }
  return inside;
}

/** Share of each cell inside a shape, measured on a 10 x 10 grid of points. */
function shapeArea(
  store: Store,
  id: string,
  kind: "circle" | "travel_time",
  name: string,
  outline: Polygon | MultiPolygon,
  centre: [number, number],
): Area {
  const polygons = outline.type === "Polygon" ? [outline.coordinates] : outline.coordinates;
  let [west, south, east, north] = [180, 90, -180, -90];
  for (const rings of polygons)
    for (const [x, y] of rings[0]) {
      west = Math.min(west, x);
      east = Math.max(east, x);
      south = Math.min(south, y);
      north = Math.max(north, y);
    }
  const size = store.cellSize;
  const cells: number[] = [];
  const weights: number[] = [];
  const steps = 10;
  for (let i = 0; i < store.count; i++) {
    const x0 = store.lon[i] - size / 2;
    const y0 = store.lat[i] - size / 2;
    if (x0 > east || x0 + size < west || y0 > north || y0 + size < south) continue;
    let hits = 0;
    for (let a = 0; a < steps; a++)
      for (let b = 0; b < steps; b++) {
        const x = x0 + ((a + 0.5) / steps) * size;
        const y = y0 + ((b + 0.5) / steps) * size;
        if (polygons.some((rings) => insideRings(x, y, rings))) hits++;
      }
    if (hits > 0) {
      cells.push(i);
      weights.push(hits / steps ** 2);
    }
  }
  if (cells.length === 0)
    throw new FarmToolError("The maps hold no farms there: it may be outside sub-Saharan Africa, or have no mapped cropland.");
  const isos = new Set<string>();
  const wanted = new Set(cells);
  for (const area of store.areas) {
    if (area.level !== 0) continue;
    if (area.bbox[0] > east || area.bbox[2] < west || area.bbox[1] > north || area.bbox[3] < south) continue;
    for (let k = area.offset; k < area.offset + area.count; k++)
      if (wanted.has(store.weightCells[k])) {
        isos.add(area.iso);
        break;
      }
  }
  const countries = [...isos].map((iso) => store.areaById.get(iso)?.name).filter(Boolean);
  return {
    id,
    name,
    kind,
    fullName: countries.length ? `${name} (${countries.join(", ")})` : name,
    isos: [...isos],
    bbox: [west, south, east, north],
    centre,
    cells: Uint32Array.from(cells),
    weights: Float32Array.from(weights),
    outline,
  };
}

/* ---------- finding areas by name ---------- */

export function normaliseName(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\b(the|region|regional|province|district|state|county|zone|department|departement|cercle|woreda|lga|of)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const ALIASES: Record<string, string> = {
  "ivory coast": "CIV",
  "cote d ivoire": "CIV",
  drc: "COD",
  "democratic republic congo": "COD",
  "congo kinshasa": "COD",
  "congo brazzaville": "COG",
  swaziland: "SWZ",
  "united republic tanzania": "TZA",
  "sub saharan africa": REGION_ID,
  africa: REGION_ID,
  ssa: REGION_ID,
};

function editDistance(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 2) return 3;
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++)
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    previous = current;
  }
  return previous[b.length];
}

export type Match = { id: string; name: string; level: string; within: string; quality: "exact" | "close" };

export function findAreas(query: string, country?: string, limit = 8): Match[] {
  const store = getStore();
  const wanted = normaliseName(query);
  if (!wanted) return [];
  const alias = ALIASES[wanted];
  if (alias === REGION_ID)
    return [{ id: REGION_ID, name: REGION_NAME, level: "region", within: "", quality: "exact" }];
  const inCountry = country ? findCountry(country) : undefined;
  const scored: { record: AreaRecord; score: number }[] = [];
  for (const record of store.areas) {
    if (inCountry && record.iso !== inCountry) continue;
    const name = normaliseName(record.name);
    let score = 0;
    if (record.id === alias || (record.level === 0 && record.iso.toLowerCase() === wanted)) score = 100;
    else if (name === wanted) score = 95;
    else if (name.split(" ").includes(wanted) || (name.length > 3 && ` ${wanted} `.includes(` ${name} `))) score = 70;
    else if (wanted.length >= 4 && name.startsWith(wanted)) score = 65;
    else if (wanted.length >= 5 && editDistance(name, wanted) <= (wanted.length > 7 ? 2 : 1)) score = 55;
    if (score) scored.push({ record, score: score - record.level });
  }
  const best = scored.sort((a, b) => b.score - a.score || a.record.id.localeCompare(b.record.id));
  const exact = best.filter((m) => m.score >= 90);
  return (exact.length ? exact : best).slice(0, limit).map(({ record, score }) => ({
    id: record.id,
    name: record.name,
    level: ["country", "first level (region, state or province)", "second level (district, zone or county)"][record.level],
    within: parentChain(store, record).map((p) => p.name).join(", "),
    quality: score >= 90 ? "exact" : "close",
  }));
}

export function findCountry(value: string): string | undefined {
  const store = getStore();
  const wanted = normaliseName(value);
  if (ALIASES[wanted] && ALIASES[wanted] !== REGION_ID) return ALIASES[wanted];
  return store.areas.find(
    (a) => a.level === 0 && (a.iso === value.trim().toUpperCase() || normaliseName(a.name) === wanted),
  )?.iso;
}

/* ---------- finding the area at a point ---------- */

type Outlines = { id: string; bbox: [number, number, number, number]; polygons: number[][][][] }[];
const outlineCache = new Map<string, Outlines>();

function outlines(file: string): Outlines {
  let list = outlineCache.get(file);
  if (!list) {
    const folder = path.join(process.cwd(), "public", "geo");
    const collection = JSON.parse(
      readFileSync(path.join(/*turbopackIgnore: true*/ folder, file), "utf8"),
    ) as FeatureCollection<Polygon | MultiPolygon, { id: string }>;
    const { areaById } = getStore();
    list = collection.features.map((f) => ({
      id: f.properties.id,
      bbox: areaById.get(f.properties.id)!.bbox,
      polygons: f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates,
    }));
    outlineCache.set(file, list);
  }
  return list;
}

function outlineAt(file: string, lon: number, lat: number): AreaRecord | undefined {
  const hit = outlines(file).find(
    ({ bbox, polygons }) =>
      lon >= bbox[0] && lon <= bbox[2] && lat >= bbox[1] && lat <= bbox[3] &&
      polygons.some((rings) => insideRings(lon, lat, rings)),
  );
  return hit && getStore().areaById.get(hit.id);
}

/** The smallest administrative area a point lies in. */
export function areaAtPoint(lon: number, lat: number): AreaRecord | undefined {
  const country = outlineAt("adm0.json", lon, lat);
  if (!country) return undefined;
  return outlineAt(`adm2/${country.iso}.json`, lon, lat) ?? outlineAt("adm1.json", lon, lat) ?? country;
}
