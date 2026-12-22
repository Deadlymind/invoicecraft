"use client";

import { useRouter } from "next/navigation";
import { nextDocumentNumber } from "@/lib/defaults";
import { newId } from "@/lib/ids";
import { getDocuments, saveDocument } from "@/lib/store";
import type { InvoiceDocument } from "@/lib/types";
import { sayWhy } from "@/parts/files";

/** Takes a document from the front page along to the editor, where it is the visitor's own. */
export function useTake(): (doc: InvoiceDocument) => void {
  const router = useRouter();
  return (doc) => {
    const mine = getDocuments();
    // Somebody who already has an invoice 42 gets the next number.
    const taken = mine.some((other) => other.type === doc.type && other.number === doc.number);
    const id = newId();
    try {
      saveDocument({ ...doc, id, number: taken ? nextDocumentNumber(doc.type, mine) : doc.number, status: "draft", createdAt: new Date().toISOString() });
    } catch (error) {
      // The document comes along all the same, but only until the page is closed.
      sayWhy(error, "Could not save the document.");
    }
    router.push(`/editor/?id=${encodeURIComponent(id)}`);
  };
}
