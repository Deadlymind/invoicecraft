import { pdf } from "@react-pdf/renderer";
import { createElement } from "react";
import type { Letter } from "@/lib/letter";
import type { DocView } from "@/lib/view-model";
import { DocumentPdf, LetterPdf, type LogoSize } from "./pdf";
import { measureFonts, registerFonts } from "./pdf-fonts";

/** What to print. Nothing in it but data, so that it can be sent to a worker. */
export interface PrintJob {
  view: DocView;
  logo: LogoSize | null;
  /** Prints this letter about the document instead of the document. */
  letter?: { letter: Letter; date: string };
  /** Address of the folder with the font files. */
  fonts: string;
}

/** Turns a document into a PDF. This takes a moment, so it usually runs in press.worker.ts. */
export async function print({ view, logo, letter, fonts }: PrintJob): Promise<Blob> {
  registerFonts(fonts);
  await measureFonts();
  const sheets = letter ? createElement(LetterPdf, { view, logo, ...letter }) : createElement(DocumentPdf, { view, logo });
  // pdf() is typed for <Document>. Both return one.
  return pdf(sheets as unknown as Parameters<typeof pdf>[0]).toBlob();
}
