import type { Metadata } from "next";
import { DesignNote } from "@/design/DesignSwitch";
import { SITE } from "@/lib/site";
import { Footer } from "@/shell/Footer";
import { Header } from "@/shell/Header";
import { ClearWork } from "./ClearWork";
import "../article.css";

export const metadata: Metadata = {
  title: "Privacy",
  description: "InvoiceCraft has no server that receives your invoices. What this browser keeps, what is loaded, and how to delete everything.",
  alternates: { canonical: "/privacy/" },
};

export default function PrivacyPage() {
  return (
    <>
      <Header />
      <main id="content" className="wrap article">
        <h1>Your clients and prices stay with you</h1>
        <p className="lead">InvoiceCraft runs in this browser. There is no account, no server that receives your invoices, and no tracking.</p>
        <dl className="questions">
          <div>
            <dt>What this browser keeps</dt>
            <dd>
              <p>Your documents with clients, prices, bank details and logo, the defaults you saved for new documents, the date of your last backup, the language and the light or dark colours.</p>
              <p>The classic design of InvoiceCraft keeps its own documents in the same place. This design copies what is new there and leaves the originals as they are.</p>
              <p>They are in the storage of this browser on this device. Anyone who uses the same browser profile can open them, so do not leave them on a computer you share.</p>
            </dd>
          </div>
          <div>
            <dt>What is loaded</dt>
            <dd>
              <p>The pages, the fonts and the translations come from the address you see in the address bar. After the first visit the app also opens without a connection.</p>
              <p>The provider that hosts these files sees which address asks for them, as with every website. It never sees what you write, because that is not sent.</p>
              <DesignNote />
            </dd>
          </div>
          <div>
            <dt>What leaves the app</dt>
            <dd>
              <p>Only what you send yourself: a PDF you download, a file you hand to another app, or a reminder you open in your mail program.</p>
            </dd>
          </div>
          <div id="clear">
            <dt>Delete everything</dt>
            <dd>
              <ClearWork />
            </dd>
          </div>
          <div>
            <dt>See for yourself</dt>
            <dd>
              <p>The source code is public.</p>
              <p>
                <a href={SITE.source}>Source on GitHub</a>
              </p>
            </dd>
          </div>
        </dl>
      </main>
      <Footer />
    </>
  );
}
