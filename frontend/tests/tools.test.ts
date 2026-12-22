import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { getArea } from "@/lib/farm/areas";
import { cellShare, pool, quickMedian, sizeClasses } from "@/lib/farm/distribution";
import { formatCount, formatHa, formatShare } from "@/lib/farm/format";
import { getStore } from "@/lib/farm/store";
import { farmTools, forModel, runFarmTool, type FarmToolName } from "@/lib/farm/tools";
import type { ToolResult } from "@/lib/farm/types";

const value = (result: ToolResult, id: string) => {
  const figure = result.figures.find((f) => f.id === id);
  if (!figure) throw new Error(`no figure ${id}; have ${result.figures.map((f) => f.id).join(", ")}`);
  return figure.value;
};
const idOf = async (query: string, country?: string) => (await runFarmTool("resolve_place", { query, country })).areas[0].id;

describe("against the paper", () => {
  it("matches the published shares and averages for the region", async () => {
    const r = await runFarmTool("farm_profile", { area_id: "SSA" });
    expect(value(r, "SSA/share_under_0.5")).toBeCloseTo(0.32, 1);
    expect(value(r, "SSA/share_under_1")).toBeCloseTo(0.52, 1);
    expect(value(r, "SSA/median")).toBeCloseTo(0.9, 1);
    expect(value(r, "SSA/mean")).toBeCloseTo(1.7, 1);
  });

  it("keeps the known gap in the regional total visible", async () => {
    const manifest = JSON.parse(readFileSync("data/manifest.json", "utf8"));
    expect(manifest.checks.farms.difference_pct).toBeCloseTo(7.6, 0);
    const r = await runFarmTool("farm_profile", { area_id: "SSA" });
    expect(value(r, "SSA/paper_farms")).toBe(75e6);
    expect(r.notes.join(" ")).toContain("81 million");
  });

  // Farms under 1 ha, in millions, read off Extended Data Fig. 6.
  it.each([["Ethiopia", 8.15], ["Malawi", 4.72], ["Nigeria", 8.48], ["Rwanda", 2.5], ["Uganda", 1.58]])(
    "%s matches Extended Data Fig. 6", async (country, millions) => {
      const id = await idOf(country);
      const r = await runFarmTool("farms_by_size", { area_id: id, max_ha: 1 });
      expect(Math.abs(value(r, `${id}/farms_under_1`) / 1e6 / millions - 1)).toBeLessThan(0.05);
    });

  // Worked out separately in Python from the raw rasters and full-detail outlines.
  it.each([
    ["Dedza", "Malawi", 353572, 0.5349, 0.4656],
    ["Lilongwe", "Malawi", 581408, 0.4985, 0.502],
    ["Oromia", "Ethiopia", 5008706, 0.3874, 0.7082],
    ["Arsi", "Ethiopia", 575209, 0.3471, 0.7611],
    ["Kano", "Nigeria", 794197, 0.1838, 1.2632],
  ])("%s matches an independent calculation", async (name, country, farms, share, median) => {
    const id = await idOf(name, country);
    const r = await runFarmTool("farm_profile", { area_id: id });
    expect(Math.abs(value(r, `${id}/farms`) / farms - 1)).toBeLessThan(0.015);
    expect(Math.abs(value(r, `${id}/share_under_0.5`) - share)).toBeLessThan(0.005);
    expect(Math.abs(value(r, `${id}/median`) - median)).toBeLessThan(0.01);
  });
});

