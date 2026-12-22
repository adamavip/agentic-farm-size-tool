import type { Distribution } from "./distribution";
import { getStore } from "./store";
import { SURVEYS } from "./survey";
import type { Area, Reliability } from "./types";

const FEW_CELLS = 5;
const SOME_CELLS = 25;

/**
 * How far to trust the maps for an area. The three labels are this tool's own
 * rule, not a result of the paper; the reasons quote the paper's stated limits.
 */
export function rateReliability(area: Area, d: Distribution): Reliability {
  const store = getStore();
  const names = (isos: string[]) => isos.map((iso) => store.areaById.get(iso)?.name ?? iso).join(", ");
  const reasons: string[] = [];
  const unsurveyed = area.isos.filter((iso) => !SURVEYS[iso]);
  const surveyed = area.isos.length > unsurveyed.length;
  let score = 2;

  if (area.kind === "region") {
    reasons.push("Surveys from 16 countries trained the maps; the other countries are predicted from similar places.");
    score = 1;
  } else if (unsurveyed.length === 0) {
    reasons.push(`Household surveys from ${names(area.isos)} helped train the maps.`);
  } else {
    reasons.push(`No survey from ${names(unsurveyed)} was used to train the maps, so farm sizes there are predicted from other countries.`);
    score = surveyed ? 1 : 0;
    if (!surveyed && d.cellCount >= SOME_CELLS) score = 1;
  }
  if (d.cellCount < FEW_CELLS) {
    reasons.push("The area covers fewer than 5 map cells of about 10 km, too few to describe it well.");
    score = 0;
  } else if (d.cellCount < SOME_CELLS) {
    reasons.push("The area covers fewer than 25 map cells of about 10 km, so single cells matter.");
    score = Math.min(score, 1);
  }
  if (area.isos.includes("ZAF")) {
    reasons.push("The paper warns that farm numbers are probably too high where large commercial farms dominate, especially in South Africa.");
    if (area.kind !== "region") score = 0;
  }
  if (area.isos.length === 1 && area.isos[0] === "NGA" && /\bkano\b/i.test(area.fullName)) {
    reasons.push("The maps miss the dense small farms of the Kano Close-Settled Zone.");
    score = 0;
  }
  return { level: (["weak", "moderate", "stronger"] as const)[score], reasons };
}
