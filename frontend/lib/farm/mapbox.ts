import type { FeatureCollection, MultiPolygon, Polygon } from "geojson";
import { FarmToolError } from "./errors";

const BASE = "https://api.mapbox.com";
const cache = new Map<string, { until: number; value: unknown }>();
const DAY = 24 * 60 * 60 * 1000;

async function call<T>(path: string, params: Record<string, string>): Promise<T> {
  const token = process.env.MAPBOX_ACCESS_TOKEN;
  if (!token) throw new FarmToolError("Place search and travel times are not set up on this server.");
  const query = new URLSearchParams(params).toString();
  const key = `${path}?${query}`;
  const hit = cache.get(key);
  if (hit && hit.until > Date.now()) return hit.value as T;
  let response: Response;
  try {
    response = await fetch(`${BASE}${path}?${query}&access_token=${encodeURIComponent(token)}`, {
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    // Never pass the original error on: its message can hold the address and token.
    throw new FarmToolError("Mapbox did not answer. Try again in a moment.");
  }
  if (!response.ok) throw new FarmToolError(`Mapbox could not answer that request (status ${response.status}).`);
  const value = (await response.json()) as T;
  if (cache.size > 500) cache.clear();
  cache.set(key, { until: Date.now() + DAY, value });
  return value;
}

export type Place = { name: string; context: string; lon: number; lat: number };

type GeocodeResponse = {
  features: {
    geometry: { coordinates: [number, number] };
    properties: { name?: string; place_formatted?: string };
  }[];
};

const toPlaces = (response: GeocodeResponse): Place[] =>
  response.features.map((f) => ({
    name: f.properties.name ?? "Unnamed place",
    context: f.properties.place_formatted ?? "",
    lon: Math.round(f.geometry.coordinates[0] * 1e4) / 1e4,
    lat: Math.round(f.geometry.coordinates[1] * 1e4) / 1e4,
  }));

export async function searchPlaces(query: string, countryIso2?: string): Promise<Place[]> {
  const response = await call<GeocodeResponse>("/search/geocode/v6/forward", {
    q: query.slice(0, 200),
    limit: "5",
    language: "en",
    // Mainland sub-Saharan Africa and Madagascar.
    bbox: "-18,-35,52,28",
    types: "place,locality,neighborhood,district,region",
    ...(countryIso2 ? { country: countryIso2 } : {}),
  });
  return toPlaces(response);
}

export async function placeAt(lon: number, lat: number): Promise<Place[]> {
  const response = await call<GeocodeResponse>("/search/geocode/v6/reverse", {
    longitude: lon.toFixed(3),
    latitude: lat.toFixed(3),
    language: "en",
    types: "place",
  });
  return toPlaces(response);
}

export async function travelTimeOutline(
  lon: number,
  lat: number,
  profile: string,
  minutes: number,
): Promise<Polygon | MultiPolygon> {
  if (!(minutes >= 5 && minutes <= 60)) throw new FarmToolError("Travel time must be between 5 and 60 minutes.");
  const response = await call<FeatureCollection>(
    `/isochrone/v1/mapbox/${encodeURIComponent(profile)}/${lon.toFixed(4)},${lat.toFixed(4)}`,
    { contours_minutes: String(minutes), polygons: "true", denoise: "1", generalize: "300" },
  );
  const geometry = response.features[0]?.geometry;
  if (geometry?.type !== "Polygon" && geometry?.type !== "MultiPolygon")
    throw new FarmToolError("Mapbox found no roads to travel on from that point.");
  return geometry;
}
