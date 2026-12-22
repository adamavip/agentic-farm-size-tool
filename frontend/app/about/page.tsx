import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import manifest from "@/data/manifest.json";
import { limits, MAX_TURNS } from "@/lib/agent/config";
import { DATA_URL, PAPER_URL } from "@/lib/farm/sources";
import { farmTools } from "@/lib/farm/tools";

export const metadata: Metadata = { title: "About" };

const link = "text-brand-70 underline underline-offset-4";
const million = (n: number) => `${(n / 1e6).toFixed(1)} million`;

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-xl font-medium text-brand-70">{title}</h2>
      {children}
    </section>
  );
}

function boundaryCredits() {
  const groups = new Map<string, Set<string>>();
  for (const { source, licence } of manifest.boundaries) {
    const sources = groups.get(licence) ?? new Set<string>();
    sources.add(source);
    groups.set(licence, sources);
  }
  return [...groups].sort(([a], [b]) => a.localeCompare(b)).map(([licence, sources]) => [licence, [...sources].sort()] as const);
}

export default function About() {
  const { checks } = manifest;
  const { questionsPerVisitorPerDay } = limits();
  const rows = [
    ["Farms", million(checks.farms.map), "About 75 million (49 to 131 million)"],
    ["Farms under 0.5 ha", million(checks.under_0_5.map), "About 24 million"],
    ["Farms under 1 ha", million(checks.under_1.map), "About 40 million"],
    ["Median farm size", `${checks.median_ha.map} ha`, "0.9 ha"],
    ["Mean farm size", `${checks.mean_ha.map.toFixed(1)} ha`, "1.7 ha"],
  ];
  return (
    <>
      <SiteHeader>
        <Link href="/" className="rounded-sm px-3 py-1.5 hover:bg-white/10">Assistant</Link>
        <Link href="/docs" className="rounded-sm px-3 py-1.5 hover:bg-white/10">Docs</Link>
      </SiteHeader>
      <main className="mx-auto flex max-w-3xl flex-col gap-10 px-4 py-10 leading-relaxed">
        <header className="flex flex-col gap-3">
          <h1 className="text-3xl sm:text-4xl leading-tight font-light text-brand-70">About the Farm Size Assistant</h1>
          <p className="font-serif text-lg">
            It answers questions about how many farms there are in sub-Saharan Africa, how large they are and where they lie. The figures come from
            maps published by <a className={link} href={PAPER_URL}>Hougni et al. in Nature Food (2026)</a>.
          </p>
        </header>

        <Section title="How an answer is made">
          <ol className="ml-5 list-decimal space-y-2">
            <li>An AI model reads your question and picks tools: find a place, count farms, compare districts.</li>
            <li>The tools do the arithmetic on the published maps. The AI does not do any arithmetic itself.</li>
            <li>The AI writes the text and marks where each figure goes. The server fills in the figure and its source. It removes any number that has no source.</li>
            <li>You confirm the area and the assumptions before a scenario or a survey sample runs.</li>
          </ol>
          <p>The AI can still misread a question or explain a figure badly. Hover over a figure to see what it measures, and open a step to see the exact values.</p>
        </Section>

        <Section title="What the maps can and cannot tell you">
          <p>
            Each map cell is about 10 km wide. The maps are estimates by a statistical model trained on household surveys from 16 countries. They suit
            planning for a district or a region. They cannot describe one village, one farm, who owns land, or change over time.
          </p>
          <p>
            They are weaker in countries without a survey, and where large commercial farms are common. The paper names the Kano area of Nigeria and
            South Africa as weak spots. Every brief and area card carries a reliability label.
          </p>
          <p>The range of 49 to 131 million farms applies to the whole region only. The paper gives no such range for a country or a district.</p>
        </Section>

        <Section title="Our totals are higher than the paper's">
          <p>Adding up the published maps does not give exactly the numbers printed in the paper. We use the maps and show both.</p>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr>{["", "Added up from the maps", "Printed in the paper"].map((h) => <th key={h} className="border-b py-2 pr-4 font-semibold">{h}</th>)}</tr>
              </thead>
              <tbody>
                {rows.map(([name, map, paper]) => (
                  <tr key={name}>
                    <th scope="row" className="border-b py-2 pr-4 font-normal">{name}</th>
                    <td className="border-b py-2 pr-4 tabular-nums">{map}</td>
                    <td className="border-b py-2 tabular-nums">{paper}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>We do not know the reason for the gap. Shares and typical sizes agree closely, so trust those more than exact counts.</p>
        </Section>

        <Section title="Your privacy">
          <ul className="ml-5 list-disc space-y-2">
            <li>There is no account. Please do not type names, phone numbers or other personal details.</li>
            <li>Your conversation is kept on our server for 24 hours after your last question, so that you can go on with it.</li>
            <li>To apply the daily limits, we turn your internet address into a code that changes every day. We do not store the address itself.</li>
            <li>Your questions go through Vercel AI Gateway to Claude, a model by Anthropic. Anthropic keeps them for up to 30 days for safety checks.</li>
            <li>Mapbox draws the background map, so it receives your internet address and the part of the map you look at. It also receives place names that you ask about if our own list does not have them.</li>
          </ul>
          <p>Limits: {questionsPerVisitorPerDay} questions per person per day and {MAX_TURNS} per conversation.</p>
        </Section>

        <Section title="Use the tools in your own assistant">
          <p>
            The same {Object.keys(farmTools).length} tools are open to any program that speaks MCP, a common way to connect AI assistants to tools. They only read data
            and need no key. Add this site&apos;s address followed by <code className="rounded-sm bg-muted px-1.5 py-0.5 text-sm">/api/mcp</code> as a server (type: HTTP).
          </p>
          <details className="rounded border p-4">
            <summary className="cursor-pointer font-medium">See the tools</summary>
            <dl className="mt-3 flex flex-col gap-3 text-sm">
              {Object.entries(farmTools).map(([name, tool]) => (
                <div key={name}>
                  <dt className="font-mono font-semibold">{name}</dt>
                  <dd>{tool.description}</dd>
                </div>
              ))}
            </dl>
          </details>
        </Section>

        <Section title="Data credits">
          <p>
            Farm sizes and farm counts: Hougni et al. (2026), <a className={link} href={DATA_URL}>maps on Zenodo</a>. Cropland, population, cattle, rainfall, maize
            potential and travel time are the layers published with those maps. Background map: Mapbox and OpenStreetMap.
          </p>
          <p>
            Boundaries: <a className={link} href="https://www.geoboundaries.org">geoBoundaries</a>, release 6, simplified for display. They differ slightly from those used in the
            paper. They do not express any opinion on the legal status of a territory or its borders.
          </p>
          <details className="rounded border p-4">
            <summary className="cursor-pointer font-medium">See boundary sources and licences</summary>
            <dl className="mt-3 flex flex-col gap-3 text-sm">
              {boundaryCredits().map(([licence, sources]) => (
                <div key={licence}>
                  <dt className="font-semibold">{licence}</dt>
                  <dd className="text-muted-foreground">{sources.join("; ")}</dd>
                </div>
              ))}
            </dl>
          </details>
        </Section>
      </main>
    </>
  );
}
