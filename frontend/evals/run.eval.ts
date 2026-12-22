/**
 * Sends the questions through the app's real chat route and saves the answers.
 * Only the model name is replaced. From `frontend`:
 *   EVAL_MODEL=anthropic/claude-sonnet-5.6 EVAL_OUT=out.json node --env-file=.env node_modules/vitest/vitest.mjs run --config evals/vitest.config.mts
 * EVAL_ONLY limits it to some question ids. SPEND_PER_DAY_USD stops new questions once that much is spent.
 */
import { writeFileSync } from "node:fs";
import { AsyncLocalStorage } from "node:async_hooks";
import { expect, it, vi } from "vitest";
import { questions, type Question } from "./questions";

const shared = vi.hoisted(() => ({ models: new Set<string>(), later: undefined as unknown as AsyncLocalStorage<(() => void)[]> }));
shared.later = new AsyncLocalStorage();

vi.mock("@/lib/agent/config", async (original) => ({ ...(await original<object>()), MODEL: process.env.EVAL_MODEL }));
vi.mock("next/server", () => ({ after: (fn: () => void) => shared.later.getStore()?.push(fn) }));
vi.mock("@/lib/agent/agent", async (original) => {
  const real = await original<typeof import("@/lib/agent/agent")>();
  return {
    ...real,
    stepCost: (step: Parameters<typeof real.stepCost>[0] & { response?: { modelId?: string } }) => {
      if (step.response?.modelId) shared.models.add(step.response.modelId);
      return real.stepCost(step);
    },
  };
});

const { POST } = await import("@/app/api/chat/route");
const { loadChat } = await import("@/lib/server/chats");
const { isToolPart, toolName } = await import("@/lib/agent/messages");

async function send(body: object) {
  const jobs: (() => void)[] = [];
  const start = Date.now();
  return shared.later.run(jobs, async () => {
    const response = await POST(new Request("http://localhost/api/chat", { method: "POST", body: JSON.stringify(body) }));
    if (!response.ok) return { status: response.status, text: await response.text(), usd: 0, steps: 0, seconds: 0 };
    let text = "";
    let error = "";
    for (const line of (await response.text()).split("\n")) {
      if (!line.startsWith("data: {")) continue;
      const chunk = JSON.parse(line.slice(6));
      if (chunk.type === "text-delta") text += chunk.delta;
      if (chunk.type === "text-end") text += "\n\n";
      if (chunk.type === "error") error = chunk.errorText;
    }
    const seconds = (Date.now() - start) / 1000;
    let log = "";
    const info = console.info;
    console.info = (m: string) => void (log += m);
    jobs.forEach((job) => job());
    console.info = info;
    const [, steps, usd] = /answer: (\d+) steps, ([\d.]+) USD/.exec(log) ?? [];
    return { status: 200, text: text.trim(), error, usd: Number(usd ?? 0), steps: Number(steps ?? 0), seconds };
  });
}

async function run(q: Question) {
  const id = `eval-${q.id}-${Date.now()}`;
  const replies = [];
  for (const turn of q.turns) {
    let body: object = { id, text: turn };
    if (typeof turn !== "string") {
      const open = (await loadChat(id)).at(-1)?.parts.filter((p) => isToolPart(p) && p.state === "approval-requested") ?? [];
      if (!open.length) { replies.push({ status: 0, text: "", error: "nothing to approve", usd: 0, steps: 0, seconds: 0 }); continue; }
      body = { id, approvals: open.map((p) => ({ id: (p as { approval: { id: string } }).approval.id, approved: turn.approve })) };
    }
    replies.push(await send(body));
  }
  const parts = (await loadChat(id)).flatMap((m) => m.parts).filter(isToolPart);
  const tools = parts.map((p) => ({ name: toolName(p), input: p.input, state: p.state }));
  const drafts = parts.filter((p) => toolName(p) === "write_brief" && p.state === "output-available").map((p) => p.output as { ok: boolean; brief?: Record<string, unknown>; problems?: string[] });
  const brief = drafts.find((d) => d.ok)?.brief;
  return { id: q.id, group: q.group, replies, tools, rejected: drafts.filter((d) => !d.ok).map((d) => d.problems), brief: brief && { title: brief.title, answer: brief.answer, findings: brief.findings, next_steps: brief.next_steps, cautions: brief.cautions, assumptions: brief.assumptions, follow_ups: brief.follow_ups } };
}

it("answers the questions", async () => {
  expect(process.env.EVAL_MODEL).toBeTruthy();
  const only = process.env.EVAL_ONLY?.split(",");
  const queue = questions.filter((q) => !only || only.includes(q.id));
  const results: Awaited<ReturnType<typeof run>>[] = [];
  const save = () => writeFileSync(process.env.EVAL_OUT ?? "evals/out.json", JSON.stringify({ model: process.env.EVAL_MODEL, answeredBy: [...shared.models], results }, null, 1));
  await Promise.all(Array.from({ length: 5 }, async () => {
    for (let q = queue.shift(); q; q = queue.shift()) { results.push(await run(q)); save(); }
  }));
  expect(results.length).toBeGreaterThan(0);
});
