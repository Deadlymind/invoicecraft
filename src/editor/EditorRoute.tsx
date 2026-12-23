"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo } from "react";
import { todayIso } from "@/lib/dates";
import { nextDocumentNumber } from "@/lib/defaults";
import { newId } from "@/lib/ids";
import { sampleDocument, sampleYear } from "@/lib/sample";
import { getDocument, isStored, lastDocument, newDocument, numbersInUse } from "@/lib/store";
import type { InvoiceDocument } from "@/lib/types";
import { useLocale } from "@/use-locale";
import { Editor, type Extra } from "./Editor";

interface Opened {
  doc: InvoiceDocument;
  stored: boolean;
  example: boolean;
}

/** The example gets an id of its own, and a number that fits the visitor's documents, so that it can become a real one. */
function openExample(lang: string): Opened {
  const doc = sampleDocument(todayIso(), lang);
  const numbers = numbersInUse();
  const now = new Date().toISOString();
  return { doc: { ...doc, id: newId(), status: "draft", number: numbers.length ? nextDocumentNumber(doc.type, numbers, doc.issueDate) : doc.number, createdAt: now, updatedAt: now }, stored: false, example: true };
}

/** What the address asks for. Without a wish it is the document somebody worked on last, or an example. */
function openDocument(id: string | null, kind: string | null, sample: string | null, lang: string): Opened | null {
  if (id) {
    const doc = getDocument(id);
    return doc ? { doc, stored: isStored(doc.id), example: false } : null;
  }
  if (sample) {
    const doc = sampleYear(todayIso(), lang).find((entry) => entry.id === sample);
    return doc ? { doc: { ...doc, id: newId() }, stored: false, example: true } : null;
  }
  if (kind === "invoice" || kind === "quote" || kind === "proforma") return { doc: newDocument(kind), stored: false, example: false };
  const last = kind ? undefined : lastDocument();
  return last ? { doc: last, stored: isStored(last.id), example: false } : openExample(lang);
}

const EXTRAS: readonly Extra[] = ["formats", "reminder", "e-invoice"];

function Chosen() {
  const wishes = useSearchParams();
  const id = wishes.get("id");
  const kind = wishes.get("new");
  const sample = wishes.get("sample");
  const start = EXTRAS.find((extra) => extra === wishes.get("open"));
  // An example is written anew when the language changes. As soon as it is changed, it has an address of its own.
  const spoken = useLocale();
  const lang = id || kind ? "en" : spoken;
  const opened = useMemo(() => openDocument(id, kind, sample, lang), [id, kind, sample, lang]);
  if (!opened) return <Missing />;
  return <Editor key={opened.doc.id} initial={opened.doc} stored={opened.stored} example={opened.example} start={start} />;
}

function Missing() {
  return (
    <div className="wrap article">
      <h1>Document not found</h1>
      <p className="lead">It may have been deleted, or it was created in another browser. Documents are stored only on the device where you made them.</p>
      <div className="article-actions">
        <Link href="/app/" className="btn btn-main">
          Go to my documents
        </Link>
        <Link href="/editor/?new=invoice" className="btn">
          New invoice
        </Link>
      </div>
    </div>
  );
}

/** A blank form, in the page before the program has started. */
function Blank() {
  return (
    <div className="editor" aria-busy="true">
      <div className="editor-bar">
        <div className="wrap">
          <div className="editor-name">
            <h1>Editor</h1>
            <p className="editor-state">Opening your document</p>
          </div>
        </div>
      </div>
      <div className="wrap desk">
        <div className="book">
          <div className="book-paper">
            <div className="blank-form" />
          </div>
          <div className="stub" />
        </div>
      </div>
    </div>
  );
}

/** The kit keeps the whole app on the device once the ledger has been opened. The editor is as good a reason. */
function useWholeAppOffline(): void {
  useEffect(() => {
    const sparing = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    if (!("serviceWorker" in navigator) || sparing) return;
    let active = true;
    navigator.serviceWorker.ready.then(
      (registration) => {
        if (active) registration.active?.postMessage({ loadout: "keep" });
      },
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, []);
}

export function EditorRoute() {
  useWholeAppOffline();
  return (
    <Suspense fallback={<Blank />}>
      <Chosen />
    </Suspense>
  );
}
