import Link from "next/link";

/* The official programme logo, unchanged. On dark green it sits in a white frame, as on CGIAR report covers. */
export function SiteHeader({ children }: { children?: React.ReactNode }) {
  return (
    <header className="no-print shrink-0">
      <div className="flex h-16 items-center gap-2 bg-brand-80 px-3 sm:gap-4 sm:px-4 text-white">
        <a href="https://www.cgiar.org/cgiar-research-portfolio-2025-2030/sustainable-farming" className="shrink-0 bg-white p-[3px] sm:p-1">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/cgiar-sustainable-farming.png" alt="CGIAR Sustainable Farming" width={169} height={40} className="h-7 w-auto sm:h-10" />
        </a>
        <span className="hidden h-8 w-px bg-white/30 sm:block" />
        <Link href="/" className="hidden min-w-0 truncate rounded-sm sm:block text-lg font-light text-brand-20">
          Farm Size Assistant
        </Link>
        <nav className="ml-auto flex items-center gap-1 text-sm">{children}</nav>
      </div>
      <div className="programme-pattern h-2" aria-hidden="true" />
    </header>
  );
}
