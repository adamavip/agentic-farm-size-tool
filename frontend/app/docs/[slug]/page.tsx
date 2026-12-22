import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftIcon, ArrowRightIcon } from "lucide-react";
import { Bullets, docLink, Heading, PromptBox, Rich, Section, ToolList, ToolReference } from "@/components/docs/doc-parts";
import { DOC_PAGES, EXAMPLES_TESTED, docBySlug } from "@/lib/docs/pages";

export function generateStaticParams() {
  return DOC_PAGES.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps<"/docs/[slug]">): Promise<Metadata> {
  const page = docBySlug((await params).slug);
  return page ? { title: `${page.title} (docs)`, description: page.summary.replace(/\{\w+\}/g, "").replace(/\s+/g, " ") } : {};
}

/** Shown for a moment while the page body loads. It takes the place of the title and the lead. */
function Loading() {
  return (
    <div role="status" aria-label="Loading the page" className="flex flex-col gap-4">
      <div className="h-4 w-56 rounded bg-muted" />
      <div className="h-10 w-4/5 rounded bg-muted" />
      <div className="h-16 rounded bg-muted" />
      <div className="h-28 rounded bg-muted" />
    </div>
  );
}

// The address is read inside Suspense, so the frame around the page is shared by every docs page.
export default function DocPage({ params }: PageProps<"/docs/[slug]">) {
  return (
    <Suspense fallback={<Loading />}>
      <DocBody params={params} />
    </Suspense>
  );
}

async function DocBody({ params }: Pick<PageProps<"/docs/[slug]">, "params">) {
  const { slug } = await params;
  const page = docBySlug(slug);
  if (!page) notFound();
  const index = DOC_PAGES.indexOf(page);
  const previous = DOC_PAGES[index - 1];
  const next = DOC_PAGES[index + 1];
  // Pages about a tool lead with the prompts. The others lead with their own sections.
  const promptsFirst = page.group === "Questions and tools" || !page.sections;
  const sections = page.sections?.map((s) => <Section key={s.title} section={s} />);
  const facts: [string, React.ReactNode][] = [["What you get", <Rich key="get" text={page.get} />], ["What you need", <Rich key="need" text={page.need} />]];
  if (page.tools.length) facts.push(["Tools used", <ToolList key="tools" tools={page.tools} />]);

  return (
    <>
      <header className="flex flex-col gap-4">
        <p className="text-sm text-muted-foreground">
          <Link href="/docs" className={docLink}>Docs</Link> / {page.group} / <span className="font-semibold text-foreground">{page.nav}</span>
        </p>
        <h1 className="text-3xl leading-tight font-light text-brand-70 sm:text-4xl">{page.title}</h1>
        <p className="font-serif text-lg"><Rich text={page.summary} /></p>
        <dl className="grid gap-x-6 gap-y-3 rounded border p-4 text-sm sm:grid-cols-[8rem_1fr]">
          {facts.map(([term, detail]) => (
            <div key={term} className="contents">
              <dt className="font-semibold text-brand-70">{term}</dt>
              <dd>{detail}</dd>
            </div>
          ))}
        </dl>
      </header>

      {!promptsFirst && sections}

      {page.uses && (
        <section className="flex flex-col gap-3">
          <Heading>Common uses</Heading>
          <Bullets items={page.uses} />
        </section>
      )}

      {page.ask && (
        <section className="flex flex-col gap-3">
          <Heading>How to ask</Heading>
          <p><Rich text={page.ask.intro} /></p>
          {page.ask.prompts.map((prompt) => <PromptBox key={prompt.text} prompt={prompt} />)}
          {page.ask.prompts.some((p) => p.answer) && (
            <p className="text-sm text-muted-foreground">
              The answers shown are those the assistant gave on {EXAMPLES_TESTED}. The wording changes from one run to the next. The figures come from the tools and stay the same.
            </p>
          )}
        </section>
      )}

      {page.outputs && (
        <section className="flex flex-col gap-3">
          <Heading>What comes back</Heading>
          <Bullets items={page.outputs} />
        </section>
      )}

      {promptsFirst && sections}
      {page.slug === "mcp" && <ToolReference />}

      {page.note && (
        <aside className="rounded bg-brand-5 px-4 py-3">
          <h2 className="font-semibold text-brand-80">{page.note.title}</h2>
          <p className="mt-1 text-sm"><Rich text={page.note.text} /></p>
        </aside>
      )}

      {(page.dos || page.avoids) && (
        <section className="flex flex-col gap-3">
          <Heading>Prompting tips</Heading>
          <div className="grid gap-6 sm:grid-cols-2">
            {([["Do", page.dos], ["Avoid", page.avoids]] as const).map(([title, items]) => items && (
              <div key={title} className="flex flex-col gap-2">
                <h3 className="border-b pb-1 font-semibold">{title}</h3>
                <Bullets items={items} />
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="flex flex-col gap-3">
        <Heading>Related pages</Heading>
        <ul className="ml-5 list-disc space-y-1.5 marker:text-brand-60">
          {page.related.flatMap((r) => docBySlug(r) ?? []).map((r) => (
            <li key={r.slug}><Link href={`/docs/${r.slug}`} className={docLink}>{r.title}</Link></li>
          ))}
        </ul>
      </section>

      <nav aria-label="Previous and next page" className="grid gap-3 border-t pt-6 sm:grid-cols-2">
        {previous ? (
          <Link href={`/docs/${previous.slug}`} className="flex items-center gap-3 rounded border p-3 hover:bg-brand-5">
            <ArrowLeftIcon className="size-4 shrink-0 text-brand-60" />
            <span><span className="block text-xs text-muted-foreground">Previous</span><span className="font-medium text-brand-70">{previous.nav}</span></span>
          </Link>
        ) : (
          <Link href="/docs" className="flex items-center gap-3 rounded border p-3 hover:bg-brand-5">
            <ArrowLeftIcon className="size-4 shrink-0 text-brand-60" />
            <span><span className="block text-xs text-muted-foreground">Previous</span><span className="font-medium text-brand-70">Introduction</span></span>
          </Link>
        )}
        {next && (
          <Link href={`/docs/${next.slug}`} className="flex items-center justify-end gap-3 rounded border p-3 text-right hover:bg-brand-5">
            <span><span className="block text-xs text-muted-foreground">Next</span><span className="font-medium text-brand-70">{next.nav}</span></span>
            <ArrowRightIcon className="size-4 shrink-0 text-brand-60" />
          </Link>
        )}
      </nav>
    </>
  );
}
