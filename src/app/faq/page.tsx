import type { Metadata } from "next";
import Link from "next/link";
import { FAQ } from "@/lib/faq";
import { Footer } from "@/shell/Footer";
import { Header } from "@/shell/Header";
import "../article.css";

export const metadata: Metadata = {
  title: "FAQ",
  description: "Answers about InvoiceCraft: where your invoices are kept, payment codes, currencies, taxes, long invoices and moving to another computer.",
  alternates: { canonical: "/faq/" },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: FAQ.map(({ q, a }) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
};

export default function FaqPage() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <Header />
      <main id="content" className="wrap article">
        <h1>Questions and answers</h1>
        <dl className="questions">
          {FAQ.map(({ id, q, a }) => (
            <div key={id} id={id}>
              <dt>{q}</dt>
              <dd>
                <p>{a}</p>
              </dd>
            </div>
          ))}
        </dl>
        <div className="article-actions">
          <Link href="/editor/?new=invoice" className="btn btn-main">
            Write an invoice
          </Link>
          <Link href="/privacy/" className="btn">
            What this browser keeps
          </Link>
        </div>
      </main>
      <Footer />
    </>
  );
}
