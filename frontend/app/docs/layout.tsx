import Link from "next/link";
import { DocsMenu, type MenuGroup } from "@/components/docs/docs-menu";
import { SiteHeader } from "@/components/site-header";
import { DOC_GROUPS, DOC_PAGES } from "@/lib/docs/pages";

const tab = "rounded-sm px-3 py-1.5 outline-none hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-brand-20";

const groups: MenuGroup[] = [
  { title: "Overview", items: [{ href: "/docs", label: "Introduction" }] },
  ...DOC_GROUPS.map((title) => ({
    title,
    items: DOC_PAGES.filter((p) => p.group === title).map((p) => ({ href: `/docs/${p.slug}`, label: p.nav })),
  })),
];

/** The frame of every docs page: the site header, the menu of pages and the page itself. */
export default function DocsLayout({ children }: LayoutProps<"/docs">) {
  return (
    <>
      <SiteHeader>
        <Link href="/" className={tab}>Assistant</Link>
        <Link href="/docs" className={`${tab} bg-brand-30 text-brand-80 hover:bg-brand-20`}>Docs</Link>
        <Link href="/about" className={`${tab} hidden sm:block`}>About</Link>
      </SiteHeader>
      <div className="mx-auto grid w-full max-w-6xl lg:grid-cols-[15rem_minmax(0,1fr)]">
        <aside className="hidden border-r lg:block">
          <div className="sticky top-0 max-h-dvh overflow-y-auto py-8 pr-4 pl-1">
            <DocsMenu groups={groups} label="Docs pages" />
          </div>
        </aside>
        <div className="min-w-0 px-4 py-8 sm:px-8 lg:py-10">
          <details className="mb-8 rounded border lg:hidden">
            <summary className="cursor-pointer px-4 py-3 font-medium">All docs pages</summary>
            <div className="border-t py-4 pr-4 pl-1">
              <DocsMenu groups={groups} label="Docs pages, short menu" />
            </div>
          </details>
          <main className="flex max-w-3xl flex-col gap-10 leading-relaxed">{children}</main>
        </div>
      </div>
    </>
  );
}
