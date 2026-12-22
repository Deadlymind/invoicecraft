import {
  ArrowRight,
  Calculator,
  CheckCircle2,
  Coins,
  Copy,
  Download,
  FileJson,
  FileStack,
  Layers,
  LockKeyhole,
  MonitorSmartphone,
  Palette,
  Printer,
  Receipt,
  Sparkles,
  WifiOff,
} from "lucide-react";
import Link from "next/link";
import { Brand } from "@/components/brand";
import { FAQ } from "@/components/landing/faq";
import { HeroPreview, TemplateShowcase } from "@/components/landing/template-showcase";
import { SiteHeader } from "@/components/site-header";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { SITE } from "@/lib/site";

const FEATURES = [
  { icon: FileStack, title: "Invoices, quotes & proformas", text: "One editor for all three. Labels adapt, and quotes convert to invoices in a click." },
  { icon: Calculator, title: "Exact calculations", text: "Decimal maths with clear rounding rules. Line discounts, document discounts and multiple tax rates." },
  { icon: Coins, title: "Any currency", text: "Choose from 28 currencies, including USD, EUR, GBP and TND, or add your own. Set the symbol, format and 0–4 decimal places." },
  { icon: Palette, title: "Three pro templates", text: "Modern, Classic and Minimal, each with your logo and a custom accent colour." },
  { icon: Download, title: "A4 PDF, no watermark", text: "Download a print-ready PDF with automatic page breaks and page numbers." },
  { icon: Printer, title: "Print-ready", text: "Print straight from the browser with a clean, paper-friendly layout." },
  { icon: Copy, title: "Drafts & duplicates", text: "Autosave as you type. Duplicate past invoices to bill recurring clients in seconds." },
  { icon: FileJson, title: "JSON import & export", text: "Back up everything or move documents between devices with a single file." },
  { icon: MonitorSmartphone, title: "Desktop & mobile", text: "Split-screen editor with live preview on desktop; edit/preview switch on phones." },
];

