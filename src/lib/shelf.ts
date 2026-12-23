import { markers, restoreMarkers } from "./builtins";
import { normalizeDocument } from "./defaults";
import type { InvoiceDocument } from "./types";

/** The documents and what was known about those of the classic design when this one last looked there. */
export interface Shelf {
  /** Newest first. */
  documents: InvoiceDocument[];
  classic: Taken;
}
export interface Taken {
  /** A mark of everything that was there, to see at a glance that nothing has changed. */
  seen: string;
  /** By the id of a document: a mark for each of its fields. */
  marks: Readonly<Record<string, string>>;
}
export const NOTHING_TAKEN: Taken = { seen: "", marks: {} };

export const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const listOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

/** By the day they were made. Those of the same moment keep their order. */
export const newestFirst = <T extends { createdAt: string }>(documents: readonly T[]): T[] => [...documents].sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0));

/**
 * The way the documents lie in storage. Both designs keep their own list in the same five megabytes, and most
 * invoices carry the same logo, so every logo is stored once.
 */
export function pack({ documents, classic }: Shelf): unknown {
  const places = new Map<string, number>();
  const placeOf = (logo: string): string => {
    if (!logo) return "";
    if (!places.has(logo)) places.set(logo, places.size);
    return `#${places.get(logo)}`;
  };
  const packed = documents.map((doc) => ({ ...doc, business: { ...doc.business, logo: placeOf(doc.business.logo) } }));
  return { documents: packed, logos: [...places.keys()], builtIn: documents.map(markers), classic };
}

export function unpack(stored: unknown): Shelf {
  const { documents, logos, builtIn, classic } = isObject(stored) ? stored : {};
  const pictures = listOf(logos);
  const kept = listOf(documents).map((entry, i) => {
    const business = isObject(entry) && isObject(entry.business) ? entry.business : null;
    const at = /^#(\d+)$/.exec(String(business?.logo))?.[1];
    const doc = normalizeDocument(business && at ? { ...(entry as object), business: { ...business, logo: pictures[Number(at)] } } : entry);
    if (doc) restoreMarkers(doc, listOf(builtIn)[i]);
    return doc;
  });
  return { documents: kept.filter((doc) => doc !== null), classic: takenOf(classic) };
}

export function takenOf(value: unknown): Taken {
  const { seen, marks } = isObject(value) ? value : {};
  return { seen: String(seen ?? ""), marks: isObject(marks) ? (marks as Record<string, string>) : {} };
}
