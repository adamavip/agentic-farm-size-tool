import { z } from "zod";
import {
  areaAtPoint,
  findAreas,
  findCountry,
  fromRecord,
  fullName,
  getArea,
  REGION_ID,
  toRef,
} from "./areas";
import { cellShare, pool, quickMedian, sizeClasses, weightedMean, type Distribution } from "./distribution";
import { FarmToolError } from "./errors";
import { formatCount, formatHa, formatShare } from "./format";
import { placeAt, searchPlaces } from "./mapbox";
import { rateReliability } from "./reliability";
import { getStore } from "./store";
import { PAPER, SURVEYS } from "./survey";
import type { AreaRecord, Area, Figure, FigureKind, SourceKey, ToolResult } from "./types";

export type FarmTool<T extends z.ZodObject = z.ZodObject> = {
  title: string;
  description: string;
  inputSchema: T;
  /** Calls Mapbox, so results can change and calls are metered. */
  usesNetwork?: boolean;
  run: (input: z.infer<T>) => Promise<ToolResult>;
};

const define = <T extends z.ZodObject>(tool: FarmTool<T>) => tool;

/* ---------- shared inputs ---------- */

const areaId = z
  .string()
  .min(2)
  .max(80)
  .describe('Area id from resolve_place, places_near or travel_time_area, such as "MWI-2-6". "SSA" is all of sub-Saharan Africa.');
const ha = z.number().min(0).max(60);
const maxHa = ha.nullable().describe("Upper farm size in hectares, not included. null for no upper limit.");
const minHa = ha.default(0).describe("Lower farm size in hectares, included.");

/* ---------- figures ---------- */

const MAP_METHOD = "Farms in each 10 km cell (cropland divided by predicted mean farm size), split by the cell's 100 predicted farm size percentiles.";

function figure(
  area: Pick<Area, "id">,
  metric: string,
  label: string,
  value: number,
  display: string,
  unit: string,
  method: string,
  kind: FigureKind = "map",
  source: SourceKey = "maps",
): Figure {
  return { id: `${area.id}/${metric}`, label, value, display, unit, kind, source, method };
}

const short = (value: number) => String(Math.round(value * 1000) / 1000);

export function rangeText(min: number, max: number | null): string {
  if (max === null) return min > 0 ? `of ${short(min)} ha or more` : "of any size";
  return min > 0 ? `of ${short(min)} to ${short(max)} ha` : `under ${short(max)} ha`;
}

function rangeKey(min: number, max: number | null): string {
  if (max === null) return min > 0 ? `from_${short(min)}` : "all";
  return min > 0 ? `${short(min)}_to_${short(max)}` : `under_${short(max)}`;
}

function checkRange(min: number, max: number | null) {
  if (max !== null && max <= min) throw new FarmToolError("The upper farm size must be larger than the lower one.");
}

function classFigures(area: Area, d: Distribution, min: number, max: number | null): Figure[] {
  const part = d.between(min, max);
  const key = rangeKey(min, max);
  const text = rangeText(min, max);
  const share = d.farms ? part.farms / d.farms : 0;
  const land = d.cropland ? part.cropland / d.cropland : 0;
  return [
    figure(area, `farms_${key}`, `Farms ${text}, ${area.name}`, part.farms, `${formatCount(part.farms)} farms`, "farms", MAP_METHOD),
    figure(area, `share_${key}`, `Share of farms ${text}, ${area.name}`, share, formatShare(share), "share of farms", MAP_METHOD),
    figure(area, `land_share_${key}`, `Share of cropland on farms ${text}, ${area.name}`, land, formatShare(land), "share of cropland",
      "Each cell's cropland shared between its farms in proportion to farm size."),
  ];
}

const farmsFigure = (area: Area, d: Distribution) =>
  figure(area, "farms", `Farms, ${area.name}`, d.farms, `${formatCount(d.farms)} farms`, "farms",
    "Cropland divided by predicted mean farm size, summed over 10 km cells.");
