import type { Metadata } from "next";
import { Footer } from "@/shell/Footer";
import { Header } from "@/shell/Header";

export const metadata: Metadata = { title: "Editor", alternates: { canonical: "/editor/" } };

export default function EditorPage() {
  return (
    <>
      <Header />
      <main id="content" className="wrap">
        <h1>Editor</h1>
      </main>
      <Footer />
    </>
  );
}
