"use client";

import ReactMarkdown from "react-markdown";
import { figureIdFromLink } from "@/lib/agent/figures";
import type { Figure } from "@/lib/farm/types";
import { FigureCitation } from "./figure-citation";

/** Assistant text. Raw HTML and images are never rendered. */
export function Markdown({ children, figures, inline }: { children: string; figures: Map<string, Figure>; inline?: boolean }) {
  return (
    <ReactMarkdown
      disallowedElements={["img"]}
      components={{
        p: ({ children }) => (inline ? <>{children}</> : <p className="leading-relaxed">{children}</p>),
        ul: ({ children }) => <ul className="ml-5 list-disc space-y-1">{children}</ul>,
        ol: ({ children }) => <ol className="ml-5 list-decimal space-y-1">{children}</ol>,
        a: ({ href, children }) => {
          const id = figureIdFromLink(href);
          const figure = id ? figures.get(id) : undefined;
          if (figure) return <FigureCitation figure={figure}>{children}</FigureCitation>;
          if (id || !href?.startsWith("https://")) return <>{children}</>;
          return (
            <a href={href} target="_blank" rel="noreferrer nofollow" className="text-brand-70 underline underline-offset-4">
              {children}
            </a>
          );
        },
      }}
    >
      {children}
    </ReactMarkdown>
  );
}
