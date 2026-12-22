import type { UIMessage } from "ai";
import type { FarmToolName } from "../farm/tools";
import type { ToolResult } from "../farm/types";
import type { briefInput, BriefResult } from "./brief";
import type { z } from "zod";

export type ChatTools = {
  [K in FarmToolName]: { input: Record<string, unknown>; output: ToolResult };
} & { write_brief: { input: z.input<typeof briefInput>; output: BriefResult } };

export type ChatMessage = UIMessage<unknown, Record<string, never>, ChatTools>;
export type ChatPart = ChatMessage["parts"][number];
export type ToolPart = Extract<ChatPart, { toolCallId: string; type: `tool-${string}` }>;

export const isToolPart = (part: ChatPart): part is ToolPart => part.type.startsWith("tool-");
export const toolName = (part: ToolPart) => part.type.slice(5) as FarmToolName | "write_brief";
export const messageText = (message: ChatMessage) =>
  message.parts.flatMap((p) => (p.type === "text" ? [p.text] : [])).join("\n\n");
