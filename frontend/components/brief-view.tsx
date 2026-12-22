"use client";

import { PrinterIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Brief } from "@/lib/agent/brief";
import { PAPER_URL, SOURCES } from "@/lib/farm/sources";
import { KIND_LABEL } from "./figure-citation";
import { Markdown } from "./markdown";
import { ReliabilityLabel } from "./reliability-label";
import { SizeChart } from "./size-chart";

const NOT_COVERED = [
  "Single farms or villages. Each map cell is about 10 km wide.",
  "Who owns or rents the land, what is grown, what is harvested or what people earn.",
  "Change over time, or anything in the future.",
  "Large commercial farms, which are probably under-counted.",
];

export function BriefView({ brief }: { brief: Brief }) {
  const figures = new Map(brief.figures.map((f) => [f.id, f]));
  const sources = [...new Set(brief.figures.map((f) => f.source))];
  const text = (t: string) => <Markdown figures={figures} inline>{t}</Markdown>;
  const heading = "text-sm font-semibold text-brand-70";
  const trust = (
    <>
      <section className="flex flex-col gap-2 print:break-inside-avoid print:gap-1">
        <h2 className={heading}>How far to trust this</h2>
        <ReliabilityLabel value={brief.reliability} details />
      </section>
      <section className="flex flex-col gap-2 border-l-4 border-programme-soft pl-4 print:gap-1">
        <h2 className={heading}>What these maps cannot tell you</h2>
        <ul className="ml-4 list-disc space-y-1 print:space-y-0">{NOT_COVERED.map((f) => <li key={f}>{f}</li>)}</ul>
      </section>
    </>
  );
  return (
    <article className="mx-auto flex max-w-3xl flex-col gap-6 bg-white p-6 text-sm leading-relaxed sm:p-10 print:max-w-none print:gap-3 print:p-0 print:text-[9pt] print:leading-snug">
      <header className="flex flex-col gap-4 print:gap-2">
        <div className="flex items-start justify-between gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/cgiar-sustainable-farming.png" alt="CGIAR Sustainable Farming" width={190} height={45} className="h-10 w-auto sm:h-[45px] print:h-[45px]" />
          <Button variant="outline" size="sm" className="no-print" onClick={() => window.print()}>
            <PrinterIcon />
            Print or save as PDF
          </Button>
        </div>
        <div className="programme-pattern h-2" aria-hidden="true" />
        <h1 className="text-3xl leading-tight font-light text-brand-70 print:text-2xl">{brief.title}</h1>
        <p className="text-muted-foreground">{brief.question}</p>
      </header>

      <p className="font-serif text-lg leading-relaxed print:text-[11.5pt] print:leading-snug">{text(brief.answer)}</p>

      <div className={`grid gap-6 sm:grid-cols-2 ${brief.charts.length > 1 ? "print:grid-cols-3" : "print:grid-cols-2"} print:gap-4`}>
        {brief.charts.map((c) => (
          <SizeChart key={c.areaId} areaName={c.areaName} classes={c.classes} />
        ))}
        {brief.charts.length === 1 && <div className="flex flex-col gap-5 print:gap-3">{trust}</div>}
      </div>
      {brief.charts.length > 1 && <div className="grid gap-6 sm:grid-cols-2 print:grid-cols-2 print:gap-4">{trust}</div>}

      <section className="flex flex-col gap-2 print:break-inside-avoid print:gap-1">
        <h2 className={heading}>Findings</h2>
        <ul className="ml-5 list-disc space-y-1 print:space-y-0">{brief.findings.map((f) => <li key={f}>{text(f)}</li>)}</ul>
      </section>
      {brief.assumptions.length > 0 && (
        <section className="flex flex-col gap-2 print:break-inside-avoid print:gap-1">
          <h2 className={heading}>Assumptions you gave</h2>
          <ul className="ml-5 list-disc space-y-1 print:space-y-0">{brief.assumptions.map((f) => <li key={f}>{text(f)}</li>)}</ul>
        </section>
      )}
      <section className="flex flex-col gap-2 print:break-inside-avoid print:gap-1">
        <h2 className={heading}>Next steps</h2>
        <ol className="ml-5 list-decimal space-y-1 print:space-y-0">{brief.next_steps.map((f) => <li key={f}>{text(f)}</li>)}</ol>
      </section>
      {brief.cautions.length > 0 && (
        <section className="flex flex-col gap-2 print:break-inside-avoid print:gap-1">
          <h2 className={heading}>Take care</h2>
          <ul className="ml-5 list-disc space-y-1 print:space-y-0">{brief.cautions.map((f) => <li key={f}>{text(f)}</li>)}</ul>
        </section>
      )}

      <section className="flex flex-col gap-2 print:break-inside-avoid print:gap-1">
        <h2 className={heading}>Figures and sources</h2>
        {/* On paper the same figures go in two columns, to stay on one page. */}
        <ul className="hidden columns-2 gap-6 text-[7.5pt] leading-tight print:block">
          {brief.figures.map((f) => (
            <li key={f.id} className="flex break-inside-avoid justify-between gap-2 border-b py-0.5">
              <span>{f.label}</span>
              <span className="text-right whitespace-nowrap">
                {f.display} ({KIND_LABEL[f.kind].toLowerCase()}, {sources.indexOf(f.source) + 1})
              </span>
            </li>
          ))}
        </ul>
        <div className="overflow-x-auto print:hidden">
        <table className="w-full text-left text-xs">
          <thead>
            <tr>
              {["Figure", "Value", "Type", "Source"].map((h) => <th key={h} className="border-b py-1 pr-3 font-semibold">{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {brief.figures.map((f) => (
              <tr key={f.id} className="align-top">
                <td className="border-b py-1 pr-3">{f.label}</td>
                <td className="border-b py-1 pr-3 whitespace-nowrap tabular-nums">{f.display}</td>
                <td className="border-b py-1 pr-3 whitespace-nowrap">{KIND_LABEL[f.kind]}</td>
                <td className="border-b py-1">{sources.indexOf(f.source) + 1}</td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
        <ol className="ml-5 list-decimal text-xs text-muted-foreground print:text-[7pt] print:leading-tight">
          {sources.map((key) => (
            <li key={key} className="wrap-anywhere">
              {SOURCES[key].title}. {SOURCES[key].detail} {SOURCES[key].url}
            </li>
          ))}
        </ol>
        <p className="text-xs wrap-anywhere text-muted-foreground print:text-[7pt] print:leading-tight">
          Modelled estimates from Hougni et al., Nature Food 7, 1322-1332 (2026), {PAPER_URL}. Text written by an AI assistant; every
          figure comes from the maps, the paper or your own assumptions. Check important decisions with local records.
        </p>
      </section>
    </article>
  );
}
