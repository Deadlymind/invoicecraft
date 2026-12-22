import { locale, t } from "@/i18n";
import { localizedDocument } from "./builtins";
import { todayIso } from "./dates";
import { docTypeLabel, normalizeDocument } from "./defaults";
import type { InvoiceDocument } from "./types";

export const EXPORT_FORMAT = "invoicecraft";

export interface ExportFile {
  format: typeof EXPORT_FORMAT;
  version: 1;
  exportedAt: string;
  documents: InvoiceDocument[];
}

export function buildExport(documents: InvoiceDocument[]): ExportFile {
  // Snapshot the wording visible at export time. Imported text belongs to
  // the customer, so reopening a backup cannot silently change the terms.
  const lang = locale();
  return {
    format: EXPORT_FORMAT,
    version: 1,
    exportedAt: new Date().toISOString(),
    documents: documents.map((doc) => localizedDocument(doc, lang)),
  };
}

export function exportFileName(documents: InvoiceDocument[]): string {
  const slug = (s: string) => s.replace(/[^\p{L}\p{M}\p{N}_.-]+/gu, "-");
  if (documents.length === 1) {
    const d = documents[0];
    const label = locale() === "en" ? d.type : t(docTypeLabel(d.type));
    return `${slug(label)}-${slug(d.number || t("document"))}.json`;
  }
  return `invoicecraft-${slug(t("backup"))}-${todayIso()}.json`;
}

/**
 * Accepts an InvoiceCraft export, a bare array of documents, or a single document.
 * Every document is validated and normalised; anything unrecognisable is skipped.
 */
export function parseImport(text: string): { documents: InvoiceDocument[]; skipped: number } {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("This file is not valid JSON.");
  }
  let candidates: unknown[];
  if (Array.isArray(data)) candidates = data;
  else if (data && typeof data === "object" && Array.isArray((data as { documents?: unknown }).documents)) {
    candidates = (data as { documents: unknown[] }).documents;
  } else candidates = [data];

  const documents: InvoiceDocument[] = [];
  let skipped = 0;
  for (const c of candidates) {
    const doc = normalizeDocument(c);
    if (doc) documents.push(doc);
    else skipped++;
  }
  if (documents.length === 0) throw new Error("No InvoiceCraft documents were found in this file.");
  return { documents, skipped };
}

export function downloadJson(data: unknown, fileName: string) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function readFileText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read the file."));
    reader.readAsText(file);
  });
}
