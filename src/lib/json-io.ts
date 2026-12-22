import { t } from "@/i18n";
import { localizedDocument } from "./builtins";
import { todayIso } from "./dates";
import { docTypeLabel, normalizeDocument, normalizeProfile } from "./defaults";
import type { InvoiceDocument, Profile } from "./types";
import { appWords } from "./words";

export const EXPORT_FORMAT = "invoicecraft";

export interface ExportFile {
  format: typeof EXPORT_FORMAT;
  version: 1;
  exportedAt: string;
  documents: InvoiceDocument[];
  /** The saved defaults, in a backup of everything. */
  profile?: Profile;
}

export function buildExport(documents: InvoiceDocument[], profile?: Profile | null): ExportFile {
  // Snapshot the wording visible at export time. Imported text belongs to
  // the customer, so reopening a backup cannot silently change the terms.
  const words = appWords();
  return {
    format: EXPORT_FORMAT,
    version: 1,
    exportedAt: new Date().toISOString(),
    documents: documents.map((doc) => localizedDocument(doc, words)),
    ...(profile ? { profile } : {}),
  };
}

/** The name without its ending, for `fileName` of the kit. */
export function exportName(documents: InvoiceDocument[]): string {
  if (documents.length === 1) {
    const [doc] = documents;
    return `${t(docTypeLabel(doc.type)).toLowerCase()}-${doc.number || t("document")}`;
  }
  return `invoicecraft-${t("backup")}-${todayIso()}`;
}

export const jsonBlob = (data: unknown): Blob => new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });

export interface ImportFile {
  documents: InvoiceDocument[];
  profile: Profile | null;
  skipped: number;
}

/**
 * Accepts an InvoiceCraft export, a bare array of documents, or a single document.
 * Every document is validated and normalised; anything unrecognisable is skipped.
 */
export function parseImport(text: string): ImportFile {
  let data: unknown;
  try {
    data = JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch {
    throw new Error("This file is not valid JSON.");
  }
  const wrapped = data && typeof data === "object" && !Array.isArray(data) ? (data as { documents?: unknown; profile?: unknown }) : {};
  const candidates: unknown[] = Array.isArray(data) ? data : Array.isArray(wrapped.documents) ? wrapped.documents : [data];

  const documents: InvoiceDocument[] = [];
  let skipped = 0;
  for (const c of candidates) {
    const doc = normalizeDocument(c);
    if (doc) documents.push(doc);
    else skipped++;
  }
  if (documents.length === 0) throw new Error("No InvoiceCraft documents were found in this file.");
  return { documents, skipped, profile: wrapped.profile && typeof wrapped.profile === "object" ? normalizeProfile(wrapped.profile) : null };
}
