import { LanguageMenu } from "../app/language";
import Link from "next/link";
import { Brand } from "@/components/brand";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";

export function SiteHeader({ variant = "marketing" }: { variant?: "marketing" | "app" }) {
  return (
    <header className="sticky top-0 z-40 border-b bg-background/80 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-4 px-4 sm:px-6">
        <Brand />
        {variant === "marketing" && (
          <nav className="ml-4 hidden items-center gap-5 text-sm text-muted-foreground md:flex" aria-label="Main">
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
        <div className="ml-auto flex items-center gap-1.5">
          <LanguageMenu />

          <ThemeToggle />
          {variant === "marketing" ? (
            <>
              <Button variant="ghost" size="sm" asChild className="hidden sm:inline-flex">
                <Link href="/app">My documents</Link>
              </Button>
              <Button size="sm" asChild>
                <Link href="/editor?new=invoice">Create invoice</Link>
              </Button>
            </>
          ) : (
            <Button variant="ghost" size="sm" asChild>
              <Link href="/">Home</Link>
            </Button>
          )}
        </div>
      </div>
    </header>
  );
}
