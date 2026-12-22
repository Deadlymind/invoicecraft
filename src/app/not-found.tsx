import type { Metadata } from "next";
import Link from "next/link";
import { Footer } from "@/shell/Footer";
import { Header } from "@/shell/Header";
import "./article.css";

export const metadata: Metadata = {
  title: "Page not found",
  robots: { index: false },
};

export default function NotFound() {
  return (
    <>
      <Header />
      <main id="content" className="wrap article">
        <h1>Page not found</h1>
        <p className="lead">Nothing is filed under this address. Your documents are where you left them.</p>
        <div className="article-actions">
          <Link href="/app/" className="btn btn-main">
            My documents
          </Link>
          <Link href="/" className="btn">
            Home
          </Link>
        </div>
      </main>
      <Footer />
    </>
  );
}
