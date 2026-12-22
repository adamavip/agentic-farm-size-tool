import { convertToModelMessages, createUIMessageStreamResponse, generateId, toUIMessageStream, type UIMessage } from "ai";
import { after } from "next/server";
import { z } from "zod";
import { createAgent, buildTools, stepCost } from "@/lib/agent/agent";
import { MAX_QUESTION_CHARS, MAX_TURNS } from "@/lib/agent/config";
import { FigureLog } from "@/lib/agent/figures";
import { isToolPart, messageText, toolName, type ChatMessage } from "@/lib/agent/messages";
import { fillFigures } from "@/lib/agent/stream";
import { FarmToolError } from "@/lib/farm/errors";
import { loadChat, saveChat } from "@/lib/server/chats";
import { checkQuestion, checkSpend, recordSpend } from "@/lib/server/limits";

export const maxDuration = 300;

/**
 * The browser sends only what the person just did. The conversation itself,
 * tool results included, is kept on the server, so results cannot be made up.
 */
const bodySchema = z.object({ id: z.string().regex(/^[\w-]{8,64}$/) }).and(
  z.union([
    z.object({ text: z.string().trim().min(1).max(MAX_QUESTION_CHARS) }),
    z.object({ approvals: z.array(z.object({ id: z.string().max(200), approved: z.boolean() })).min(1).max(5) }),
  ]),
);

const problem = (status: number, message: string) => Response.json({ message }, { status });

export async function POST(request: Request) {
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return problem(400, `Questions can be up to ${MAX_QUESTION_CHARS} characters long.`);
  const body = parsed.data;
  try {
    const history = await loadChat(body.id);
    let messages: ChatMessage[];
    if ("text" in body) {
      if (history.filter((m) => m.role === "user").length >= MAX_TURNS)
        return problem(409, "This conversation has reached its limit. Start a new one to go on.");
      const refusal = await checkQuestion(request);
      if (refusal) return problem(refusal.status, refusal.message);
      messages = [...history.map(closePending), { id: generateId(), role: "user", parts: [{ type: "text", text: body.text }] }];
    } else {
      const refusal = await checkSpend();
      if (refusal) return problem(refusal.status, refusal.message);
      const answered = applyApprovals(history, body.approvals);
      if (!answered) return problem(409, "That request has expired. Ask the question again.");
      messages = answered;
    }

    const log = new FigureLog();
    for (const message of messages) {
      if (message.role === "user") log.addGiven(messageText(message));
      for (const part of message.parts)
        if (isToolPart(part) && part.state === "output-available" && toolName(part) !== "write_brief")
          log.addResult(part.input, part.output as Parameters<FigureLog["addResult"]>[1]);
    }

    let steps = 0;
    let spent = 0;
    const result = await createAgent(log).stream({
      messages: await convertToModelMessages(messages as UIMessage[], { tools: buildTools(log), ignoreIncompleteToolCalls: true }),
      abortSignal: request.signal,
      // Counted after every step, so stopping an answer does not hide its cost.
      onStepEnd: async (step) => {
        steps++;
        spent += stepCost(step);
        await recordSpend(stepCost(step)).catch(() => console.error("could not record the cost of a step"));
      },
    });
    after(() => console.info(`answer: ${steps} steps, ${spent.toFixed(4)} USD`));
    const stream = toUIMessageStream({
      stream: result.stream,
      originalMessages: messages as UIMessage[],
      generateMessageId: generateId,
      sendReasoning: false,
      onError: describeError,
      onEnd: ({ messages: all }) => saveChat(body.id, all as ChatMessage[]),
    });
    return createUIMessageStreamResponse({ stream: stream.pipeThrough(fillFigures(log)) });
  } catch (error) {
    console.error("chat failed:", error instanceof Error ? error.message : "unknown error");
    return problem(500, "Something went wrong on our side. Try again in a moment.");
  }
}

function describeError(error: unknown): string {
  if (error instanceof FarmToolError) return error.message;
  console.error("assistant error:", error instanceof Error ? `${error.name}: ${error.message}` : "unknown error");
  return "Something went wrong on our side. Try again in a moment.";
}

/** The person typed instead of answering a request, so that request is closed. */
function closePending(message: ChatMessage): ChatMessage {
  return {
    ...message,
    parts: message.parts.map((part) =>
      isToolPart(part) && part.state === "approval-requested"
        ? ({ ...part, state: "output-denied", approval: { ...part.approval, approved: false, reason: "The person replied instead." } } as unknown as typeof part)
        : part,
    ),
  };
}

function applyApprovals(history: ChatMessage[], answers: { id: string; approved: boolean }[]): ChatMessage[] | undefined {
  const last = history.at(-1);
  if (last?.role !== "assistant") return undefined;
  let open = 0;
  const parts = last.parts.map((part) => {
    if (!isToolPart(part) || part.state !== "approval-requested") return part;
    const answer = answers.find((a) => a.id === part.approval.id);
    if (!answer) {
      open++;
      return part;
    }
    return { ...part, state: "approval-responded", approval: { ...part.approval, approved: answer.approved } } as unknown as typeof part;
  });
  const matched = parts.some((part, i) => part !== last.parts[i]);
  return matched && open === 0 ? [...history.slice(0, -1), { ...last, parts }] : undefined;
}
