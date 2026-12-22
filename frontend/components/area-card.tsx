"use client";

import { MessageCircleQuestionIcon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ToolResult } from "@/lib/farm/types";
import { FigureCitation } from "./figure-citation";
import { ReliabilityLabel } from "./reliability-label";
import { SizeChart } from "./size-chart";

export type PickedArea = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; result: ToolResult };

/** Facts for the area someone clicked. Comes straight from the maps, no AI. */
export function AreaCard({ picked, onAsk, onClose }: { picked: PickedArea; onAsk: (name: string) => void; onClose: () => void }) {
  const close = (
    <Button variant="ghost" size="icon-sm" aria-label="Close" onClick={onClose} className="-mt-1 -mr-1 ml-auto">
      <XIcon />
    </Button>
  );
  const box = "absolute bottom-3 left-3 z-10 flex max-h-[calc(100%-9rem)] w-80 max-w-[calc(100%-1.5rem)] flex-col gap-3 overflow-y-auto rounded bg-white p-4 shadow-lg";
  if (picked.status !== "ready")
    return (
      <div className={box} role="status">
        <div className="flex items-start gap-2 text-sm">
          {picked.status === "loading" ? "Reading the maps…" : picked.message}
          {close}
        </div>
      </div>
    );
  const { result } = picked;
  const area = result.areas[0];
  const rows = ["farms", "median", "share_under_0.5"].flatMap((m) => result.figures.find((f) => f.id === `${area.id}/${m}`) ?? []);
  const labels = ["Farms", "Median size", "Under 0.5 ha"];
  return (
    <section className={box} aria-label={area.fullName}>
      <div className="flex items-start gap-2">
        <div className="min-w-0">
          <h2 className="text-lg leading-tight font-medium text-brand-70">{area.name}</h2>
          <p className="text-xs text-muted-foreground">{area.fullName.split(", ").slice(1).join(", ")}</p>
        </div>
        {close}
      </div>
      <dl className="grid grid-cols-3 gap-2 text-sm">
        {rows.map((f, i) => (
          <div key={f.id}>
            <dt className="text-xs text-muted-foreground">{labels[i]}</dt>
            <dd>
              <FigureCitation figure={f}>{f.display.replace(" farms", "")}</FigureCitation>
            </dd>
          </div>
        ))}
      </dl>
      {result.classes?.[0] && <SizeChart areaName={area.name} classes={result.classes[0].classes} />}
      {result.reliability && <ReliabilityLabel value={result.reliability} />}
      <Button onClick={() => onAsk(area.fullName)}>
        <MessageCircleQuestionIcon />
        Ask about this area
      </Button>
    </section>
  );
}
