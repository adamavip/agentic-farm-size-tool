import { describe, expect, it } from "vitest";
import { areaAtPoint, findAreas, fullName, getArea } from "@/lib/farm/areas";
import { getStore } from "@/lib/farm/store";

/** Known towns and what the full name of their area must contain. */
const TOWNS: [string, number, number, string][] = [
  ["Kano", 8.52, 11.99, "Kano"],
  ["Ibadan", 3.9, 7.38, "Oyo"],
  ["Tamale", -0.84, 9.4, "Northern"],
  ["Kumasi", -1.62, 6.69, "Ashanti"],
  ["Kisumu", 34.76, -0.09, "Kisumu"],
  ["Nakuru", 36.07, -0.3, "Nakuru"],
  ["Arusha", 36.68, -3.37, "Arusha"],
  ["Mbeya", 33.46, -8.9, "Mbeya"],
  ["Gulu", 32.3, 2.77, "Northern Region"],
  ["Mbarara", 30.65, -0.61, "Western Region"],
  ["Huye", 29.74, -2.6, "Huye"],
  ["Gitega", 29.92, -3.43, "Gitega"],
  ["Chipata", 32.65, -13.64, "Eastern"],
  ["Nampula", 39.27, -15.12, "Nampula"],
  ["Huambo", 15.74, -12.78, "Huambo"],
  ["Garoua", 13.39, 9.3, "Nor"],
  ["Zinder", 8.99, 13.8, "Zinder"],
  ["Sikasso", -5.67, 11.32, "Sikasso"],
  ["Kaolack", -16.07, 14.15, "Kaolack"],
  ["Kankan", -9.31, 10.39, "Kankan"],
  ["Kara", 1.19, 9.55, "Kara"],
  ["Parakou", 2.62, 9.34, "Borgou"],
  ["Polokwane", 29.47, -23.9, "Limpopo"],
  ["Rundu", 19.77, -17.93, "Kavango"],
  ["Dedza", 34.33, -14.37, "Dedza"],
  ["Lilongwe", 33.78, -13.97, "Lilongwe"],
  ["Mulanje", 35.5, -16.03, "Mulanje"],
  ["Rumphi", 33.86, -11.02, "Rumphi"],
  ["Mchinji", 32.89, -13.8, "Mchinji"],
  ["Hawassa", 38.47, 7.06, "Sidama"],
  ["Adama", 39.27, 8.54, "East Shewa"],
  ["Assosa", 34.53, 10.07, "Asosa"],
  ["Arba Minch", 37.55, 6.03, "Gamo Gofa"],
  ["Jijiga", 42.8, 9.35, "Somali"],
];

function farmsIn(id: string): number {
  const store = getStore();
  const area = store.areaById.get(id)!;
  let sum = 0;
  for (let k = area.offset; k < area.offset + area.count; k++)
    sum += store.farms[store.weightCells[k]] * store.weightValues[k];
  return sum;
}

describe("boundaries", () => {
  it.each(TOWNS)("%s lies in the right area", (_town, lon, lat, expected) => {
    const record = areaAtPoint(lon, lat);
    expect(record ? fullName(getStore(), record) : "no cell").toContain(expected);
  });

  it("has every region and district of the demo countries", () => {
    const count = (iso: string, level: number) =>
      getStore().areas.filter((a) => a.iso === iso && a.level === level).length;
    expect([count("ETH", 1), count("ETH", 2), count("MWI", 1), count("MWI", 2)]).toEqual([11, 74, 3, 28]);
  });

  it("has no damaged names", () => {
    const bad = getStore().areas.filter((a) => !a.name || /[\uFFFD?]|Ã/.test(a.name));
    expect(bad.map((a) => `${a.id} ${a.name}`)).toEqual([]);
  });

  it("puts every district inside a region of its own country", () => {
    const store = getStore();
    const wrong = store.areas.filter((a) => a.level > 0 && store.areaById.get(a.parent ?? "")?.iso !== a.iso);
    expect(wrong).toEqual([]);
  });

  it("adds districts and regions up to countries, and countries to the whole map", () => {
    const store = getStore();
    const total = store.farms.reduce((a, b) => a + b, 0);
    const countries = store.areas.filter((a) => a.level === 0);
    expect(countries.reduce((s, c) => s + farmsIn(c.id), 0) / total).toBeCloseTo(1, 4);
    for (const { iso } of countries)
      for (const level of [1, 2]) {
        const parts = store.areas.filter((a) => a.iso === iso && a.level === level);
        if (farmsIn(iso) > 1)
          expect(parts.reduce((s, a) => s + farmsIn(a.id), 0) / farmsIn(iso), `${iso} ${level}`).toBeCloseTo(1, 4);
      }
  });
});

describe("finding places", () => {
  it("finds countries, regions and districts", () => {
    expect(findAreas("Ivory Coast")[0].name).toBe("Côte d'Ivoire");
    expect(findAreas("oromia")[0].name).toBe("Oromia");
    expect(findAreas("Dedza")[0]).toMatchObject({ name: "Dedza", quality: "exact" });
    expect(findAreas("Dedza district")[0].name).toBe("Dedza");
    expect(findAreas("Lilongwee")[0]).toMatchObject({ name: "Lilongwe", quality: "close" });
    expect(findAreas("Central Region", "Malawi")).toHaveLength(1);
    expect(findAreas("Atlantis")).toEqual([]);
  });

  it("makes circles and refuses unknown ids", async () => {
    const circle = await getArea("circle:34.33,-14.37,30");
    const cellKm2 = (getStore().cellSize * 111.32) ** 2 * Math.cos((14.37 * Math.PI) / 180);
    const covered = circle.weights.reduce((a, b) => a + b, 0) * cellKm2;
    expect(covered).toBeGreaterThan(Math.PI * 900 * 0.6);
    expect(covered).toBeLessThan(Math.PI * 900 * 1.02);
    expect([...circle.isos].sort()).toEqual(["MOZ", "MWI"]);
    await expect(getArea("XXX")).rejects.toThrow("no area with the id");
  });
});
