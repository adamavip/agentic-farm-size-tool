"use client";

import { ArrowUpRightIcon, BookOpenIcon, CalculatorIcon, FileTextIcon, MapPinIcon } from "lucide-react";
import {
  Trace,
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from "@/components/ui/trace";
import { toolName, type ToolPart } from "@/lib/agent/messages";
import type { BriefResult } from "@/lib/agent/brief";
import { SOURCES } from "@/lib/farm/sources";
import type { Figure, ToolResult } from "@/lib/farm/types";

type Label = [running: string, done: string];
const LABELS: Record<string, Label> = {
  resolve_place: ["Finding the place", "Found the place"],
  places_near: ["Finding the point", "Found the point"],
  farm_profile: ["Reading farm sizes", "Read farm sizes"],
  farms_by_size: ["Counting farms", "Counted farms"],
  rank_areas: ["Ranking areas", "Ranked areas"],
  compare_areas: ["Comparing areas", "Compared areas"],
  area_context: ["Reading rainfall and access", "Read rainfall and access"],
  scenario: ["Working out the scenario", "Worked out the scenario"],
  sampling_frame: ["Drawing the sample", "Drew the sample"],
  reliability: ["Checking reliability", "Checked reliability"],
  travel_time_area: ["Drawing the travel-time area", "Drew the travel-time area"],
  circle_area: ["Drawing the circle", "Drew the circle"],
  write_brief: ["Writing the brief", "Wrote the brief"],
};
const LOCATE = new Set(["resolve_place", "places_near", "travel_time_area", "circle_area"]);

export function ToolSteps({ parts, busy }: { parts: ToolPart[]; busy: boolean }) {
  const shown = parts.filter((p) => p.state !== "approval-requested");
  if (!shown.length) return null;
  return (
    <Trace>
      {shown.map((part) => (
        <ToolStep key={part.toolCallId} part={part} busy={busy} />
      ))}
    </Trace>
  );
}

function ToolStep({ part, busy }: { part: ToolPart; busy: boolean }) {
  const name = toolName(part);
  const [running, done] = LABELS[name] ?? ["Working", "Done"];
  const icon = LOCATE.has(name) ? <MapPinIcon /> : name === "write_brief" ? <FileTextIcon /> : <CalculatorIcon />;
  const line = (title: string, status?: "running" | "error") => (
    <TraceLine status={status}>
      <TraceIcon>{icon}</TraceIcon>
      <TraceTitle>{title}</TraceTitle>
    </TraceLine>
  );

  if (part.state === "output-denied" || (part.state === "approval-responded" && !part.approval.approved)) return line(`${done.split(" ")[0] === "Drew" ? "Sample" : "Scenario"} not run`);
  if (part.state === "output-error") return line(part.errorText, "error");
  if (part.state !== "output-available") return line(busy ? running : `${running} (stopped)`, busy ? "running" : undefined);

  if (name === "write_brief") {
    const output = part.output as BriefResult;
    return line(output.ok ? done : "Sent the draft back: a number had no source");
  }
  const output = part.output as ToolResult;
  const place = output.areas.length === 1 ? `: ${output.areas[0].name}` : "";
  return (
    <TraceCollapsible>
      <TraceCollapsibleTrigger>{line(done + place)}</TraceCollapsibleTrigger>
      <TraceCollapsibleContent>
        <div className="flex max-h-72 flex-col gap-3 overflow-auto rounded border bg-muted p-3 text-xs">
          <div>
            <p className="font-semibold">Tool: {name}</p>
            <pre className="whitespace-pre-wrap">{JSON.stringify(part.input, null, 1)}</pre>
          </div>
          {output.table && <Rows columns={output.table.columns} rows={output.table.rows} />}
          {output.figures.length > 0 && (
            <Rows columns={["Figure", "Shown", "Exact value"]} rows={output.figures.map((f) => [f.label, f.display, f.value.toLocaleString("en-US", { maximumSignificantDigits: 6 })])} />
          )}
          {output.notes.map((n) => (
            <p key={n}>{n}</p>
          ))}
        </div>
      </TraceCollapsibleContent>
    </TraceCollapsible>
  );
}

function Rows({ columns, rows }: { columns: string[]; rows: (string | number)[][] }) {
  return (
    <table className="w-full text-left">
      <thead>
        <tr>
          {columns.map((c) => (
            <th key={c} className="border-b py-1 pr-3 font-semibold">{c}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, i) => (
          <tr key={i}>
            {row.map((cell, j) => (
              <td key={j} className="py-1 pr-3 align-top tabular-nums">{cell}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function UsedSources({ figures }: { figures: Figure[] }) {
  const keys = [...new Set(figures.map((f) => f.source))];
  if (!keys.length) return null;
  return (
    <Trace>
      <TraceCollapsible>
        <TraceCollapsibleTrigger>
          <TraceLine>
            <TraceIcon><BookOpenIcon /></TraceIcon>
            <TraceTitle>{keys.length === 1 ? "1 source" : `${keys.length} sources`}</TraceTitle>
          </TraceLine>
        </TraceCollapsibleTrigger>
        <TraceCollapsibleContent>
          <ul className="flex flex-col gap-2 text-sm">
            {keys.map((key) => {
              const { title, detail, url } = SOURCES[key];
              return (
                <li key={key}>
                  {url ? (
                    <a href={url} target="_blank" rel="noreferrer" className="font-medium text-brand-70 underline underline-offset-4">
                      {title}
                      <ArrowUpRightIcon className="ml-0.5 inline size-3.5" aria-hidden="true" />
                      <span className="sr-only"> (opens in a new tab)</span>
                    </a>
                  ) : (
                    <span className="font-medium">{title}</span>
                  )}
                  <p className="text-muted-foreground">{detail}</p>
                </li>
              );
            })}
          </ul>
        </TraceCollapsibleContent>
      </TraceCollapsible>
    </Trace>
  );
}
