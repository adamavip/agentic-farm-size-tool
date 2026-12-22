import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRightIcon } from "lucide-react";
import { docLink, Heading, Rich } from "@/components/docs/doc-parts";
import { DOC_GROUPS, DOC_PAGES, TOOL_PAGE, docBySlug, type DocTool } from "@/lib/docs/pages";
import { toolInfo } from "@/lib/docs/values";

export const metadata: Metadata = {
  title: "Docs",
  description: "How to ask the Farm Size Assistant about farm numbers and farm sizes, with a prompt template and a worked example for every tool.",
};

export default function DocsHome() {
  return (
    <>
      <header className="flex flex-col gap-4">
        <p className="text-xs font-semibold tracking-wide text-brand-70 uppercase">Documentation</p>
        <h1 className="text-3xl leading-tight font-light text-brand-70 sm:text-4xl">Farm Size Assistant docs</h1>
        <p className="font-serif text-lg">
          Name a place and a farm size, and ask how many farms there are, how large they are and where they lie. These pages show what each kind
          of question needs, how to word it and how to read the answer. Every page has a prompt template to copy and a worked example.
        </p>
        <p className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <Link href="/docs/first-question" className="inline-flex items-center gap-2 rounded bg-brand-70 px-4 py-2 font-medium text-white hover:bg-brand-80">
            Ask your first question <ArrowRightIcon className="size-4" />
          </Link>
          <Link href="/docs/prompting" className={docLink}>Ask questions the assistant can answer</Link>
        </p>
      </header>

      <section className="flex flex-col gap-6">
        <Heading>Browse by topic</Heading>
        {DOC_GROUPS.map((group) => (
          <div key={group} className="flex flex-col">
            <h3 className="border-b pb-2 font-semibold">{group}</h3>
            {DOC_PAGES.filter((p) => p.group === group).map((p) => (
              <Link key={p.slug} href={`/docs/${p.slug}`} className="group flex items-start gap-4 border-b py-3 hover:bg-brand-5">
                <span className="min-w-0 flex-1">
                  <span className="block font-medium text-brand-70 group-hover:underline">{p.title}</span>
                  <span className="block text-sm text-muted-foreground"><Rich text={p.summary} /></span>
                </span>
                <ArrowRightIcon className="mt-1 size-4 shrink-0 text-brand-60" />
              </Link>
            ))}
          </div>
        ))}
      </section>

      <section className="flex flex-col gap-3">
        <Heading>Find a page by tool</Heading>
        <p>The assistant answers by running tools. Each step you see above a reply is one of them.</p>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr>{["Tool", "What it does", "Explained in"].map((h) => <th key={h} className="border-b py-2 pr-4 font-semibold">{h}</th>)}</tr>
            </thead>
            <tbody>
              {(Object.keys(TOOL_PAGE) as DocTool[]).map((name) => {
                const { title, description } = toolInfo(name);
                const page = docBySlug(TOOL_PAGE[name]);
                return (
                  <tr key={name}>
                    <th scope="row" className="border-b py-2 pr-4 align-top font-normal">
                      <span className="block font-semibold">{title}</span>
                      <code className="font-mono text-xs text-muted-foreground">{name}</code>
                    </th>
                    <td className="border-b py-2 pr-4 align-top">{description.split(". ")[0].replace(/\.$/, "")}.</td>
                    <td className="border-b py-2 align-top">{page && <Link href={`/docs/${page.slug}`} className={docLink}>{page.nav}</Link>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
