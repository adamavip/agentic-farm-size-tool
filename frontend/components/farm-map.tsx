"use client";

import { useEffect, useRef, useState } from "react";
import mapboxgl from "mapbox-gl";
import "mapbox-gl/dist/mapbox-gl.css";
import type { Feature, FeatureCollection, Geometry } from "geojson";
import type { AreaRef } from "@/lib/farm/types";

export const LAYERS = {
  median: { label: "Median farm size", unit: "ha" },
  density: { label: "Number of farms", unit: "farms per 10 km cell" },
  "under-half": { label: "Farms under 0.5 ha", unit: "% of farms" },
} as const;
export type LayerKey = keyof typeof LAYERS;
type Legend = { breaks: number[]; colours: string[]; corners: [[number, number], [number, number], [number, number], [number, number]] };
type Legends = Record<LayerKey, Legend>;

type Box = [number, number, number, number];
const REGION: Box = [-18, -35, 52, 24];
const files = new Map<string, Promise<FeatureCollection<Geometry, { id: string; name: string }>>>();

function geoFile(name: string) {
  let file = files.get(name);
  if (!file) {
    file = fetch(`/geo/${name}`).then((r) => {
      if (!r.ok) throw new Error(`could not load ${name}`);
      return r.json();
    });
    file.catch(() => files.delete(name));
    files.set(name, file);
  }
  return file;
}

async function outlineOf(area: AreaRef): Promise<Feature | undefined> {
  if (area.outline) return { type: "Feature", properties: { id: area.id }, geometry: area.outline };
  const file = area.kind === "country" ? "adm0.json" : area.kind === "admin1" ? "adm1.json" : area.kind === "admin2" ? `adm2/${area.id.slice(0, 3)}.json` : undefined;
  return file ? (await geoFile(file)).features.find((f) => f.properties.id === area.id) : undefined;
}

/** Leaves room for the layer box at the top. */
function fit(map: mapboxgl.Map, box: Box, duration: number) {
  if (box === REGION) {
    map.fitBounds(box, { padding: 10, duration });
    return;
  }
  const { clientWidth: width, clientHeight: height } = map.getContainer();
  const side = Math.min(60, width * 0.08);
  map.fitBounds(box, { padding: { top: Math.min(130, height * 0.25), bottom: 40, left: side, right: side }, maxZoom: 9, duration });
}

type Props = {
  areas: AreaRef[];
  points: { lon: number; lat: number; label: string }[];
  onPick: (lon: number, lat: number) => void;
};

