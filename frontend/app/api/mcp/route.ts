import { createMcpHandler } from "mcp-handler";
import { FarmToolError } from "@/lib/farm/errors";
import { SOURCES } from "@/lib/farm/sources";
import { farmTools, forModel, type FarmTool, type FarmToolName } from "@/lib/farm/tools";
import { checkMcp } from "@/lib/server/limits";

export const maxDuration = 60;

/** The same tools the assistant uses, open to any MCP client. Read only. */
const handler = createMcpHandler(
  (server) => {
    for (const name of Object.keys(farmTools) as FarmToolName[]) {
      const tool = farmTools[name] as unknown as FarmTool;
      server.registerTool(
        name,
        {
          title: tool.title,
          description: tool.description,
          inputSchema: tool.inputSchema,
          annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: Boolean(tool.usesNetwork) },
        },
        async (input: unknown) => {
          try {
            const result = await tool.run(input as never);
            const keys = [...new Set(result.figures.map((f) => f.source))];
            const answer = {
              ...forModel(result),
              ...(result.figures.length
                ? { figures: result.figures.map(({ id, label, value, unit, display, kind, method, source }) => ({ id, label, value, unit, display, kind, method, source })) }
                : {}),
              sources: Object.fromEntries(keys.map((k) => [k, SOURCES[k]])),
            };
            return { content: [{ type: "text" as const, text: JSON.stringify(answer) }] };
          } catch (error) {
            const text = error instanceof FarmToolError ? error.message : "The tool failed. Try again in a moment.";
            if (!(error instanceof FarmToolError)) console.error("mcp tool failed:", name);
            return { isError: true, content: [{ type: "text" as const, text }] };
          }
        },
      );
    }
  },
  {
    serverInfo: { name: "farm-size-tool", version: "1.0.0" },
    instructions:
      "Farm numbers and sizes in sub-Saharan Africa from Hougni et al. (Nature Food, 2026). Start with resolve_place to get an area id. Quote each figure's display value with its source, and pass on the reliability label. These are modelled estimates for 10 km cells.",
  },
);

async function limited(request: Request): Promise<Response> {
  const refusal = await checkMcp(request);
  return refusal ? Response.json({ message: refusal.message }, { status: refusal.status }) : handler(request);
}

export { limited as GET, limited as POST };
