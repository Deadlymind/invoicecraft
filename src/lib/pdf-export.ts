"use client";

import { createElement } from "react";
import type { InvoiceDocument } from "./types";
import { buildDocView, pdfFileName } from "./view-model";

function measureImage(src: string): Promise<{ width: number; height: number } | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/** Builds the PDF entirely in the browser. The PDF library is loaded on first use only. */
export async function generatePdfBlob(doc: InvoiceDocument): Promise<Blob> {
  const [{ pdf }, templates] = await Promise.all([
    import("@react-pdf/renderer"),
    import("@/components/document/pdf-templates"),
  ]);
  templates.registerPdfFonts(`${window.location.origin}/fonts`);
  const view = buildDocView(doc);
  const logo = view.logo ? await measureImage(view.logo) : null;
  const element = createElement(templates.DocumentPdf, { view, logo });
  // pdf() is typed for <Document> elements; DocumentPdf renders one.
  return pdf(element as unknown as Parameters<typeof pdf>[0]).toBlob();
}

export function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export async function downloadPdf(doc: InvoiceDocument) {
  const blob = await generatePdfBlob(doc);
  downloadBlob(blob, pdfFileName(doc));
}
