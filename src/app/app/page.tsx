import type { Metadata } from "next";
import { Footer } from "@/shell/Footer";
import { Header } from "@/shell/Header";

export const metadata: Metadata = { title: "My documents", alternates: { canonical: "/app/" } };

export default function DocumentsPage() {
  return (
    <>
      <Header />
      <main id="content" className="wrap">
        <h1>My documents</h1>
      </main>
      <Footer />
    </>
  );
}