const medianFigure = (area: Area, d: Distribution) =>
  figure(area, "median", `Median farm size, ${area.name}`, d.percentile(50), `${formatHa(d.percentile(50))} ha`, "ha",
    "Half of the farms in the pooled cells are smaller.");

function notesFor(area: Area): string[] {
  const notes: string[] = [];
  if (area.id === REGION_ID)
    notes.push(
      "The published map adds up to about 81 million farms, but the paper's text says about 75 million (49 to 131 million depending on the cropland map). The shares by size and the averages do agree. Quote the paper's total for the region, and say so.",
    );
  if (area.kind === "circle" || area.kind === "travel_time")
    notes.push("Cells on the edge are counted by the share of the cell inside the area.");
  return notes;
}

async function areaAndPool(id: string) {
  const area = await getArea(id);
  const d = pool(getStore(), area);
  if (d.farms < 1) throw new FarmToolError(`The maps hold no farms in ${area.fullName}.`);
  return { area, d };
}

/* ---------- tools ---------- */

const LEVEL = { region: 1, district: 2 } as const;

/** Whether an area is the given one or lies inside it. */
function isWithin(record: AreaRecord | undefined, id: string): boolean {
  if (id === "SSA") return true;
  for (let r = record; r; r = r.parent ? getStore().areaById.get(r.parent) : undefined) if (r.id === id) return true;
  return false;
}

