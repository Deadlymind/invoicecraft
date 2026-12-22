"use client";

import { createElement, type ReactElement } from "react";
import type { Letter } from "./letter";
import type { InvoiceDocument } from "./types";
import { buildDocView } from "./view-model";
import { appWords, type Words } from "./words";

function measureImage(src: string): Promise<{ width: number; height: number } | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/** The PDF library is large, so it comes when somebody asks for a PDF, or a moment before. */
function engine() {
  return Promise.all([import("@react-pdf/renderer"), import("@/paper/pdf"), import("@/paper/pdf-fonts")]);
}
/** Fetches the library ahead of time, for example when the pointer reaches the button. */
export function warmUpPdf(): void {
  engine().catch(() => undefined);
}

async function render(doc: InvoiceDocument, words: Words, draw: (templates: typeof import("@/paper/pdf"), view: ReturnType<typeof buildDocView>, logo: Awaited<ReturnType<typeof measureImage>>) => ReactElement): Promise<Blob> {
  const view = buildDocView(doc, words);
  const [[{ pdf }, templates, fonts], logo] = await Promise.all([
    engine(),
    view.logo ? measureImage(view.logo) : null,
    // Scripts that are drawn as pictures need their font first. A name can be in another script than the document.
    document.fonts.load('16px "Loadout Script"', "عہअক").catch(() => []),
  ]);
  fonts.registerFonts(`${window.location.origin}/fonts`);
  await fonts.measureFonts();
  // pdf() is typed for <Document>. The templates return one.
  return pdf(draw(templates, view, logo) as unknown as Parameters<typeof pdf>[0]).toBlob();
}

/** Builds the PDF of a document entirely in the browser. */
export function documentPdf(doc: InvoiceDocument, words: Words = appWords()): Promise<Blob> {
  return render(doc, words, ({ DocumentPdf }, view, logo) => createElement(DocumentPdf, { view, logo }));
}

export function letterPdf(doc: InvoiceDocument, letter: Letter, date: string, words: Words = appWords()): Promise<Blob> {
  return render(doc, words, ({ LetterPdf }, view, logo) => createElement(LetterPdf, { view, logo, letter, date }));
}
