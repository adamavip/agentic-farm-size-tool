import { beforeEach, describe, expect, it, vi } from "vitest";
import type { UIMessageChunk } from "ai";
import { briefInput, buildBrief } from "@/lib/agent/brief";
import { FigureLog, figureIdFromLink } from "@/lib/agent/figures";
import { EMPTY_REPLY, fillFigures } from "@/lib/agent/stream";
import { findAreas } from "@/lib/farm/areas";
import { runFarmTool } from "@/lib/farm/tools";
import { MemoryKv, RedisKv } from "@/lib/server/kv";
import { checkQuestion, recordSpend, visitorCode } from "@/lib/server/limits";

async function profileLog() {
  const id = findAreas("Dedza")[0].id;
  const log = new FigureLog();
  log.addGiven("How many farms in Dedza are under 0.5 ha? We have 2,000 kits.");
  const input = { area_id: id };
  log.addResult(input, await runFarmTool("farm_profile", input));
  return { id, log };
}

describe("figures", () => {
  it("fills in ids and links them to their source", async () => {
    const { id, log } = await profileLog();
    const text = log.render(`Dedza has {{${id}/farms}}.`);
    const href = /\((#[^)]+)\)/.exec(text)![1];
    expect(text).toContain(" farms](");
    expect(figureIdFromLink(href)).toBe(`${id}/farms`);
  });

  it("takes out numbers with no source, and keeps the person's own", async () => {
    const { log } = await profileLog();
    expect(log.render("About 412,345 farms are under 0.5 ha, and you have 2,000 kits.")).toBe(
      "About (number removed: no source) farms are under 0.5 ha, and you have 2,000 kits.",
    );
    expect(log.render("Two options:\n1. Start small.\n2. Wait.")).toContain("2. Wait.");
    expect(log.render("See {{made/up}}.")).toBe("See (figure not available).");
  });

  it("fills in figures while streaming, even when an id is cut in pieces", async () => {
    const { id, log } = await profileLog();
    const token = `{{${id}/share_under_0.5}}`;
    const chunks: UIMessageChunk[] = [
      { type: "text-start", id: "a" },
      { type: "text-delta", id: "a", delta: `In Dedza ${token.slice(0, 5)}` },
      { type: "text-delta", id: "a", delta: `${token.slice(5)} are small. Another 98` },
      { type: "text-delta", id: "a", delta: "765 are not." },
      { type: "text-end", id: "a" },
      { type: "finish" },
    ];
    const out = await collect(chunks, log);
    expect(out).toMatch(/^In Dedza \[53%\]\(#figure=.+\) are small\. Another \(number removed: no source\) are not\.$/);
  });

  it("says something when the model wrote nothing", async () => {
    expect(await collect([{ type: "finish" }], new FigureLog())).toBe(EMPTY_REPLY);
  });
});

async function collect(chunks: UIMessageChunk[], log: FigureLog) {
  const stream = new ReadableStream<UIMessageChunk>({
    start(c) {
      chunks.forEach((x) => c.enqueue(x));
      c.close();
    },
  }).pipeThrough(fillFigures(log));
  let text = "";
  const reader = stream.getReader();
  for (let r = await reader.read(); !r.done; r = await reader.read()) if (r.value.type === "text-delta") text += r.value.delta;
  return text;
}

describe("brief", () => {
  const draft = (id: string, over: object = {}) =>
    briefInput.parse({
      title: "Small farms in Dedza",
      question: "How many farms are under 0.5 ha?",
      answer: `{{${id}/farms_under_0.5}} are under 0.5 ha.`,
      findings: [`The median farm is {{${id}/median}}.`, `They hold {{${id}/land_share_under_0.5}} of the cropland.`],
      next_steps: ["Check the list with the district office."],
      chart_area_ids: [id],
      follow_ups: ["What if a third take part?", "Which districts are similar?"],
      ...over,
    });

  it("accepts a draft where every number has a source", async () => {
    const { id, log } = await profileLog();
    const result = await buildBrief(draft(id), log);
    if (!result.ok) throw new Error(result.problems.join(" "));
    expect(result.brief.answer).toMatch(/^\[191,000 farms\]/);
    expect(result.brief.figures).toHaveLength(3);
    expect(result.brief.charts[0].classes).toHaveLength(5);
    expect(result.brief.reliability.level).toBe("stronger");
  });

  it("sends back typed results, unknown ids and unknown areas", async () => {
    const { id, log } = await profileLog();
    const typed = await buildBrief(draft(id, { answer: "191,000 farms are under 0.5 ha." }), log);
    const unknown = await buildBrief(draft(id, { findings: ["{{x/y}} farms.", "Fine."], chart_area_ids: ["NOPE"] }), log);
    expect(typed).toMatchObject({ ok: false });
    expect(JSON.stringify(typed)).toContain("191,000");
    expect(JSON.stringify(unknown)).toContain("x/y");
    expect(JSON.stringify(unknown)).toContain("NOPE");
  });
});

describe("limits", () => {
  const holder = globalThis as { __farmKv?: unknown };
  const from = (ip: string) => new Request("http://localhost/api/chat", { headers: { "x-real-ip": ip } });
  beforeEach(() => {
    holder.__farmKv = new MemoryKv();
    vi.unstubAllEnvs();
  });

  it("stops one visitor without stopping others", async () => {
    vi.stubEnv("QUESTIONS_PER_VISITOR_PER_DAY", "2");
    expect(await checkQuestion(from("1.1.1.1"))).toBeUndefined();
    expect(await checkQuestion(from("1.1.1.1"))).toBeUndefined();
    expect((await checkQuestion(from("1.1.1.1")))?.status).toBe(429);
    expect(await checkQuestion(from("2.2.2.2"))).toBeUndefined();
  });

  it("stops everyone at the daily spend, and when switched off", async () => {
    vi.stubEnv("SPEND_PER_DAY_USD", "1");
    await recordSpend(0.6);
    expect(await checkQuestion(from("1.1.1.1"))).toBeUndefined();
    await recordSpend(0.4);
    expect((await checkQuestion(from("3.3.3.3")))?.message).toContain("limit for today");
    vi.stubEnv("ASSISTANT_OFF", "1");
    expect((await checkQuestion(from("4.4.4.4")))?.status).toBe(503);
  });

  it("never keeps a visitor's address", () => {
    expect(visitorCode(from("1.2.3.4"))).toMatch(/^[0-9a-f]{24}$/);
  });

  it("sends the right commands to Redis", async () => {
    const calls: unknown[] = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      calls.push([url, JSON.parse(String(init.body))]);
      return Response.json([{ result: 5 }, { result: 1 }]);
    });
    expect(await new RedisKv("https://redis.example/", "t").add("k", 5, 60)).toBe(5);
    expect(calls).toEqual([["https://redis.example/pipeline", [["INCRBY", "k", 5], ["EXPIRE", "k", 60, "NX"]]]]);
    vi.unstubAllGlobals();
  });
});
