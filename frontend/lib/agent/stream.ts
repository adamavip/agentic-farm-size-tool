import type { UIMessageChunk } from "ai";
import type { FigureLog } from "./figures";

export const EMPTY_REPLY =
  "I could not finish an answer to that. Try asking about one area at a time, or put the question another way.";
export const REFUSED_REPLY = "I can't help with that one. I can answer questions about farm sizes and numbers in sub-Saharan Africa.";

/** Where text can be released: after a full line or sentence, never inside {{an id}}. */
function releasePoint(text: string): number {
  let point = 0;
  for (const match of text.matchAll(/\n|[.!?](?=\s)/g)) {
    const end = match.index + match[0].length;
    const before = text.slice(0, end);
    if ((before.match(/\{\{/g) ?? []).length === (before.match(/\}\}/g) ?? []).length) point = end;
  }
  return point;
}

/** Fill in figures on the way to the browser, one sentence at a time. */
export function fillFigures(log: FigureLog): TransformStream<UIMessageChunk, UIMessageChunk> {
  const waiting = new Map<string, string>();
  let wrote = false;
  let asked = false;
  return new TransformStream({
    transform(chunk, controller) {
      if (chunk.type === "text-delta") {
        const text = (waiting.get(chunk.id) ?? "") + chunk.delta;
        const point = releasePoint(text);
        waiting.set(chunk.id, text.slice(point));
        if (point > 0) controller.enqueue({ ...chunk, delta: log.render(text.slice(0, point)) });
        if (text.trim()) wrote = true;
        return;
      }
      if (chunk.type === "text-end") {
        const rest = waiting.get(chunk.id);
        waiting.delete(chunk.id);
        if (rest) controller.enqueue({ type: "text-delta", id: chunk.id, delta: log.render(rest) });
      }
      if (chunk.type === "tool-approval-request") asked = true;
      if (chunk.type === "finish" && !wrote && !asked) {
        const id = "fallback";
        controller.enqueue({ type: "text-start", id });
        controller.enqueue({ type: "text-delta", id, delta: chunk.finishReason === "content-filter" ? REFUSED_REPLY : EMPTY_REPLY });
        controller.enqueue({ type: "text-end", id });
      }
      controller.enqueue(chunk);
    },
  });
}
