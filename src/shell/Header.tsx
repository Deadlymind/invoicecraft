"use client";

import { Menu } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type MouseEvent, useRef } from "react";
import { LanguageMenu } from "@/app/language";
import { DesignSwitch } from "@/design/DesignSwitch";
import { LoadoutButton } from "@/kit";
import { isInClassic } from "@/lib/store";
import { PAGES } from "./pages";
import { ThemeButton } from "./ThemeButton";

const SHOWN = ["/app/", "/editor/", "/faq/"];

function Links({ pages, onFollow }: { pages: readonly (typeof PAGES)[number][]; onFollow?: () => void }) {
  const here = usePathname();
  return pages.map(({ href, title }) => (
    <Link key={href} href={href} aria-current={here === href ? "page" : undefined} onClick={onFollow}>
      {title}
    </Link>
  ));
}

/**
 * The classic design has the page of a document only for those it knows. In place of all others it would say that the
 * document was not found, or begin a new one. So the button leads to its list from there.
 */
function toItsList(event: MouseEvent) {
  const link = (event.target as Element).closest<HTMLAnchorElement>("a[data-design]");
  if (!link || !location.pathname.startsWith("/editor")) return;
  const id = new URLSearchParams(location.search).get("id");
  if (id && isInClassic(id)) return;
  event.stopPropagation();
  link.href = "/app/?look=classic";
  // Otherwise it opens in a tab of its own, and this one stays.
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  location.replace(link.href);
}

export function Header() {
  const menu = useRef<HTMLElement>(null);
  return (
    <header className="site-head" onClickCapture={toItsList}>
      <a className="skip" href="#content">
        Skip to content
      </a>
      <div className="wrap">
        <Link href="/" className="brand" translate="no">
          {/* eslint-disable-next-line @next/next/no-img-element -- a small drawing that needs no resizing */}
          <img src="/kit/icons/invoicecraft.svg" alt="" width={36} height={36} />
          <span>InvoiceCraft</span>
        </Link>
        <nav className="site-nav" aria-label="Main">
          <Links pages={PAGES.filter(({ href }) => SHOWN.includes(href))} />
        </nav>
        <div className="site-tools">
          <DesignSwitch here="new" />
          <LanguageMenu />
          <ThemeButton />
          <button type="button" className="icon-button menu-button" aria-label="Menu" title="Menu" popoverTarget="page-menu">
            <Menu size={21} strokeWidth={1.9} aria-hidden="true" />
          </button>
          <LoadoutButton />
        </div>
        {/* Next to its button, so that the Tab key leads from one to the other. */}
        <nav ref={menu} id="page-menu" popover="auto" className="menu page-menu" aria-label="Menu">
          <Links pages={PAGES} onFollow={() => menu.current?.hidePopover()} />
          <hr />
          <DesignSwitch here="new" row />
        </nav>
      </div>
    </header>
  );
}
