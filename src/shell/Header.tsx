"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LanguageMenu } from "@/app/language";
import { LoadoutButton } from "@/kit";
import { ThemeButton } from "./ThemeButton";
import { PAGES } from "./pages";

const SHOWN = ["/app/", "/editor/", "/faq/"];

export function Header() {
  const here = usePathname();
  return (
    <header className="site-head">
      <a className="skip" href="#content">
        Skip to content
      </a>
      <div className="wrap">
        <Link href="/" className="brand" translate="no">
          {/* eslint-disable-next-line @next/next/no-img-element -- a small drawing that needs no resizing */}
          <img src="/icon.svg" alt="" width={36} height={36} />
          InvoiceCraft
        </Link>
        <nav className="site-nav" aria-label="Main">
          {PAGES.filter((page) => SHOWN.includes(page.href)).map((page) => (
            <Link key={page.href} href={page.href} aria-current={here === page.href ? "page" : undefined}>
              {page.title}
            </Link>
          ))}
        </nav>
        <div className="site-tools">
          <LanguageMenu />
          <ThemeButton />
          <LoadoutButton />
        </div>
      </div>
    </header>
  );
}
