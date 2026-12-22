import type { Metadata } from "next";
import { Documents } from "@/ledger/Documents";
import { Footer } from "@/shell/Footer";
import { Header } from "@/shell/Header";

export const metadata: Metadata = {
  title: "My documents",
  description: "Your invoices, quotations and proformas as a ledger: what was invoiced, what came in, what is open and what is late.",
  alternates: { canonical: "/app/" },
};

export default function DocumentsPage() {
  return (
    <>
      <Header />
      <main id="content">
        <Documents />
      </main>
      <Footer />
    </>
  );
}
