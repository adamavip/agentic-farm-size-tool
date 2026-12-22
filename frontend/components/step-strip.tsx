import { CheckIcon } from "lucide-react";
import { isToolPart, toolName, type ChatMessage } from "@/lib/agent/messages";
import type { BriefResult } from "@/lib/agent/brief";

const STEPS = ["Locate", "Compute", "Brief", "Your check", "Go deeper"];
const LOCATE = new Set(["resolve_place", "places_near", "travel_time_area", "circle_area"]);
const DEEPER = new Set(["scenario", "sampling_frame"]);

/** Which of the five steps are done, read from what the tools really did. */
export function stepsDone(messages: ChatMessage[]): boolean[] {
  const done = [false, false, false, false, false];
  let briefAt = -1;
  messages.forEach((message, index) => {
    if (message.role === "user" && briefAt >= 0 && index > briefAt) done[3] = true;
    for (const part of message.parts) {
      if (!isToolPart(part) || part.state !== "output-available") continue;
      const name = toolName(part);
      if (name === "write_brief") {
        if ((part.output as BriefResult).ok) {
          done[2] = true;
          briefAt = index;
        }
      } else if (LOCATE.has(name)) done[0] = true;
      else if (DEEPER.has(name)) done[3] = done[4] = true;
      else done[0] = done[1] = true;
    }
  });
  return done;
}

export function StepStrip({ messages }: { messages: ChatMessage[] }) {
  const done = stepsDone(messages);
  const current = done.indexOf(false);
  return (
    <ol className="flex shrink-0 items-center gap-1 border-b px-4 py-2 text-[11px]" aria-label="Progress">
      {STEPS.map((step, i) => (
        <li key={step} aria-current={i === current ? "step" : undefined} className="flex flex-1 flex-col gap-1 aria-[current=step]:font-semibold">
          <span className={`h-1 rounded-full ${done[i] ? "bg-brand-60" : i === current ? "bg-brand-30" : "bg-border"}`} />
          <span className="flex items-center gap-0.5 whitespace-nowrap">
            {done[i] && <CheckIcon className="size-3 text-brand-60" aria-label="Done:" />}
            {step}
          </span>
        </li>
      ))}
    </ol>
  );
}
