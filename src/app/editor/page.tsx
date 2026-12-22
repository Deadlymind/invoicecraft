import type { Metadata } from "next";
import { EditorRoute } from "@/editor/EditorRoute";
import { Footer } from "@/shell/Footer";
import { Header } from "@/shell/Header";
import "../article.css";
import "@/editor/editor.css";

export const metadata: Metadata = {
  title: "Editor",
  description: "Write an invoice, quotation or proforma on the paper itself. Totals, taxes and the payment code follow while you type.",
  alternates: { canonical: "/editor/" },
};

export default function EditorPage() {
  return (
    <>
      <Header />
      <main id="content">
        <EditorRoute />
      </main>
      <Footer />
    </>
  );
}
