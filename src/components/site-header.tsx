import { LanguageMenu } from "../app/language";
import Link from "next/link";
import { Brand } from "@/components/brand";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";

export function SiteHeader({ variant = "marketing" }: { variant?: "marketing" | "app" }) {
  return (
    <header className="sticky top-0 z-40 border-b bg-background/80 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="mx-auto flex min-h-14 max-w-6xl flex-wrap items-center gap-2 px-2 py-2 sm:gap-4 sm:px-6">
        {/* On a narrow phone the name gives way to the buttons: without room for it, it moves into a second line that is not seen. */}
        <Brand className="max-[420px]:h-7! max-[420px]:max-w-max max-[420px]:flex-[1_1_1.75rem] max-[420px]:flex-wrap max-[420px]:overflow-hidden max-[420px]:[&>span]:truncate" />
        {variant === "marketing" && (
          <nav className="ms-4 hidden items-center gap-5 text-sm text-muted-foreground lg:flex lg:max-[1050px]:[&:is(:lang(ru),:lang(uk))]:gap-3" aria-label="Main">
            <Link href="/#features" className="hover:text-foreground">
              Features
            </Link>
            <Link href="/#templates" className="hover:text-foreground">
              Templates
            </Link>
            <Link href="/#privacy" className="hover:text-foreground">
              Privacy
            </Link>
            <Link href="/#faq" className="hover:text-foreground">
              FAQ
            </Link>
          </nav>
        )}
        <div className="ms-auto flex min-w-0 max-w-full items-center gap-1.5 max-[420px]:gap-0">
          <LanguageMenu />

          <ThemeToggle />
          {variant === "marketing" ? (
            <>
              <Button variant="ghost" size="sm" asChild className="hidden sm:inline-flex">
                <Link href="/app">My documents</Link>
              </Button>
              <Button size="sm" asChild className="h-auto min-h-8 min-w-0 shrink whitespace-normal py-1 text-center max-[420px]:px-2">
                <Link href="/editor?new=invoice">Create invoice</Link>
              </Button>
            </>
          ) : (
            <Button variant="ghost" size="sm" asChild className="max-[420px]:px-2">
              <Link href="/">Home</Link>
            </Button>
          )}
        </div>
      </div>
    </header>
  );
}