export const farmTools = {
  resolve_place: define({
    title: "Find a place",
    description:
      "Find the area id for a country, region or district name. Always use this before a tool that needs an area id. If it returns several exact matches, ask which one is meant. If nothing matches, it searches for a town or village and returns the district it lies in.",
    inputSchema: z.object({
      query: z.string().min(2).max(120).describe('Place name only, such as "Dedza" or "Oromia".'),
      country: z.string().max(60).optional().describe("Country name or ISO3 code, if known."),
    }),
    async run({ query, country }) {
      const store = getStore();
      if (country && !findCountry(country)) throw new FarmToolError(`"${country}" is not a country covered by the maps.`);
      const matches = findAreas(query, country);
      if (matches.length) {
        const refs = await Promise.all(matches.map((m) => getArea(m.id)));
        return {
          areas: refs.map(toRef),
          figures: [],
          notes: matches.some((m) => m.quality === "exact")
            ? matches.length > 1 ? ["Several areas share this name. Ask which one is meant unless the question makes it clear."] : []
            : ["No exact match. These names are close: confirm before using one."],
          table: {
            columns: ["area id", "name", "level", "within", "match"],
            rows: matches.map((m) => [m.id, m.name, m.level, m.within, m.quality]),
          },
        };
      }
      const places = await searchPlaces(country ? `${query}, ${country}` : query);
      const found = places.flatMap((place) => {
        const record = areaAtPoint(place.lon, place.lat);
        return record && (!country || record.iso === findCountry(country)) ? [{ place, record }] : [];
      });
      if (!found.length) throw new FarmToolError(`No area or town called "${query}" was found on the maps.`);
      return {
        areas: found.map(({ record }) => toRef(fromRecord(store, record))).filter((a, i, all) => all.findIndex((b) => b.id === a.id) === i),
        figures: [],
        notes: ["Not the name of an area on the maps. These are towns or villages, with the area each lies in. Say which area you used."],
        table: {
          columns: ["place", "context", "longitude", "latitude", "area id", "area"],
          rows: found.map(({ place, record }) => [place.name, place.context, place.lon, place.lat, record.id, fullName(store, record)]),
        },
        points: found.map(({ place }) => ({ lon: place.lon, lat: place.lat, label: place.name })),
      };
    },
    usesNetwork: true,
  }),

  places_near: define({
    title: "Identify a point",
    description: "Find which area a longitude and latitude fall in, and the nearest named town.",
    inputSchema: z.object({ lon: z.number().min(-20).max(55), lat: z.number().min(-36).max(30) }),
    async run({ lon, lat }) {
      const record = areaAtPoint(lon, lat);
      if (!record) throw new FarmToolError("That point is outside the countries the maps cover.");
      const store = getStore();
      const places = await placeAt(lon, lat).catch(() => []);
      return {
        areas: [toRef(fromRecord(store, record))],
        figures: [],
        notes: [],
        table: {
          columns: ["area id", "area", "nearest named place"],
          rows: [[record.id, fullName(store, record), places[0] ? `${places[0].name}, ${places[0].context}` : "not found"]],
        },
        points: [{ lon, lat, label: places[0]?.name ?? "Point" }],
      };
    },
    usesNetwork: true,
  }),

  farm_profile: define({
    title: "Profile farms in an area",
    description:
      "The main facts on farms in one area: number of farms, cropland, median and mean size, spread, inequality, and the split by size class. Start here for most questions.",
    inputSchema: z.object({ area_id: areaId }),
    async run({ area_id }) {
      const { area, d } = await areaAndPool(area_id);
      const figures = [
        farmsFigure(area, d),
        figure(area, "cropland", `Cropland, ${area.name}`, d.cropland, `${formatCount(d.cropland)} ha`, "ha", "Mean of six cropland maps, summed over 10 km cells.", "map", "spam"),
        medianFigure(area, d),
        figure(area, "mean", `Mean farm size, ${area.name}`, d.meanHa, `${formatHa(d.meanHa)} ha`, "ha", "Cropland divided by farms."),
        figure(area, "p10", `Smallest tenth of farms, ${area.name}`, d.percentile(10), `${formatHa(d.percentile(10))} ha`, "ha", "One farm in ten is smaller than this."),
        figure(area, "p90", `Largest tenth of farms, ${area.name}`, d.percentile(90), `${formatHa(d.percentile(90))} ha`, "ha", "One farm in ten is larger than this."),
        figure(area, "gini", `Inequality of farm size (Gini), ${area.name}`, d.gini, d.gini.toFixed(2), "0 to 1", "0 means all farms are the same size, 1 means one farm holds everything. Worked out from the pooled percentiles."),
        ...classFigures(area, d, 0, 0.5),
        ...classFigures(area, d, 0, 1),
        ...classFigures(area, d, 0, 2),
      ];
      if (area.id === REGION_ID)
        figures.push(
          figure(area, "paper_farms", "Farms in sub-Saharan Africa, as printed in the paper", PAPER.farms, "nearly 75 million farms", "farms", "Stated in the paper.", "paper", "paper"),
          figure(area, "paper_farms_low", "Lowest estimate in the paper", PAPER.farmsLow, "49 million farms", "farms", "Stated in the paper, using the cropland map with least cropland.", "paper", "paper"),
          figure(area, "paper_farms_high", "Highest estimate in the paper", PAPER.farmsHigh, "131 million farms", "farms", "Stated in the paper, using the cropland map with most cropland.", "paper", "paper"),
          figure(area, "paper_under_0.5", "Farms under 0.5 ha, as printed in the paper", PAPER.under05, "nearly 24 million farms", "farms", "Stated in the paper.", "paper", "paper"),
        );
      return {
        areas: [toRef(area)],
        figures,
        notes: notesFor(area),
        reliability: rateReliability(area, d),
        classes: [{ areaId: area.id, areaName: area.name, classes: sizeClasses(d) }],
      };
    },
  }),

  farms_by_size: define({
    title: "Count farms in a size range",
    description: "How many farms fall in a farm size range you choose, their share of all farms, and the share of cropland they hold.",
    inputSchema: z.object({ area_id: areaId, min_ha: minHa, max_ha: maxHa }),
    async run({ area_id, min_ha, max_ha }) {
      checkRange(min_ha, max_ha);
      const { area, d } = await areaAndPool(area_id);
      return {
        areas: [toRef(area)],
        figures: [farmsFigure(area, d), ...classFigures(area, d, min_ha, max_ha)],
        notes: notesFor(area),
        reliability: rateReliability(area, d),
      };
    },
  }),

  rank_areas: define({
    title: "Rank areas",
    description:
      "Rank the regions or districts of a country (or all countries) by farms in a size range, by their share, by median farm size or by total farms. Use it to find where a target group is concentrated.",
    inputSchema: z.object({
      within: areaId.describe('Area to look inside: a country or region id, or "SSA".'),
      level: z.enum(["country", "region", "district"]).describe("What to rank. Country only works within SSA."),
      metric: z.enum(["farms_in_range", "share_in_range", "median_ha", "farms"]),
      min_ha: minHa,
      max_ha: maxHa.default(0.5),
      order: z.enum(["highest", "lowest"]).default("highest"),
      limit: z.number().int().min(1).max(15).default(8),
      min_farms: z.number().min(0).default(5000).describe("Leave out areas with fewer farms than this, where shares mean little."),
    }),
    async run(input) {
      const { within, level, metric, min_ha, max_ha, order, limit, min_farms } = input;
      checkRange(min_ha, max_ha);
      const store = getStore();
      const parent = await getArea(within);
      if (parent.kind === "circle" || parent.kind === "travel_time") throw new FarmToolError("Ranking works inside a country or region, not a circle or travel-time area.");
      const wantedLevel = level === "country" ? 0 : LEVEL[level];
      const inside = store.areas.filter((a) => a.level === wantedLevel
        && (within === REGION_ID || (a.iso === parent.isos[0] && (parent.kind === "country" || a.parent === parent.id))));
      if (!inside.length)
        throw new FarmToolError(`There are no ${level === "country" ? "countries" : `${level}s`} to rank within ${parent.fullName}.`);
      const scored = inside.flatMap((record) => {
        const area = fromRecord(store, record);
        let farms = 0;
        let part = 0;
        for (let k = 0; k < area.cells.length; k++) {
          const f = store.farms[area.cells[k]] * area.weights[k];
          farms += f;
          part += f * cellShare(store, area.cells[k], min_ha, max_ha);
        }
        if (farms < Math.max(1, min_farms)) return [];
        const value = metric === "farms" ? farms : metric === "farms_in_range" ? part : metric === "share_in_range" ? part / farms : quickMedian(store, area);
        return [{ area, value }];
      });
      scored.sort((a, b) => (order === "highest" ? b.value - a.value : a.value - b.value));
      const top = scored.slice(0, limit).map(({ area }) => ({ area, d: pool(store, area) }));
      if (!top.length) throw new FarmToolError("No area has that many farms. Lower min_farms and try again.");
      const text = rangeText(min_ha, max_ha);
      const figures = top.flatMap(({ area, d }) => [...classFigures(area, d, min_ha, max_ha).slice(0, 2), medianFigure(area, d), farmsFigure(area, d)]);
      return {
        areas: top.map(({ area }) => toRef(area)),
        figures,
        notes: [
          `${scored.length} areas ranked${inside.length > scored.length ? `; ${inside.length - scored.length} left out for having fewer than ${formatCount(min_farms)} farms` : ""}.`,
          "Areas close together in a ranking may not truly differ: these are modelled estimates.",
        ],
        table: {
          columns: ["rank", "area", "within", `farms ${text}`, `share ${text}`, "median ha", "all farms"],
          rows: top.map(({ area, d }, i) => {
            const [count, share] = classFigures(area, d, min_ha, max_ha);
            return [i + 1, area.name, area.fullName.split(", ").slice(1).join(", "), count.display.replace(" farms", ""), share.display, formatHa(d.percentile(50)), formatCount(d.farms)];
          }),
        },
      };
    },
  }),

  compare_areas: define({
    title: "Compare areas",
    description: "Put two to five areas side by side on farm numbers, sizes and size classes.",
    inputSchema: z.object({ area_ids: z.array(areaId).min(2).max(5), max_ha: maxHa.default(0.5) }),
    async run({ area_ids, max_ha }) {
      const list = await Promise.all([...new Set(area_ids)].map(areaAndPool));
      if (list.length < 2) throw new FarmToolError("Give at least two different areas.");
      const figures = list.flatMap(({ area, d }) => [
        farmsFigure(area, d),
        medianFigure(area, d),
        figure(area, "mean", `Mean farm size, ${area.name}`, d.meanHa, `${formatHa(d.meanHa)} ha`, "ha", "Cropland divided by farms."),
        ...classFigures(area, d, 0, max_ha),
      ]);
      const ratings = list.map(({ area, d }) => ({ area, rating: rateReliability(area, d) }));
      const order = { weak: 0, moderate: 1, stronger: 2 };
      const lowest = [...ratings].sort((a, b) => order[a.rating.level] - order[b.rating.level])[0];
      return {
        areas: list.map(({ area }) => toRef(area)),
        figures,
        notes: [...new Set(list.flatMap(({ area }) => notesFor(area)))],
        reliability: { level: lowest.rating.level, reasons: ratings.map((r) => `${r.area.name}: ${r.rating.level}. ${r.rating.reasons.join(" ")}`) },
        classes: list.map(({ area, d }) => ({ areaId: area.id, areaName: area.name, classes: sizeClasses(d) })),
      };
    },
  }),

  area_context: define({
    title: "Describe the setting",
    description: "Rainfall, travel time to town, population density, cattle and rain-fed maize potential for an area. Averages, not forecasts.",
    inputSchema: z.object({ area_id: areaId }),
    async run({ area_id }) {
      const { area, d } = await areaAndPool(area_id);
      const store = getStore();
      const rain = weightedMean(store, area, store.rainfall, "cropland");
      const maize = weightedMean(store, area, store.maize, "cropland");
      const travel = weightedMean(store, area, store.travel, "farms");
      const people = weightedMean(store, area, store.population, "farms");
      let cattle = 0;
      for (let k = 0; k < area.cells.length; k++) cattle += store.cattle[area.cells[k]] * area.weights[k];
      const byLand = "Mean of the 10 km cells, weighted by cropland.";
      const byFarms = "Mean of the 10 km cells, weighted by farms.";
      return {
        areas: [toRef(area)],
        figures: [
          figure(area, "rainfall", `Average annual rainfall on cropland, ${area.name}`, rain, `${formatCount(rain)} mm a year`, "mm/year", byLand, "map", "rainfall"),
          figure(area, "travel_time", `Travel time to a town of 50,000, ${area.name}`, travel, travel >= 90 ? `${(travel / 60).toFixed(1)} hours` : `${Math.round(travel)} minutes`, "minutes", byFarms, "map", "travel"),
          figure(area, "population", `Population density around farms, ${area.name}`, people, `${formatCount(people)} people per km²`, "people/km²", byFarms, "map", "population"),
          figure(area, "maize_potential", `Rain-fed maize potential, ${area.name}`, maize / 1000, `${(maize / 1000).toFixed(1)} t/ha`, "t/ha", byLand, "map", "maize"),
          figure(area, "cattle_per_farm", `Cattle per farm, ${area.name}`, cattle / d.farms, `${formatHa(cattle / d.farms)} per farm`, "head/farm", "Cattle in the mapped cells divided by farms. Many farms own none.", "map", "cattle"),
        ],
        notes: ["Maize potential is what rainfall would allow with no other limits. Farmers harvest far less.", "These layers were also used to predict farm size, so they cannot confirm it."],
      };
    },
  }),

  scenario: define({
    title: "Work out a scenario",
    description:
      "Work out farms reached, land covered, quantity and cost for a farm size range, from assumptions the person has given or agreed to: the share of farms reached, the rate per hectare and the price. Never invent these assumptions.",
    inputSchema: z.object({
      area_id: areaId,
      min_ha: minHa,
      max_ha: maxHa,
      reach_percent: z.number().min(0.1).max(100).describe("Share of farms in the range that take part, as agreed with the person."),
      rate_per_ha: z.number().positive().max(100_000).optional().describe("Quantity per hectare, such as 100."),
      rate_unit: z.string().max(20).optional().describe('Unit of the quantity, such as "kg of NPK".'),
      price_per_unit: z.number().positive().max(1_000_000).optional(),
      currency: z.string().max(10).optional(),
    }),
    async run(input) {
      const { area_id, min_ha, max_ha, reach_percent, rate_per_ha, rate_unit, price_per_unit, currency } = input;
      checkRange(min_ha, max_ha);
      if (price_per_unit && !rate_per_ha) throw new FarmToolError("A price needs a rate per hectare too.");
      const { area, d } = await areaAndPool(area_id);
      const part = d.between(min_ha, max_ha);
      if (part.farms < 1) throw new FarmToolError("No farms fall in that size range.");
      const reach = reach_percent / 100;
      const farms = part.farms * reach;
      const land = part.cropland * reach;
      const key = `${rangeKey(min_ha, max_ha)}_reach${short(reach_percent)}`;
      const text = rangeText(min_ha, max_ha);
      const make = (metric: string, label: string, value: number, display: string, unit: string, method: string) =>
        figure(area, `scenario_${metric}_${key}`, `${label}, ${area.name}`, value, display, unit, method, "scenario", "scenario");
      const figures = [
        ...classFigures(area, d, min_ha, max_ha).slice(0, 2),
        make("farms", `Farms reached ${text}`, farms, `${formatCount(farms)} farms`, "farms", `Farms ${text} × ${short(reach_percent)}% reached.`),
        make("land", `Cropland covered on farms ${text}`, land, `${formatCount(land)} ha`, "ha", "Cropland on those farms × the share reached, taking all of their cropland."),
      ];
      const unit = rate_unit?.trim() || "units";
      if (rate_per_ha) {
        const quantity = land * rate_per_ha;
        figures.push(make(`quantity_${short(rate_per_ha)}`, "Quantity needed", quantity, `${formatCount(quantity)} ${unit}`, unit, `Cropland covered × ${short(rate_per_ha)} ${unit} per ha.`));
        if (price_per_unit) {
          const cost = quantity * price_per_unit;
          const money = currency?.trim() || "currency units";
          figures.push(
            make(`cost_${short(rate_per_ha)}x${short(price_per_unit)}`, "Total cost", cost, `${money} ${formatCount(cost)}`, money, `Quantity × ${money} ${short(price_per_unit)} per unit.`),
            make(`cost_per_farm_${short(rate_per_ha)}x${short(price_per_unit)}`, "Cost per farm reached", cost / farms, `${money} ${formatCount(cost / farms)}`, money, "Total cost divided by farms reached."),
          );
        }
      }
      return {
        areas: [toRef(area)],
        figures,
        notes: ["A calculation from stated assumptions, not a forecast of uptake.", "It assumes the whole cropped area of each farm is treated.", ...notesFor(area)],
        reliability: rateReliability(area, d),
      };
    },
  }),

  sampling_frame: define({
    title: "Draw a survey sample",
    description:
      "Choose survey clusters (10 km map cells) in an area, with a chance proportional to the number of farms in the size range, and work out the margin of error. The same seed gives the same clusters.",
    inputSchema: z.object({
      area_id: areaId,
      min_ha: minHa,
      max_ha: maxHa.default(null),
      clusters: z.number().int().min(2).max(60).default(20),
      households_per_cluster: z.number().int().min(2).max(50).default(12),
      intra_cluster_correlation: z.number().min(0).max(0.9).default(0.1).describe("How alike farms in one cluster are. 0.1 is a common planning value."),
      seed: z.number().int().min(1).max(1_000_000).default(2026),
    }),
    async run({ area_id, min_ha, max_ha, clusters, households_per_cluster, intra_cluster_correlation, seed }) {
      checkRange(min_ha, max_ha);
      const { area, d } = await areaAndPool(area_id);
      const store = getStore();
      const sizes = Array.from(area.cells, (cell, k) => store.farms[cell] * area.weights[k] * cellShare(store, cell, min_ha, max_ha));
      const total = sizes.reduce((a, b) => a + b, 0);
      const usable = sizes.filter((s) => s > 0).length;
      if (usable < clusters) throw new FarmToolError(`Only ${usable} map cells there hold farms ${rangeText(min_ha, max_ha)}. Ask for fewer clusters or a larger area.`);
      // Systematic sampling with probability proportional to size, from a seeded random start.
      const step = total / clusters;
      let next = random(seed)() * step;
      let sum = 0;
      const drawn = new Map<number, number>();
      sizes.forEach((s, k) => {
        sum += s;
        while (next < sum && s > 0) {
          drawn.set(k, (drawn.get(k) ?? 0) + 1);
          next += step;
        }
      });
      const households = clusters * households_per_cluster;
      const effect = 1 + (households_per_cluster - 1) * intra_cluster_correlation;
      const margin = 1.96 * Math.sqrt((0.25 * effect) / households);
      const points = [...drawn].map(([k, hits], i) => {
        const cell = area.cells[k];
        const where = areaAtPoint(store.lon[cell], store.lat[cell]);
        return { lon: Math.round(store.lon[cell] * 1e4) / 1e4, lat: Math.round(store.lat[cell] * 1e4) / 1e4, label: `Cluster ${i + 1}`, hits, where: where?.name ?? "", outside: store.areaById.has(area.id) && !isWithin(where, area.id), farms: sizes[k] };
      });
      const key = `${rangeKey(min_ha, max_ha)}_${clusters}x${households_per_cluster}`;
      const make = (metric: string, label: string, value: number, display: string, unit: string, method: string) =>
        figure(area, `sample_${metric}_${key}`, `${label}, ${area.name}`, value, display, unit, method, "scenario", "scenario");
      return {
        areas: [toRef(area)],
        figures: [
          figure(area, `farms_${rangeKey(min_ha, max_ha)}`, `Farms ${rangeText(min_ha, max_ha)}, ${area.name}`, total, `${formatCount(total)} farms`, "farms", MAP_METHOD),
          make("households", "Households to interview", households, `${formatCount(households)} households`, "households", "Clusters × households per cluster."),
          make("margin", "Margin of error for a percentage", margin, `±${(margin * 100).toFixed(1)} percentage points`, "percentage points", `95% confidence, for a result near 50%, with a design effect of ${effect.toFixed(1)}.`),
        ],
        notes: [
          "Each cluster is a map cell of about 10 km. List the farms on the ground before choosing households.",
          "Cells the maps show without cropland cannot be drawn.",
          ...(points.some((p) => p.outside)
            ? ["A cluster named after a neighbouring area lies on the border. Keep it, and list only the farms inside the chosen area. Replacing it would bias the sample."]
            : []),
          ...(points.some((p) => p.hits > 1) ? ["A cell drawn more than once needs that many sets of households."] : []),
        ],
        reliability: rateReliability(area, d),
        table: { columns: ["cluster", "area", "longitude", "latitude", "times drawn", "farms in range"], rows: points.map((p, i) => [i + 1, p.where, p.lon, p.lat, p.hits, formatCount(p.farms)]) },
        points: points.map(({ lon, lat, label }) => ({ lon, lat, label })),
      };
    },
  }),

  reliability: define({
    title: "Check reliability",
    description: "How far the maps can be trusted for an area, with a comparison against the household survey where the country has one.",
    inputSchema: z.object({ area_id: areaId }),
    async run({ area_id }) {
      const { area, d } = await areaAndPool(area_id);
      const store = getStore();
      const figures: Figure[] = [];
      const notes = notesFor(area);
      for (const iso of area.isos.length <= 3 ? area.isos : []) {
        const survey = SURVEYS[iso];
        const record = store.areaById.get(iso);
        if (!survey || !record) continue;
        const country = fromRecord(store, record);
        const pooled = pool(store, country);
        const method = `Household survey, ${survey.period}, ${survey.sample.toLocaleString("en-US")} farm records.`;
        figures.push(
          classFigures(country, pooled, 0, 0.5)[1],
          figure(country, "survey_share_under_0.5", `Share of surveyed farms under 0.5 ha, ${country.name}`, survey.under05 / 100, `${survey.under05}%`, "share of farms", method, "survey", "survey"),
          medianFigure(country, pooled),
          figure(country, "survey_median", `Median surveyed farm, ${country.name}`, survey.median, `${survey.median} ha`, "ha", method, "survey", "survey"),
        );
        notes.push(`The ${country.name} survey helped train the maps, so agreement with it is not independent proof.`);
      }
      notes.push(
        "Large and medium commercial farms are probably under-counted, because household surveys rarely include them.",
        "The number of farms depends strongly on the cropland map used; farm sizes do not.",
        "The paper calls these first-order estimates. They suit comparing places and planning, not decisions about single farms or villages.",
      );
      return { areas: [toRef(area)], figures, notes, reliability: rateReliability(area, d) };
    },
  }),

  travel_time_area: define({
    title: "Draw a travel-time area",
    description: "Make an area from everywhere within 5 to 60 minutes of a point by road, for example around a depot or market. Returns an area id the other tools accept.",
    inputSchema: z.object({
      lon: z.number().min(-20).max(55),
      lat: z.number().min(-36).max(30),
      minutes: z.number().int().min(5).max(60),
      mode: z.enum(["driving", "walking", "cycling"]).default("driving"),
    }),
    async run({ lon, lat, minutes, mode }) {
      const area = await getArea(`travel:${lon.toFixed(4)},${lat.toFixed(4)},${mode},${minutes}`);
      return {
        areas: [toRef(area)],
        figures: [],
        notes: ["Travel times come from Mapbox and typical road speeds. Rural tracks and the rainy season can be much slower."],
        table: { columns: ["area id", "area"], rows: [[area.id, area.fullName]] },
        points: [{ lon, lat, label: "Start" }],
      };
    },
    usesNetwork: true,
  }),

  circle_area: define({
    title: "Draw a circle",
    description: "Make an area from everywhere within 1 to 300 km of a point in a straight line. Returns an area id the other tools accept.",
    inputSchema: z.object({ lon: z.number().min(-20).max(55), lat: z.number().min(-36).max(30), km: z.number().min(1).max(300) }),
    async run({ lon, lat, km }) {
      const area = await getArea(`circle:${lon.toFixed(4)},${lat.toFixed(4)},${short(km)}`);
      return {
        areas: [toRef(area)],
        figures: [],
        notes: [],
        table: { columns: ["area id", "area"], rows: [[area.id, area.fullName]] },
        points: [{ lon, lat, label: "Centre" }],
      };
    },
  }),
};

export type FarmToolName = keyof typeof farmTools;

/** Small seeded random number generator (mulberry32). */
function random(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Run a tool by name with input that has not been checked yet. */
export async function runFarmTool(name: FarmToolName, input: unknown): Promise<ToolResult> {
  const tool = farmTools[name] as unknown as FarmTool;
  return tool.run(tool.inputSchema.parse(input));
}

/** What a model needs to read: no outlines or chart data, which only the app uses. */
export function forModel(result: ToolResult): object {
  return {
    areas: result.areas.map(({ id, fullName: name, kind }) => ({ id, name, kind })),
    ...(result.figures.length ? { figures: result.figures.map(({ id, label, display, kind }) => ({ id, label, display, kind })) } : {}),
    ...(result.reliability ? { reliability: result.reliability } : {}),
    ...(result.table ? { table: result.table } : {}),
    ...(result.notes.length ? { notes: result.notes } : {}),
  };
}