export default function Home() {
  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "SoftwareApplication",
      name: SITE.name,
      applicationCategory: "BusinessApplication",
      operatingSystem: "Any (web browser)",
      description: SITE.description,
      url: SITE.url,
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: FAQ.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
    },
  ];

  return (
    <div className="flex min-h-dvh flex-col">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <SiteHeader />

      <main className="flex-1">
        {/* Hero */}
        <section className="relative overflow-hidden border-b">
          <div className="bg-grid absolute inset-0 [mask-image:radial-gradient(ellipse_at_top,black_30%,transparent_75%)]" aria-hidden="true" />
          <div className="absolute -top-40 left-1/2 h-80 w-[48rem] -translate-x-1/2 rounded-full bg-primary/15 blur-3xl" aria-hidden="true" />
          <div className="relative mx-auto grid max-w-6xl grid-cols-1 items-center gap-12 px-4 py-16 sm:px-6 md:py-24 lg:grid-cols-[1.05fr_1fr]">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border bg-background/70 px-3 py-1 text-xs font-medium text-muted-foreground backdrop-blur">
                <Sparkles className="size-3.5 text-primary" /> Free forever · No sign-up · No watermark
              </div>
              <h1 className="mt-5 text-4xl font-semibold tracking-tight text-balance wrap-anywhere sm:text-5xl lg:text-[3.4rem] lg:leading-[1.05]">
                Professional invoices &amp; quotes, <span className="text-primary">crafted in minutes.</span>
              </h1>
              <p className="mt-5 max-w-xl text-lg text-pretty text-muted-foreground">
                InvoiceCraft is a free invoice and quotation generator for freelancers and small businesses. Fill in the form, watch the
                document update live, and download a polished A4 PDF. Your data never leaves your browser.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Button size="lg" className="h-auto min-h-10 max-w-full py-2 text-center whitespace-normal" asChild>
                  <Link href="/editor?new=invoice">
                    Create an invoice <ArrowRight className="rtl:rotate-180" />
                  </Link>
                </Button>
                <Button size="lg" variant="outline" className="h-auto min-h-10 max-w-full py-2 text-center whitespace-normal" asChild>
                  <Link href="/editor?new=quote">Create a quotation</Link>
                </Button>
              </div>
              <ul className="mt-8 grid gap-2 text-sm text-muted-foreground sm:grid-cols-2">
                {["Multi-currency & multiple tax rates", "Multi-page A4 PDF export", "Three customisable templates", "No account, no uploads"].map((t) => (
                  <li key={t} className="flex items-center gap-2">
                    <CheckCircle2 className="size-4 text-primary" /> {t}
                  </li>
                ))}
              </ul>
            </div>
            <div className="relative mx-auto w-full max-w-[520px]">
              <div className="absolute -inset-6 rounded-[2rem] bg-gradient-to-br from-primary/20 via-transparent to-primary/10 blur-2xl" aria-hidden="true" />
              <div className="relative rotate-[1.5deg] transition-transform duration-500 hover:rotate-0">
                <HeroPreview />
              </div>
              <div className="absolute -bottom-4 -left-4 hidden items-center gap-2 rounded-xl border bg-background px-3 py-2 text-sm shadow-lg sm:flex">
                <Download className="size-4 text-primary" />
                <bdi className="font-medium" dir="ltr">Invoice-INV-0042.pdf</bdi>
              </div>
            </div>
          </div>
        </section>

        {/* Features */}
        <section id="features" className="scroll-mt-16 border-b">
          <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
            <div className="max-w-2xl">
              <p className="text-sm font-semibold text-primary">Everything you need</p>
              <h2 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Built for getting paid, not for paperwork</h2>
              <p className="mt-4 text-muted-foreground">
                All the essentials of a paid invoicing tool — without accounts, subscriptions or servers.
              </p>
            </div>
            <div className="mt-12 grid gap-px overflow-hidden rounded-2xl border bg-border sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map((f) => (
                <div key={f.title} className="bg-background p-6">
                  <div className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <f.icon className="size-5" />
                  </div>
                  <h3 className="mt-4 font-semibold">{f.title}</h3>
                  <p className="mt-1.5 text-sm text-muted-foreground">{f.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Templates */}
        <section id="templates" className="scroll-mt-16 border-b bg-muted/30">
          <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
            <div className="mb-10 max-w-2xl">
              <p className="text-sm font-semibold text-primary">Templates</p>
              <h2 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Three clean, print-ready designs</h2>
              <p className="mt-4 text-muted-foreground">Try them below. What you see is what you get in the PDF.</p>
            </div>
            <TemplateShowcase />
          </div>
        </section>

        {/* How it works */}
        <section className="border-b">
          <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
            <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">From blank page to PDF in three steps</h2>
            <ol className="mt-10 grid gap-6 md:grid-cols-3">
              {[
                { icon: Layers, title: "Add your details", text: "Add your business details, logo and client. Save your business details and logo for future documents." },
                { icon: Receipt, title: "List your work", text: "Add products or services with quantities, prices, discounts and taxes. Totals update instantly." },
                { icon: Download, title: "Download or print", text: "Pick a template and colour, then export a professional A4 PDF or print it directly." },
              ].map((s, i) => (
                <li key={s.title} className="relative rounded-2xl border p-6">
                  <span className="absolute top-6 end-6 text-5xl font-semibold text-muted-foreground/15 tabular-nums">{i + 1}</span>
                  <s.icon className="size-6 text-primary" />
                  <h3 className="mt-4 font-semibold">{s.title}</h3>
                  <p className="mt-1.5 text-sm text-muted-foreground">{s.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Privacy */}
        <section id="privacy" className="scroll-mt-16 border-b bg-muted/30">
          <div className="mx-auto grid max-w-6xl gap-10 px-4 py-20 sm:px-6 md:grid-cols-2 md:items-center">
            <div>
              <p className="text-sm font-semibold text-primary">Private by design</p>
              <h2 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Your clients’ data stays on your device</h2>
              <p className="mt-4 text-muted-foreground">
                There is no backend, no database and no login. Documents are stored in your browser’s local storage and PDFs are generated
                on your own machine. We never see your customers, your prices or your bank details.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {[
                { icon: LockKeyhole, title: "No account", text: "Start immediately — nothing to sign up for." },
                { icon: WifiOff, title: "No uploads", text: "PDFs are built locally in your browser." },
                { icon: FileJson, title: "You own the data", text: "Export everything as JSON whenever you want." },
                { icon: Sparkles, title: "No watermark", text: "Your brand only. Nothing added to your documents." },
              ].map((p) => (
                <div key={p.title} className="rounded-xl border bg-background p-5">
                  <p.icon className="size-5 text-primary" />
                  <div className="mt-3 font-medium">{p.title}</div>
                  <div className="mt-1 text-sm text-muted-foreground">{p.text}</div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="scroll-mt-16 border-b">
          <div className="mx-auto grid max-w-6xl gap-10 px-4 py-20 sm:px-6 lg:grid-cols-[1fr_2fr]">
            <div>
              <p className="text-sm font-semibold text-primary">FAQ</p>
              <h2 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Questions, answered</h2>
              <p className="mt-4 text-muted-foreground">Everything about how InvoiceCraft works, where your data lives and how totals are calculated.</p>
            </div>
            <Accordion type="single" collapsible className="w-full">
              {FAQ.map((f, i) => (
                <AccordionItem key={f.q} value={`faq-${i}`}>
                  <AccordionTrigger className="text-start text-base">{f.q}</AccordionTrigger>
                  <AccordionContent className="text-muted-foreground">{f.a}</AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </div>
        </section>

        {/* CTA */}
        <section>
          <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
            <div className="relative overflow-hidden rounded-3xl bg-primary px-6 py-14 text-center text-primary-foreground sm:px-12">
              <div className="bg-grid absolute inset-0 opacity-20" aria-hidden="true" />
              <h2 className="relative text-3xl font-semibold tracking-tight sm:text-4xl">Get your next invoice ready in five minutes</h2>
              <p className="relative mx-auto mt-3 max-w-xl opacity-85">Free, private and ready when you are. No account required.</p>
              <div className="relative mt-8 flex flex-wrap justify-center gap-3">
                <Button size="lg" variant="secondary" className="h-auto min-h-10 max-w-full py-2 text-center whitespace-normal" asChild>
                  <Link href="/editor?new=invoice">
                    Create an invoice <ArrowRight className="rtl:rotate-180" />
                  </Link>
                </Button>
                <Button size="lg" variant="ghost" asChild className="h-auto min-h-10 max-w-full py-2 text-center whitespace-normal text-primary-foreground hover:bg-white/10 hover:text-primary-foreground">
                  <Link href="/editor?new=sample">Try with sample data</Link>
                </Button>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-10 text-sm text-muted-foreground sm:px-6 md:flex-row md:items-start md:justify-between">
          <div className="max-w-md space-y-2">
            <Brand className="text-foreground" />
            <p>Free invoice, quotation and proforma generator. Runs entirely in your browser.</p>
            <p className="text-xs">
              InvoiceCraft provides document templates only and does not offer tax, legal or accounting advice. It makes no claim of
              compliance with the invoicing rules of any particular country.
            </p>
          </div>
          <nav className="flex flex-wrap gap-x-6 gap-y-2" aria-label="Footer">
            <Link href="/editor?new=invoice" className="hover:text-foreground">
              Invoice
            </Link>
            <Link href="/editor?new=quote" className="hover:text-foreground">
              Quotation
            </Link>
            <Link href="/editor?new=proforma" className="hover:text-foreground">
              Proforma
            </Link>
            <Link href="/app" className="hover:text-foreground">
              My documents
            </Link>
            <a href="https://deadlymind.com/loadout" className="hover:text-foreground">
              More free tools
            </a>
            <a href="https://github.com/Deadlymind/invoicecraft" className="hover:text-foreground">
              Source on GitHub
            </a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
