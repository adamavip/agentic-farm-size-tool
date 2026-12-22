"use client";

import { CalculatorIcon, MapPinnedIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Item, ItemActions, ItemContent, ItemMedia, ItemTitle } from "@/components/ui/item";
import { toolName, type ToolPart } from "@/lib/agent/messages";

type Props = { part: ToolPart; areaNames: Map<string, string>; disabled: boolean; onAnswer: (approved: boolean) => void };

/** Shows the exact assumptions a calculation will use, and waits for a yes. */
export function ConfirmRun({ part, areaNames, disabled, onAnswer }: Props) {
  const input = (part.input ?? {}) as Record<string, unknown>;
  const sample = toolName(part) === "sampling_frame";
  const min = Number(input.min_ha ?? 0);
  const max = input.max_ha as number | null | undefined;
  const size = max == null ? (min > 0 ? `${min} ha or more` : "All farms") : min > 0 ? `${min} to ${max} ha` : `Under ${max} ha`;
  const id = String(input.area_id ?? "");
  const rows: [string, string][] = [["Area", areaNames.get(id) ?? id], ["Farm size", size]];
  if (sample) {
    rows.push(["Clusters", String(input.clusters ?? 20)], ["Households per cluster", String(input.households_per_cluster ?? 12)]);
    rows.push(["Likeness of farms in a cluster", `${input.intra_cluster_correlation ?? 0.1} (0 none, 1 identical)`]);
  } else {
    rows.push(["Farms taking part", `${input.reach_percent}%`]);
    if (input.rate_per_ha) rows.push(["Rate", `${input.rate_per_ha} ${input.rate_unit ?? "units"} per ha`]);
    if (input.price_per_unit) rows.push(["Price", `${input.currency ?? ""} ${input.price_per_unit} per unit`.trim()]);
  }
  return (
    <Item variant="outline" className="border-brand-60 bg-brand-5">
      <ItemMedia variant="icon">{sample ? <MapPinnedIcon /> : <CalculatorIcon />}</ItemMedia>
      <ItemContent>
        <ItemTitle>{sample ? "Draw this survey sample?" : "Run this scenario?"}</ItemTitle>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-0.5 text-sm">
          {rows.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-muted-foreground">{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      </ItemContent>
      <ItemActions>
        <Button size="sm" variant="outline" disabled={disabled} onClick={() => onAnswer(false)}>Change it</Button>
        <Button size="sm" disabled={disabled} onClick={() => onAnswer(true)}>{sample ? "Draw sample" : "Run scenario"}</Button>
      </ItemActions>
    </Item>
  );
}
