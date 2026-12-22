import { PERCENTILES, type Store } from "./store";
import type { Area, SizeClass } from "./types";

type CellSet = Pick<Area, "cells" | "weights">;

const STEPS = 65_536;
const PER_HA = 1000;

/** Threshold in the packed unit. "Under 0.5 ha" is strictly under. */
const pack = (ha: number) => Math.min(STEPS, Math.max(0, Math.round(ha * PER_HA)));

export type Distribution = {
  farms: number;
  cropland: number;
  /** Sum of cell weights: how many whole 10 km cells the area holds. */
  cellCount: number;
  meanHa: number;
  gini: number;
  percentile: (p: number) => number;
  /** Farms and the cropland they hold, from min (included) to max (excluded). */
  between: (min: number, max: number | null) => { farms: number; cropland: number };
};

/**
 * Pool the farms of many cells. Each of a cell's 100 predicted percentiles
 * stands for 1% of the farms in that cell. The cell's cropland is shared
 * between them in proportion to size.
 */
export function pool(store: Store, area: CellSet): Distribution {
  const farmsAt = new Float64Array(STEPS);
  const landAt = new Float64Array(STEPS);
  let farms = 0;
  let cropland = 0;
  let cellCount = 0;
  for (let k = 0; k < area.cells.length; k++) {
    const cell = area.cells[k];
    const weight = area.weights[k];
    const cellFarms = store.farms[cell] * weight;
    const cellLand = store.cropland[cell] * weight;
    farms += cellFarms;
    cropland += cellLand;
    cellCount += weight;
    const start = cell * PERCENTILES;
    let total = 0;
    for (let p = 0; p < PERCENTILES; p++) total += store.sizes[start + p];
    const perStep = total > 0 ? cellLand / total : 0;
    for (let p = 0; p < PERCENTILES; p++) {
      const size = store.sizes[start + p];
      farmsAt[size] += cellFarms / PERCENTILES;
      landAt[size] += size * perStep;
    }
  }
  const farmsTo = new Float64Array(STEPS + 1);
  const landTo = new Float64Array(STEPS + 1);
  let rank = 0; // area under the Lorenz curve, times 2
  let held = 0;
  let sizeTotal = 0;
  for (let s = 0; s < STEPS; s++) {
    farmsTo[s + 1] = farmsTo[s] + farmsAt[s];
    landTo[s + 1] = landTo[s] + landAt[s];
    if (farmsAt[s] > 0) {
      const next = held + farmsAt[s] * s;
      rank += farmsAt[s] * (held + next);
      held = next;
      sizeTotal = next;
    }
  }
  const gini = farms > 0 && sizeTotal > 0 ? 1 - rank / (farms * sizeTotal) : 0;

  return {
    farms,
    cropland,
    cellCount,
    meanHa: farms > 0 ? cropland / farms : 0,
    gini,
    percentile(p) {
      const target = (farmsTo[STEPS] * p) / 100;
      let low = 0;
      let high = STEPS - 1;
      while (low < high) {
        const middle = (low + high) >> 1;
        if (farmsTo[middle + 1] >= target) high = middle;
        else low = middle + 1;
      }
      return (low + 0.5) / PER_HA;
    },
    between(min, max) {
      const from = pack(min);
      const to = max === null ? STEPS : pack(max);
      if (to <= from) return { farms: 0, cropland: 0 };
      return { farms: farmsTo[to] - farmsTo[from], cropland: landTo[to] - landTo[from] };
    },
  };
}

export const CLASS_LIMITS: [number, number | null, string][] = [
  [0, 0.5, "Under 0.5 ha"],
  [0.5, 1, "0.5 to 1 ha"],
  [1, 2, "1 to 2 ha"],
  [2, 5, "2 to 5 ha"],
  [5, null, "5 ha or more"],
];

export function sizeClasses(d: Distribution): SizeClass[] {
  return CLASS_LIMITS.map(([min, max, label]) => {
    const part = d.between(min, max);
    return {
      label,
      min,
      max,
      farms: part.farms,
      farmShare: d.farms > 0 ? part.farms / d.farms : 0,
      landShare: d.cropland > 0 ? part.cropland / d.cropland : 0,
    };
  });
}

/** Share of one cell's farms between two sizes, without pooling. */
export function cellShare(store: Store, cell: number, min: number, max: number | null): number {
  const from = pack(min);
  const to = max === null ? STEPS : pack(max);
  const start = cell * PERCENTILES;
  let inside = 0;
  for (let p = 0; p < PERCENTILES; p++) {
    const size = store.sizes[start + p];
    if (size >= from && size < to) inside++;
  }
  return inside / PERCENTILES;
}

/** Mean of a cell layer, weighted by farms or by cropland. */
export function weightedMean(
  store: Store,
  area: CellSet,
  values: Float32Array,
  by: "farms" | "cropland",
): number {
  let sum = 0;
  let total = 0;
  for (let k = 0; k < area.cells.length; k++) {
    const cell = area.cells[k];
    const weight = area.weights[k] * store[by][cell];
    sum += values[cell] * weight;
    total += weight;
  }
  return total > 0 ? sum / total : 0;
}

const scratch = new Float64Array(STEPS);

/** Median farm size only: much quicker than pool() when ranking thousands of areas. */
export function quickMedian(store: Store, area: CellSet): number {
  let total = 0;
  let low = STEPS;
  let high = 0;
  for (let k = 0; k < area.cells.length; k++) {
    const start = area.cells[k] * PERCENTILES;
    const farms = (store.farms[area.cells[k]] * area.weights[k]) / PERCENTILES;
    total += farms * PERCENTILES;
    for (let p = 0; p < PERCENTILES; p++) {
      const size = store.sizes[start + p];
      scratch[size] += farms;
      if (size < low) low = size;
      if (size > high) high = size;
    }
  }
  let sum = 0;
  let median = 0;
  for (let s = low; s <= high; s++) {
    sum += scratch[s];
    if (!median && sum >= total / 2) median = (s + 0.5) / PER_HA;
    scratch[s] = 0;
  }
  return median;
}
