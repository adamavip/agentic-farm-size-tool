"use client";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatCount, formatShare } from "@/lib/farm/format";
import type { SizeClass } from "@/lib/farm/types";

const SERIES = [
  { key: "farmShare", label: "Share of farms", colour: "var(--chart-1)" },
  { key: "landShare", label: "Share of cropland", colour: "var(--chart-2)" },
] as const;

/** Farms and cropland by farm size class. One scale, 0 to the largest share. */
export function SizeChart({ areaName, classes }: { areaName: string; classes: SizeClass[] }) {
  const top = Math.max(...classes.flatMap((c) => [c.farmShare, c.landShare]), 0.01);
  return (
    <figure className="flex min-w-0 flex-col gap-2">
      <figcaption className="text-sm font-medium">Farm sizes in {areaName}</figcaption>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground" aria-hidden="true">
        {SERIES.map((s) => (
          <span key={s.key} className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-xs" style={{ background: s.colour }} />
            {s.label}
          </span>
        ))}
      </div>
      <table className="w-full border-separate border-spacing-y-1 text-xs">
        <thead className="sr-only">
          <tr>
            <th>Farm size</th>
            <th>Share of farms, then share of cropland</th>
          </tr>
        </thead>
        <tbody>
          {classes.map((c) => (
            <tr key={c.label}>
              <th scope="row" className="w-24 pr-2 text-left align-middle font-normal whitespace-nowrap">
                {c.label}
              </th>
              <td className="border-l border-border">
                <Tooltip>
                  <TooltipTrigger
                    render={<div tabIndex={0} className="flex flex-col gap-0.5 rounded-r-sm py-0.5 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring" />}
                  >
                    {SERIES.map((s) => (
                      <span key={s.key} className="flex h-3.5 items-center gap-1.5">
                        <span
                          className="h-2.5 rounded-r-xs"
                          style={{ background: s.colour, width: `max(2px, calc((100% - 4.5rem) * ${c[s.key] / top}))` }}
                        />
                        <span className="tabular-nums">
                          <span className="sr-only">{s.label}: </span>
                          {formatShare(c[s.key])}
                        </span>
                      </span>
                    ))}
                  </TooltipTrigger>
                  <TooltipContent>
                    {c.label}: {formatCount(c.farms)} farms, {formatShare(c.farmShare)} of farms and {formatShare(c.landShare)} of cropland
                  </TooltipContent>
                </Tooltip>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
