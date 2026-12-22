import { tool, ToolLoopAgent, isStepCount, type ToolSet } from "ai";
import { farmTools, forModel, type FarmTool, type FarmToolName } from "../farm/tools";
import { briefInput, buildBrief } from "./brief";
import { EFFORT, MAX_STEPS, MODEL, QUESTION_BUDGET_USD } from "./config";
import type { FigureLog } from "./figures";
import { SYSTEM_PROMPT } from "./prompt";

export function buildTools(log: FigureLog): ToolSet {
  const tools: ToolSet = {};
  for (const name of Object.keys(farmTools) as FarmToolName[]) {
    const farmTool = farmTools[name] as unknown as FarmTool;
    tools[name] = tool({
      description: farmTool.description,
      inputSchema: farmTool.inputSchema,
      execute: async (input) => {
        const result = await farmTool.run(input);
        log.addResult(input, result);
        return result;
      },
      toModelOutput: ({ output }) => ({ type: "json", value: JSON.parse(JSON.stringify(forModel(output))) }),
    });
  }
  tools.write_brief = tool({
    description:
      "Write the one-page brief the person can keep. Every result must be a {{figure id}} from an earlier tool call. Returns problems to fix if a number has no source.",
    inputSchema: briefInput,
    execute: (input) => buildBrief(input, log),
    toModelOutput: ({ output }) => ({
      type: "json",
      value: output.ok ? { accepted: true } : { accepted: false, problems: output.problems },
    }),
  });
  return tools;
}

/** What the AI Gateway charged for one step, in US dollars. */
export function stepCost(step: { providerMetadata?: Record<string, Record<string, unknown> | undefined> }): number {
  const cost = Number(step.providerMetadata?.gateway?.cost);
  return Number.isFinite(cost) ? cost : 0;
}

export function createAgent(log: FigureLog) {
  return new ToolLoopAgent({
    model: MODEL,
    instructions: SYSTEM_PROMPT,
    tools: buildTools(log),
    maxOutputTokens: 8000,
    stopWhen: isStepCount(MAX_STEPS),
    // The person confirms the area and assumptions before these run.
    toolApproval: { scenario: "user-approval", sampling_frame: "user-approval" },
    prepareStep: ({ steps }) => {
      const spent = steps.reduce((sum, step) => sum + stepCost(step), 0);
      if (steps.length >= MAX_STEPS - 1 || spent >= QUESTION_BUDGET_USD) return { toolChoice: "none" as const };
      return {};
    },
    providerOptions: { anthropic: { effort: EFFORT }, gateway: { caching: "auto" } },
  });
}
