import { Footer } from "@/shell/Footer";
import { Header } from "@/shell/Header";
import { Closing } from "@/home/Closing";
import { Home } from "@/home/Home";
import { todayIso } from "@/lib/dates";
import { SITE } from "@/lib/site";

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: SITE.name,
  description: SITE.description,
  url: `${SITE.url}/`,
  applicationCategory: "BusinessApplication",
  operatingSystem: "Any",
  offers: { "@type": "Offer", price: "0", priceCurrency: "EUR" },
};

export default function HomePage() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <Header />
      <main id="content">
        <Home built={todayIso()} />
        <Closing />
      </main>
      <Footer />
    </>
  );
}
