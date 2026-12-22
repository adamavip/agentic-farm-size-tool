"use client";

import { Suspense } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

export type MenuGroup = { title: string; items: { href: string; label: string }[] };
type Props = { groups: MenuGroup[]; label: string };

function MenuList({ groups, label, current }: Props & { current?: string }) {
  return (
    <nav
      aria-label={label}
      className="flex flex-col gap-5"
      // On a phone the menu sits in a <details>. Close it once a page is chosen.
      onClick={(e) => {
        if ((e.target as HTMLElement).closest("a")) e.currentTarget.closest("details")?.removeAttribute("open");
      }}
    >
      {groups.map((group) => (
        <div key={group.title}>
          <p className="mb-1 pl-3 text-xs font-semibold tracking-wide text-brand-70 uppercase">{group.title}</p>
          <ul>
            {group.items.map(({ href, label: text }) => {
              const on = href === current;
              return (
                <li key={href}>
                  <Link
                    href={href}
                    aria-current={on ? "page" : undefined}
                    className={`block border-l-2 py-1.5 pr-2 pl-3 text-sm ${on ? "border-brand-60 bg-brand-5 font-semibold text-brand-80" : "border-transparent text-foreground hover:border-border hover:bg-muted"}`}
                  >
                    {text}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function CurrentMenu(props: Props) {
  return <MenuList {...props} current={usePathname()} />;
}

/** The list of docs pages, with the open page marked. The address is read inside Suspense, so the list itself is shared by every page. */
export function DocsMenu(props: Props) {
  return (
    <Suspense fallback={<MenuList {...props} />}>
      <CurrentMenu {...props} />
    </Suspense>
  );
}