describe("calculations", () => {
  it("splits all farms and all cropland between the size classes", async () => {
    const d = pool(getStore(), await getArea("MWI"));
    const classes = sizeClasses(d);
    expect(classes.reduce((s, c) => s + c.farmShare, 0)).toBeCloseTo(1, 6);
    expect(classes.reduce((s, c) => s + c.landShare, 0)).toBeCloseTo(1, 6);
    expect(classes.reduce((s, c) => s + c.farms, 0)).toBeCloseTo(d.farms, 0);
  });

  it("counts a size limit as strictly under", () => {
    const sizes = new Uint16Array(100).fill(500);
    const store = { sizes, farms: new Float32Array([1000]), cropland: new Float32Array([500]) } as unknown as ReturnType<typeof getStore>;
    const area = { cells: new Uint32Array([0]), weights: new Float32Array([1]) };
    expect(cellShare(store, 0, 0, 0.5)).toBe(0);
    expect(cellShare(store, 0, 0.5, null)).toBe(1);
    const d = pool(store, area);
    expect(d.between(0, 0.5).farms).toBe(0);
    expect(d.gini).toBeCloseTo(0, 6);
    expect(quickMedian(store, area)).toBe(d.percentile(50));
  });

  it("gives the same median by both routes", async () => {
    for (const id of ["MWI", "ETH", "NGA", "SSA"]) {
      const area = await getArea(id);
      expect(quickMedian(getStore(), area)).toBeCloseTo(pool(getStore(), area).percentile(50), 6);
    }
  });

  it("works out a scenario from the assumptions only", async () => {
    const id = await idOf("Dedza");
    const r = await runFarmTool("scenario", { area_id: id, max_ha: 0.5, reach_percent: 30, rate_per_ha: 100, rate_unit: "kg", price_per_unit: 0.8, currency: "USD" });
    const target = value(r, `${id}/farms_under_0.5`);
    const farms = value(r, `${id}/scenario_farms_under_0.5_reach30`);
    const land = value(r, `${id}/scenario_land_under_0.5_reach30`);
    expect(farms).toBeCloseTo(target * 0.3, 3);
    expect(land / farms).toBeLessThan(0.5);
    expect(value(r, `${id}/scenario_quantity_100_under_0.5_reach30`)).toBeCloseTo(land * 100, 2);
    expect(value(r, `${id}/scenario_cost_100x0.8_under_0.5_reach30`)).toBeCloseTo(land * 80, 2);
    expect(r.figures.filter((f) => f.id.includes("scenario")).every((f) => f.kind === "scenario")).toBe(true);
  });

  it("draws the same clusters for the same seed, inside the area", async () => {
    const id = await idOf("Dedza");
    const draw = (seed: number) => runFarmTool("sampling_frame", { area_id: id, clusters: 6, seed });
    const [a, b, c] = await Promise.all([draw(1), draw(1), draw(2)]);
    expect(a.points).toEqual(b.points);
    expect(a.points).not.toEqual(c.points);
    expect((a.table!.rows as number[][]).reduce((s, row) => s + Number(row[4]), 0)).toBe(6);
    expect(value(a, `${id}/sample_households_all_6x12`)).toBe(72);
  });

  it("warns about sample clusters on the border, and only then", async () => {
    const zone = await runFarmTool("sampling_frame", { area_id: "ETH-2-4", max_ha: 1, clusters: 15, households_per_cluster: 10 });
    expect(zone.table!.rows.some((r) => r[1] === "East Shewa")).toBe(true);
    expect(zone.notes.join(" ")).toContain("lies on the border");
    const country = await runFarmTool("sampling_frame", { area_id: "MWI", clusters: 6 });
    expect(country.notes.join(" ")).not.toContain("lies on the border");
  });

  it("ranks in order and leaves out tiny areas", async () => {
    const r = await runFarmTool("rank_areas", { within: "MWI", level: "district", metric: "share_in_range", max_ha: 0.5, limit: 10 });
    const shares = r.figures.filter((f) => f.id.endsWith("share_under_0.5")).map((f) => f.value);
    expect(shares).toEqual([...shares].sort((a, b) => b - a));
    expect(r.notes[0]).toContain("left out");
  });

  it("ranks regions inside one region's country and parent", async () => {
    const central = await idOf("Central Region", "Malawi");
    const r = await runFarmTool("rank_areas", { within: central, level: "district", metric: "farms", limit: 15 });
    expect(r.areas).toHaveLength(9);
  });
});

describe("honesty rules", () => {
  it("marks weak places as weak and says why", async () => {
    const check = async (q: string, c?: string) => (await runFarmTool("farm_profile", { area_id: await idOf(q, c) })).reliability!;
    expect((await check("Kano", "Nigeria")).reasons.join(" ")).toContain("Kano Close-Settled Zone");
    expect((await check("South Africa")).level).toBe("weak");
    expect((await check("Malawi")).level).toBe("stronger");
    expect((await check("Kenya")).reasons.join(" ")).toContain("No survey from Kenya");
  });

  it("gives every figure a unit, a source and a method, with unique ids", async () => {
    const id = await idOf("Dedza");
    const inputs: [FarmToolName, object][] = [
      ["farm_profile", { area_id: id }],
      ["farms_by_size", { area_id: id, min_ha: 0.5, max_ha: 2 }],
      ["compare_areas", { area_ids: [id, "MWI"] }],
      ["area_context", { area_id: id }],
      ["reliability", { area_id: id }],
    ];
    for (const [name, input] of inputs) {
      const r = await runFarmTool(name, input);
      expect(r.figures.length, name).toBeGreaterThan(0);
      for (const f of r.figures) {
        expect(f.unit && f.source && f.method && f.display && Number.isFinite(f.value), f.id).toBeTruthy();
        expect(f.id).not.toMatch(/[{}\s]/);
      }
      expect(new Set(r.figures.map((f) => f.id)).size, name).toBe(r.figures.length);
      expect(JSON.stringify(forModel(r))).not.toContain("outline");
    }
  });

  it("refuses bad input in plain words", async () => {
    await expect(runFarmTool("farms_by_size", { area_id: "MWI", min_ha: 2, max_ha: 1 })).rejects.toThrow("must be larger");
    await expect(runFarmTool("farm_profile", { area_id: "circle:-30,0,20" })).rejects.toThrow("no farms there");
    await expect(runFarmTool("scenario", { area_id: "MWI", max_ha: 1, reach_percent: 10, price_per_unit: 2 })).rejects.toThrow("rate per hectare");
  });

  it("describes every tool", () => {
    for (const tool of Object.values(farmTools)) expect(tool.description.length).toBeGreaterThan(40);
  });
});

describe("rounding", () => {
  it("keeps few digits", () => {
    expect(formatCount(356722)).toBe("357,000");
    expect(formatCount(1234567)).toBe("1.23 million");
    expect(formatCount(7)).toBe("7");
    expect(formatHa(0.4685)).toBe("0.47");
    expect(formatShare(0.534)).toBe("53%");
    expect(formatShare(0.004)).toBe("under 1%");
  });
});
