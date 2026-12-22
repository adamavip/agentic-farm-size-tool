import { readFileSync } from "node:fs";
import path from "node:path";
import type { AreaRecord } from "./types";

export const PERCENTILES = 100;

export type Store = {
  count: number;
  cellSize: number;
  lon: Float32Array;
  lat: Float32Array;
  farms: Float32Array;
  cropland: Float32Array;
  population: Float32Array;
  cattle: Float32Array;
  rainfall: Float32Array;
  maize: Float32Array;
  travel: Float32Array;
  /** 100 ascending farm sizes per cell, in thousandths of a hectare. */
  sizes: Uint16Array;
  areas: AreaRecord[];
  areaById: Map<string, AreaRecord>;
  weightCells: Uint32Array;
  weightValues: Float32Array;
};

type Manifest = {
  cells: number;
  cell_size_deg: number;
  columns: string[];
  percentiles: number;
};

let cached: Store | undefined;

/** The prepared data files, read once per server process. */
export function getStore(): Store {
  cached ??= load(path.join(process.cwd(), "data"));
  return cached;
}

function bytes(folder: string, name: string): ArrayBuffer {
  const buffer = readFileSync(path.join(/*turbopackIgnore: true*/ folder, name));
  return buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength) as ArrayBuffer;
}

function load(folder: string): Store {
  const text = (name: string) =>
    readFileSync(path.join(/*turbopackIgnore: true*/ folder, name), "utf8");
  const manifest = JSON.parse(text("manifest.json")) as Manifest;
  const areas = JSON.parse(text("areas.json")) as AreaRecord[];
  const raw = bytes(folder, "cells.bin");
  const count = manifest.cells;
  const column = (name: string) => {
    const index = manifest.columns.indexOf(name);
    if (index < 0) throw new Error(`cells.bin has no column ${name}`);
    return new Float32Array(raw, index * count * 4, count);
  };
  const sizes = new Uint16Array(raw, manifest.columns.length * count * 4, count * PERCENTILES);

  const weights = bytes(folder, "weights.bin");
  const pairs = weights.byteLength / 8;
  const asInt = new Uint32Array(weights);
  const asFloat = new Float32Array(weights);
  const weightCells = new Uint32Array(pairs);
  const weightValues = new Float32Array(pairs);
  for (let i = 0; i < pairs; i++) {
    weightCells[i] = asInt[2 * i];
    weightValues[i] = asFloat[2 * i + 1];
  }

  return {
    count,
    cellSize: manifest.cell_size_deg,
    lon: column("lon"),
    lat: column("lat"),
    farms: column("farms"),
    cropland: column("cropland_ha"),
    population: column("population_per_km2"),
    cattle: column("cattle_head"),
    rainfall: column("rainfall_mm"),
    maize: column("maize_potential_kg_ha"),
    travel: column("travel_minutes"),
    sizes,
    areas,
    areaById: new Map(areas.map((a) => [a.id, a])),
    weightCells,
    weightValues,
  };
}