export function FarmMap({ areas, points, onPick }: Props) {
  const holder = useRef<HTMLDivElement>(null);
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const pick = useRef(onPick);
  const target = useRef<Box>(REGION);
  const [legends, setLegends] = useState<Legends>();
  const [layer, setLayer] = useState<LayerKey>("median");
  // The map whose layers have loaded. Leaving the page removes the map but keeps
  // this state, so a plain true/false would be wrong when the person comes back.
  const [ready, setReady] = useState<mapboxgl.Map | null>(null);
  const [problem, setProblem] = useState<string>();
  const token = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;

  useEffect(() => {
    pick.current = onPick;
  }, [onPick]);

  useEffect(() => {
    if (!holder.current || !token) return;
    let gone = false;
    let map: mapboxgl.Map;
    try {
      map = new mapboxgl.Map({
        container: holder.current,
        accessToken: token,
        style: "mapbox://styles/mapbox/light-v11",
        projection: "mercator",
        bounds: REGION,
        fitBoundsOptions: { padding: 10 },
        minZoom: 1.5,
        maxZoom: 10,
        dragRotate: false,
        pitchWithRotate: false,
        attributionControl: false,
      });
    } catch {
      queueMicrotask(() => setProblem("This browser cannot show the map. The assistant still works."));
      return;
    }
    mapRef.current = map;
    map.addControl(new mapboxgl.NavigationControl({ showCompass: false }), "bottom-right");
    map.addControl(
      new mapboxgl.AttributionControl({ compact: true, customAttribution: 'Farm sizes: <a href="https://doi.org/10.5281/zenodo.19547104">Hougni et al. 2026</a> | Boundaries: <a href="https://www.geoboundaries.org">geoBoundaries</a>' }),
      "bottom-right",
    );
    map.on("load", async () => {
      try {
        const [loaded, countries, regions] = await Promise.all([
          fetch("/layers/legends.json").then((r) => r.json() as Promise<Legends>),
          geoFile("adm0.json"),
          geoFile("adm1.json"),
        ]);
        if (gone) return;
        const firstLabel = map.getStyle()?.layers.find((l) => l.type === "symbol")?.id;
        for (const key of Object.keys(LAYERS) as LayerKey[]) {
          map.addSource(key, { type: "image", url: `/layers/${key}.png`, coordinates: loaded[key].corners });
          map.addLayer({ id: key, type: "raster", source: key, layout: { visibility: key === "median" ? "visible" : "none" }, paint: { "raster-resampling": "nearest", "raster-fade-duration": 0 } }, firstLabel);
        }
        map.addSource("regions", { type: "geojson", data: regions });
        map.addSource("countries", { type: "geojson", data: countries });
        map.addSource("chosen", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
        map.addSource("points", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
        map.addLayer({ id: "regions", type: "line", source: "regions", minzoom: 4, paint: { "line-color": "#ffffff", "line-width": 0.8 } }, firstLabel);
        map.addLayer({ id: "countries", type: "line", source: "countries", paint: { "line-color": "#393939", "line-width": 0.7 } }, firstLabel);
        map.addLayer({ id: "chosen-halo", type: "line", source: "chosen", paint: { "line-color": "#ffffff", "line-width": 6 } });
        map.addLayer({ id: "chosen", type: "line", source: "chosen", paint: { "line-color": "#3c00ff", "line-width": 2.5 } });
        map.addLayer({ id: "points", type: "circle", source: "points", paint: { "circle-radius": 6, "circle-color": "#3c00ff", "circle-stroke-color": "#ffffff", "circle-stroke-width": 2 } });
        setLegends(loaded);
        setReady(map);
      } catch {
        if (!gone) setProblem("The map layers could not be loaded. Reload the page to try again.");
      }
    });
    map.on("error", (e) => {
      if (/token|unauthorized|forbidden/i.test(e.error?.message ?? "")) setProblem("The background map could not be loaded.");
    });
    map.on("click", (e) => pick.current(e.lngLat.lng, e.lngLat.lat));
    map.getCanvas().style.cursor = "pointer";
    // On a phone the map is hidden while chatting. Place it again when it comes back.
    let hidden = holder.current.clientWidth === 0;
    const watcher = new ResizeObserver(([{ contentRect }]) => {
      if (contentRect.width === 0 || contentRect.height === 0) {
        hidden = true;
        return;
      }
      map.resize();
      if (hidden) fit(map, target.current, 0);
      hidden = false;
    });
    watcher.observe(holder.current);
    return () => {
      gone = true;
      watcher.disconnect();
      map.remove();
      mapRef.current = null;
    };
  }, [token]);

  useEffect(() => {
    if (!ready || ready !== mapRef.current) return;
    for (const key of Object.keys(LAYERS) as LayerKey[])
      ready.setLayoutProperty(key, "visibility", key === layer ? "visible" : "none");
  }, [layer, ready]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || ready !== map) return;
    let old = false;
    Promise.all(areas.map((a) => outlineOf(a).catch(() => undefined))).then((found) => {
      if (old || mapRef.current !== map) return;
      (map.getSource("chosen") as mapboxgl.GeoJSONSource).setData({ type: "FeatureCollection", features: found.filter((f) => f !== undefined) });
      (map.getSource("points") as mapboxgl.GeoJSONSource).setData({
        type: "FeatureCollection",
        features: points.map((p) => ({ type: "Feature", properties: { label: p.label }, geometry: { type: "Point", coordinates: [p.lon, p.lat] } })),
      });
      if (!areas.length) return;
      const box = areas.reduce(
        (b, { bbox }) => [Math.min(b[0], bbox[0]), Math.min(b[1], bbox[1]), Math.max(b[2], bbox[2]), Math.max(b[3], bbox[3])],
        [180, 90, -180, -90],
      ) as Box;
      target.current = box;
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (map.getContainer().clientWidth > 0) fit(map, box, calm ? 0 : 1200);
    });
    return () => {
      old = true;
    };
  }, [areas, points, ready]);

  if (!token) return <p className="m-auto max-w-sm p-6 text-center text-sm">The map needs a Mapbox token (NEXT_PUBLIC_MAPBOX_TOKEN). The assistant works without it.</p>;

  const legend = legends?.[layer];
  return (
    <div className="absolute inset-0">
      <div ref={holder} className="size-full" role="region" aria-label="Map of farm sizes in sub-Saharan Africa. Click an area for its figures." />
      {problem && <p role="alert" className="absolute inset-x-4 top-1/2 mx-auto max-w-sm rounded bg-white p-3 text-center text-sm shadow">{problem}</p>}
      <div className="absolute top-3 left-3 flex max-w-[calc(100%-1.5rem)] flex-col gap-2 rounded bg-white p-3 shadow-md">
        <div role="radiogroup" aria-label="Map layer" className="flex flex-wrap gap-1">
          {(Object.keys(LAYERS) as LayerKey[]).map((key) => (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={layer === key}
              onClick={() => setLayer(key)}
              className="rounded-sm px-2 py-1 text-xs outline-none hover:bg-brand-5 focus-visible:ring-2 focus-visible:ring-ring aria-checked:bg-brand-70 aria-checked:text-white"
            >
              {LAYERS[key].label}
            </button>
          ))}
        </div>
        {legend && (
          <div className="w-64 max-w-full text-[11px] text-muted-foreground">
            <div className="flex">
              {legend.colours.map((c) => (
                <span key={c} className="h-2.5 flex-1" style={{ background: c }} />
              ))}
            </div>
            <div className="relative h-4 tabular-nums">
              {legend.breaks.map((b, i) => (
                <span key={b} className="absolute -translate-x-1/2" style={{ left: `${((i + 1) / legend.colours.length) * 100}%` }}>
                  {b.toLocaleString("en-US")}
                </span>
              ))}
            </div>
            {LAYERS[layer].unit}. White: no mapped farms.
          </div>
        )}
      </div>
    </div>
  );
}
