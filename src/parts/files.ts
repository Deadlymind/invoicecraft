"use client";

import { t } from "@/i18n";
import { fileName, save, toast } from "@/kit";
import { calendarFile } from "@/lib/calendar";
import { docTypeLabel } from "@/lib/defaults";
import { backupName, buildExport, exportName, jsonBlob } from "@/lib/json-io";
import { computeTotals, formatMoney } from "@/lib/money";
import { documentPdf } from "@/lib/pdf-export";
import { StorageError, getDocuments, noteBackup, savedProfile } from "@/lib/store";
import type { InvoiceDocument } from "@/lib/types";
import { ublInvoice } from "@/lib/ubl";
import { documentFileName } from "@/lib/view-model";
import { loadWords, type Words } from "@/lib/words";

/** Everything that leaves the app as a file. Each one says what happened, also when it did not work. */

/** Shows why something could not be stored, in the words of the app. */
export function sayWhy(error: unknown, otherwise: string): void {
  const known = error instanceof StorageError;
  // One message at a time, however often it goes wrong.
  toast.error(t(known ? error.message : otherwise), { id: "trouble", description: known && error.advice ? t(error.advice) : undefined });
}

/** The words a document is printed in. Without a connection it may have to be the language of the app. */
async function wordsOf(doc: InvoiceDocument): Promise<Words> {
  return loadWords(doc.language);
}

export async function pdfFile(doc: InvoiceDocument): Promise<File> {
  const words = await wordsOf(doc);
  return new File([await documentPdf(doc, words)], fileName(documentFileName(doc, words), "pdf"), { type: "application/pdf" });
}

export async function downloadPdf(doc: InvoiceDocument): Promise<void> {
  try {
    const file = await pdfFile(doc);
    save(file, file.name);
  } catch (error) {
    console.error(error);
    toast.error(t("The PDF could not be made."), { description: t("Check your connection and try again. The part that draws it has to be loaded once.") });
  }
}

/** Opens the share sheet of the phone with the PDF. */
export async function sharePdf(doc: InvoiceDocument): Promise<void> {
  try {
    const file = await pdfFile(doc);
    const share = () => navigator.share({ files: [file], title: file.name });
    try {
      await share();
    } catch (error) {
      // Making the file can take longer than the browser remembers the tap. Then a second one is needed.
      if (error instanceof DOMException && error.name === "NotAllowedError") toast(t("The PDF is ready."), { action: { label: t("Share"), onClick: () => void share().catch(() => undefined) } });
      else if (!(error instanceof DOMException && error.name === "AbortError")) throw error;
    }
  } catch (error) {
    console.error(error);
    toast.error(t("The PDF could not be made."), { description: t("Check your connection and try again. The part that draws it has to be loaded once.") });
  }
}

export const canShareFiles = (): boolean => typeof navigator !== "undefined" && Boolean(navigator.canShare?.({ files: [new File([""], "invoice.pdf", { type: "application/pdf" })] }));

export function downloadJson(doc: InvoiceDocument): void {
  save(jsonBlob(buildExport([doc])), fileName(exportName(doc), "json"));
}

/** Every document and the saved defaults in one file. */
export function downloadBackup(): void {
  save(jsonBlob(buildExport(getDocuments(), savedProfile())), fileName(backupName(), "json"));
  noteBackup();
}

export async function downloadCalendar(doc: InvoiceDocument): Promise<void> {
  const what = `${t(docTypeLabel(doc.type))} ${doc.number}`.trim();
  const amount = formatMoney(computeTotals(doc).balanceDue, doc.currency);
  const title = doc.type === "quote" ? t("{document} is valid until today", { document: what }) : t("{document} is due: {amount}", { document: what, amount });
  const text = calendarFile(doc, { title, description: [doc.client.name, doc.subject].filter((part) => part.trim()).join("\n") }, new Date());
  if (!text) {
    toast.error(t("Without a due date there is nothing to put in the calendar."));
    return;
  }
  save(new Blob([text], { type: "text/calendar;charset=utf-8" }), fileName(`${documentFileName(doc, await wordsOf(doc))}`, "ics"));
}

export async function downloadUbl(doc: InvoiceDocument): Promise<void> {
  save(new Blob([ublInvoice(doc)], { type: "application/xml" }), fileName(documentFileName(doc, await wordsOf(doc)), "xml"));
}
