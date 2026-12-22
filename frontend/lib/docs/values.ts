import { limits, MAX_TURNS } from "@/lib/agent/config";
import { farmTools } from "@/lib/farm/tools";
import { BRIEF_TOOL, type DocTool } from "./pages";

/** Numbers the docs text refers to, read from the settings so that the two cannot drift apart. */
export const docValues = (): Record<string, number> => ({
  perDay: limits().questionsPerVisitorPerDay,
  perChat: MAX_TURNS,
  mcpPerDay: limits().mcpCallsPerVisitorPerDay,
  toolCount: Object.keys(farmTools).length,
});

export const toolInfo = (name: DocTool) => (name === "write_brief" ? BRIEF_TOOL : farmTools[name]);
