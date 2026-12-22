"use client";

import { Badge } from "@/components/ui/badge";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card";
import { SOURCES } from "@/lib/farm/sources";
import type { Figure, FigureKind } from "@/lib/farm/types";

export const KIND_LABEL: Record<FigureKind, string> = {
  map: "Map estimate",
  survey: "Survey result",
  paper: "Printed in the paper",
  scenario: "Scenario",
};

/** A figure in running text. Hover, focus or tap shows where it comes from. */
export function FigureCitation({ figure, children }: { figure: Figure; children: React.ReactNode }) {
  const source = SOURCES[figure.source];
  return (
    <HoverCard>
      <HoverCardTrigger
        delay={80}
        closeDelay={120}
        render={
          <button
            type="button"
            className="cursor-help rounded-sm font-semibold text-brand-70 underline decoration-brand-50 decoration-dotted underline-offset-4 outline-none hover:bg-brand-5 focus-visible:ring-2 focus-visible:ring-ring print:no-underline"
          />
        }
      >
        {children}
      </HoverCardTrigger>
      <HoverCardContent className="flex w-72 flex-col gap-2 text-sm">
        <Badge variant="secondary">{KIND_LABEL[figure.kind]}</Badge>
        <p className="font-medium">{figure.label}</p>
        <p className="text-2xl font-light text-brand-70">{figure.display}</p>
        <p className="text-muted-foreground">{figure.method}</p>
        {source.url ? (
          <a href={source.url} target="_blank" rel="noreferrer" className="text-brand-70 underline underline-offset-4">
            {source.title}
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        ) : (
          <p>{source.title}</p>
        )}
      </HoverCardContent>
    </HoverCard>
  );
}
