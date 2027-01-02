import type { ReactNode } from "react";

import { Brand } from "./Brand";
import { Menu } from "./Menu";
import { ThemeToggle } from "./ThemeToggle";

/** The coloured band on top of a page. The first card of the page overlaps it. */
export function PageHeader({ title, children }: Readonly<{ title: string; children?: ReactNode }>) {
  return (
    <header className="bg-linear-to-b from-band-from from-80% to-band-to pt-6 pb-24 text-on-band xl:bg-linear-to-r xl:from-0%">
      <div className="page-width">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <Brand />
          <Menu />
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-band-control px-3 py-1 text-sm">Dados fictícios</span>
            <ThemeToggle />
          </div>
        </div>
        <h1 className="mt-6 text-3xl font-light tracking-tight">{title}</h1>
        {children && <div className="mt-5 flex flex-wrap gap-2">{children}</div>}
      </div>
    </header>
  );
}
