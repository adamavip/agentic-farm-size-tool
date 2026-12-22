import { z } from "zod";
import { getArea, toRef } from "../farm/areas";
import { pool, sizeClasses } from "../farm/distribution";
import { rateReliability } from "../farm/reliability";
import { getStore } from "../farm/store";
import type { AreaRef, Figure, Reliability, SizeClass } from "../farm/types";
import type { FigureLog } from "./figures";

const line = (what: string, max = 400) => z.string().min(3).max(max).describe(what);

export const briefInput = z.object({
  title: line("Short title naming the place and the question. No figures.", 90),
  question: line("The question this brief answers, in the person's terms.", 240),
  answer: line("The answer in one to three sentences, with its key figures as {{ids}}.", 600),
  findings: z.array(line("One finding, with figures as {{ids}}.")).min(2).max(5),
  next_steps: z.array(line("A concrete next step for the reader.", 300)).min(1).max(4),
  cautions: z.array(line("Something specific to this area that limits the answer.", 300)).max(3).default([]),
  assumptions: z.array(line("An assumption the person gave or agreed to.", 300)).max(5).default([]),
  chart_area_ids: z.array(z.string().max(80)).min(1).max(3).describe("One to three areas for the farm size chart."),
  follow_ups: z.array(line("A question the person could ask next, written as they would ask it.", 120)).min(2).max(3),
});

export type Brief = Omit<z.infer<typeof briefInput>, "chart_area_ids"> & {
  areas: AreaRef[];
  charts: { areaId: string; areaName: string; classes: SizeClass[] }[];
  figures: Figure[];
  reliability: Reliability & { areaName: string };
};

export type BriefResult = { ok: true; brief: Brief } | { ok: false; problems: string[] };

const ORDER = { weak: 0, moderate: 1, stronger: 2 };

/** Check a draft. It is only accepted when every number has a source. */
export async function buildBrief(input: z.infer<typeof briefInput>, log: FigureLog): Promise<BriefResult> {
  const { chart_area_ids, ...text } = input;
  const texts = [text.title, text.question, text.answer, ...text.findings, ...text.next_steps, ...text.cautions, ...text.assumptions];
  const problems: string[] = [];
  for (const t of texts) {
    for (const id of log.unknownIds(t)) problems.push(`No tool returned a figure with the id "${id}".`);
    for (const n of log.unsourced(t, true)) problems.push(`"${n}" is typed as a number. Use the figure's {{id}}, or leave it out.`);
  }
  if (!log.used([text.answer, ...text.findings]).length) problems.push("The answer and findings use no figures. Run a tool first and cite its figures.");
  if (/\{\{/.test(text.title)) problems.push("Leave figures out of the title.");
  const list = [];
  for (const id of [...new Set(chart_area_ids)]) {
    try {
      const area = await getArea(id);
      const d = pool(getStore(), area);
      list.push({ area, classes: sizeClasses(d), rating: rateReliability(area, d) });
    } catch {
      problems.push(`There is no area with the id "${id}" for the chart.`);
    }
  }
  if (problems.length) return { ok: false, problems: [...new Set(problems)] };
  const lowest = [...list].sort((a, b) => ORDER[a.rating.level] - ORDER[b.rating.level])[0];
  const render = (t: string) => log.render(t);
  return {
    ok: true,
    brief: {
      title: text.title,
      question: text.question,
      answer: render(text.answer),
      findings: text.findings.map(render),
      next_steps: text.next_steps.map(render),
      cautions: text.cautions.map(render),
      assumptions: text.assumptions.map(render),
      follow_ups: text.follow_ups,
      areas: list.map(({ area }) => toRef(area)),
      charts: list.map(({ area, classes }) => ({ areaId: area.id, areaName: area.name, classes })),
      figures: log.used(texts),
      reliability: { ...lowest.rating, areaName: lowest.area.name },
    },
  };
}
