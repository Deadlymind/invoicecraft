"use client";

import { t } from "@/i18n";
import { fileName, save, toast } from "@/kit";
import { localizedDocument } from "@/lib/builtins";
import { calendarFile } from "@/lib/calendar";
import { docTypeLabel } from "@/lib/defaults";
import { backupName, buildExport, exportName, jsonBlob } from "@/lib/json-io";
import { computeTotals, formatMoney } from "@/lib/money";
import type { Letter } from "@/lib/letter";
import { documentPdf, letterPdf } from "@/lib/pdf-export";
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

const making = new Set<string>();

/** Makes a PDF, or says why that did not work. Pressing the button again meanwhile does not start a second one. */
async function make(name: string, work: () => Promise<File>): Promise<File | null> {
  if (making.has(name)) return null;
  making.add(name);
  // Usually the file is there before anybody could read this. The first time on a slow connection it is not.
  const patience = window.setTimeout(() => toast(t("Making the PDF"), { id: "making", duration: Infinity }), 700);
  try {
    return await work();
  } catch (error) {
    console.error(error);
    toast.error(t("The PDF could not be made."), { description: t("Check your connection and try again. The part that draws it has to be loaded once.") });
    return null;
  } finally {
    window.clearTimeout(patience);
    making.delete(name);
    if (!making.size) toast.dismiss("making");
  }
}

export async function downloadPdf(doc: InvoiceDocument): Promise<void> {
  const file = await make(doc.id, () => pdfFile(doc));
  if (file) save(file, file.name);
}

/** The reminder letter as a file. True when it was made. */
export async function downloadLetter(doc: InvoiceDocument, letter: Letter, date: string, words: Words): Promise<boolean> {
  const name = fileName(`${letter.subject} ${doc.client.name}`, "pdf");
  const file = await make(`letter ${doc.id}`, async () => new File([await letterPdf(doc, letter, date, words)], name, { type: "application/pdf" }));
  if (file) save(file, name);
  return file !== null;
}

/** Opens the share sheet of the phone with the PDF. */
export async function sharePdf(doc: InvoiceDocument): Promise<void> {
  const file = await make(doc.id, () => pdfFile(doc));
  if (!file) return;
  const share = () => navigator.share({ files: [file], title: file.name });
  const failed = (error: unknown) => {
    // Closing the share sheet again is no mistake.
    if (error instanceof DOMException && error.name === "AbortError") return;
    console.error(error);
    toast.error(t("The PDF could not be shared."), { action: { label: t("Download PDF"), onClick: () => save(file, file.name) } });
  };
  try {
    await share();
  } catch (error) {
    // Making the file can take longer than the browser remembers the tap. Then a second one is needed.
    if (error instanceof DOMException && error.name === "NotAllowedError") toast(t("The PDF is ready."), { action: { label: t("Share"), onClick: () => void share().catch(failed) } });
    else failed(error);
  }
}

export const canShareFiles = (): boolean => typeof navigator !== "undefined" && Boolean(navigator.canShare?.({ files: [new File([""], "invoice.pdf", { type: "application/pdf" })] }));

export async function downloadJson(doc: InvoiceDocument): Promise<void> {
  save(jsonBlob(await buildExport([doc])), fileName(exportName(doc), "json"));
}

/** Every document and the saved defaults in one file. */
export async function downloadBackup(): Promise<void> {
  save(jsonBlob(await buildExport(getDocuments(), savedProfile())), fileName(backupName(), "json"));
  noteBackup();
}

export async function downloadCalendar(doc: InvoiceDocument): Promise<void> {
  const what = `${t(docTypeLabel(doc.type))} ${doc.number}`.trim();
  const amount = formatMoney(computeTotals(doc).balanceDue, doc.currency);
  const title = doc.type === "quote" ? t("{document} is valid until today", { document: what }) : t("{document} is due: {amount}", { document: what, amount });
  const words = await wordsOf(doc);
  const text = calendarFile(doc, { title, description: [doc.client.name, localizedDocument(doc, words).subject].filter((part) => part.trim()).join("\n") }, new Date());
  if (!text) {
    toast.error(t("Without a due date there is nothing to put in the calendar."));
    return;
  }
  save(new Blob([text], { type: "text/calendar;charset=utf-8" }), fileName(documentFileName(doc, words), "ics"));
}

export async function downloadUbl(doc: InvoiceDocument): Promise<void> {
  const words = await wordsOf(doc);
  // Notes and terms say the same as on the paper, in the same language.
  save(new Blob([ublInvoice(localizedDocument(doc, words), words)], { type: "application/xml" }), fileName(documentFileName(doc, words), "xml"));
}
