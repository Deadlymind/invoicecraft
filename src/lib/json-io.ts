import { t } from "@/i18n";
import { localizedDocument, localizedProfile } from "./builtins";
import { todayIso } from "./dates";
import { docTypeLabel, normalizeDocument, normalizeProfile } from "./defaults";
import { isObject } from "./shelf";
import type { InvoiceDocument, Profile } from "./types";
import { appWords, loadWords } from "./words";

const EXPORT_FORMAT = "invoicecraft";

export interface ExportFile {
  format: typeof EXPORT_FORMAT;
  version: 1;
  exportedAt: string;
  documents: InvoiceDocument[];
  /** The saved defaults, in a backup of everything. */
  profile?: Profile;
}

/**
 * Every document says in the file what it says on paper, in its own language: imported text belongs to the customer,
 * so opening a backup never changes the terms. Without a connection it may have to be the language of the app.
 */
export async function buildExport(documents: readonly InvoiceDocument[], profile?: Profile | null): Promise<ExportFile> {
  const written = documents.map(async (doc) => localizedDocument(doc, await loadWords(doc.language).catch(() => appWords())));
  return {
    format: EXPORT_FORMAT,
    version: 1,
    exportedAt: new Date().toISOString(),
    documents: await Promise.all(written),
    ...(profile ? { profile: localizedProfile(profile, appWords()) } : {}),
  };
}

/** The names without their ending, for `fileName` of the kit. */
export const exportName = (doc: InvoiceDocument): string => `${t(docTypeLabel(doc.type)).toLowerCase()}-${doc.number || t("document")}`;
export const backupName = (): string => `invoicecraft-${t("backup")}-${todayIso()}`;

export const jsonBlob = (data: unknown): Blob => new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });

export interface ImportFile {
  documents: InvoiceDocument[];
  profile: Profile | null;
  skipped: number;
}

/** Every version of InvoiceCraft wrote these parts. A price list with an "items" of its own is something else. */
const isOurs = (value: unknown): boolean => isObject(value) && Array.isArray(value.items) && isObject(value.business);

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
    const doc = isOurs(c) ? normalizeDocument(c) : null;
    if (doc) documents.push(doc);
    else skipped++;
  }
  if (documents.length === 0) throw new Error("No InvoiceCraft documents were found in this file.");
  return { documents, skipped, profile: wrapped.profile && typeof wrapped.profile === "object" ? normalizeProfile(wrapped.profile) : null };
}
