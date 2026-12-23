import type { Metadata, Viewport } from "next";
import { Be_Vietnam_Pro, Besley } from "next/font/google";
import { DesignArrives } from "@/design/arrive";
import { Arrive } from "@/kit/Arrive";
import { SITE } from "@/lib/site";
import { Shell } from "@/shell/Shell";
import { LanguageRuntime } from "./language";
import "./globals.css";

// A Clarendon, as on banknotes and share certificates, for headings and sums.
const besley = Besley({ subsets: ["latin", "latin-ext"], display: "swap", variable: "--font-besley" });
const vietnam = Be_Vietnam_Pro({ subsets: ["latin", "latin-ext", "vietnamese"], weight: ["400", "500", "600"], display: "swap", variable: "--font-vietnam" });

const card = { url: "/social/en.png", width: 1200, height: 630 };

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: { default: SITE.title, template: `%s | ${SITE.name}` },
  description: SITE.description,
  applicationName: SITE.name,
  alternates: { canonical: "/" },
  icons: { icon: [{ url: "/icon.svg", type: "image/svg+xml", sizes: "any" }], apple: "/icons/apple.png" },
  openGraph: { type: "website", siteName: SITE.name, title: SITE.title, description: SITE.description, url: "/", images: [card] },
  twitter: { card: "summary_large_image", title: SITE.title, description: SITE.description, images: [card.url] },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f9dccd" },
    { media: "(prefers-color-scheme: dark)", color: "#24132a" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" suppressHydrationWarning data-scroll-behavior="smooth" className={`${besley.variable} ${vietnam.variable}`}>
      <head>
        <DesignArrives here="new" />
      </head>
      <body>
        <Arrive />
        <Shell>{children}</Shell>
        <LanguageRuntime />
      </body>
    </html>
  );
}
