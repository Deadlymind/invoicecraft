import { markOf } from "@/kit/classic";
import { restoreMarkers, takeFields } from "./builtins";
import { normalizeDocument, normalizeProfile } from "./defaults";
import { withCurrency } from "./documents";
import { valueOf } from "./place";
import { isObject, newestFirst, type Shelf, type Taken } from "./shelf";
import type { InvoiceDocument, Profile } from "./types";

/**
 * This app has two designs at one address, and people go back and forth. The classic design keeps its documents and
 * defaults in the same storage under names of its own. They belong to it: they are read here and never written.
 *
 * What is saved or changed over there comes over field by field. So an invoice that was marked as paid here stays paid
 * when its address is corrected there, and what was changed on both sides is as it was changed last.
 */
export const CLASSIC_DOCUMENTS = "invoicecraft.documents.v1";
export const CLASSIC_PROFILE = "invoicecraft.profile.v1";

const PERSON = ["name", "contactName", "email", "phone", "address", "taxId", "website"];
/** What the classic design knows. The rest, such as the day of payment, belongs to this design alone. */
const PARTS: Readonly<Record<string, readonly string[]>> = {
  business: [...PERSON, "logo"],
  payment: ["bankName", "accountHolder", "accountNumber", "swift", "routing", "paymentLink", "instructions"],
  options: ["dateFormat", "showUnitColumn", "showLogo"],
  client: PERSON,
};
const PROFILE_FIELDS = ["currency", "taxes", "notes", "terms", "template", "accentColor", ...["business", "payment", "options"].flatMap(inside)];
const DOCUMENT_FIELDS = [...PROFILE_FIELDS, ...inside("client"), "type", "status", "title", "number", "reference", "issueDate", "dueDate", "items", "discount", "shipping", "amountPaid"];
function inside(part: string): string[] {
  return PARTS[part].map((key) => `${part}.${key}`);
}

type Fields = Record<string, unknown>;

/** A field the way the classic design writes it, so that the same content always gives the same text. */
function textOf(value: InvoiceDocument | Profile, field: string): string {
  const [part, key] = field.split(".");
  let found = (value as unknown as Fields)[part];
  if (key) found = (found as Fields)[key];
  // It has no ledger design, no lakh, and no reason why a tax is not charged.
  if (field === "template" && found === "ledger") found = "modern";
  if (field === "currency") found = { ...value.currency, numberFormat: value.currency.numberFormat.replace("lakh-dot", "comma-dot") };
  if (field === "taxes") found = value.taxes.map(({ id, name, rate }) => [id, name, rate]);
  return JSON.stringify(found);
}
/** One mark for each field. Those of empty fields are empty. */
const marksOf = (value: InvoiceDocument | Profile, fields: readonly string[]): string =>
  fields
    .map((field) => textOf(value, field))
    .map((text) => (text === '""' || text === "[]" ? "" : markOf(text).slice(-6)))
    .join(" ");

/** The fields that are different now over there, and different from the ones here. */
function newsOf(marks: string, before: string, here: string, fields: readonly string[]): string[] {
  const [now, then, own] = [marks, before, here].map((text) => text.split(" "));
  return fields.filter((_, i) => now[i] !== then[i] && now[i] !== own[i]);
}

/** The same value with the named fields of the other one. */
function withFields<T extends InvoiceDocument | Profile>(mine: T, theirs: T, news: readonly string[]): T {
  const [to, from] = [mine, theirs] as unknown as [Fields, Fields];
  const next: Fields = takeFields(to, from, news.filter((field) => !field.includes(".")));
  for (const part of Object.keys(PARTS)) {
    const keys = PARTS[part].filter((key) => news.includes(`${part}.${key}`));
    if (keys.length) next[part] = takeFields(to[part] as Fields, from[part] as Fields, keys);
  }
  // Why a tax is not charged can only be said here, and stays with that tax.
  if (news.includes("taxes")) {
    next.taxes = theirs.taxes.map((tax) => {
      const reason = mine.taxes.find(({ id }) => id === tax.id)?.reason;
      return reason ? { ...tax, reason } : tax;
    });
  }
  return next as unknown as T;
}

/** One document that is in both designs and has changed over there. */
function merged(mine: InvoiceDocument, theirs: InvoiceDocument, marks: string, before: string | undefined): InvoiceDocument {
  const here = marksOf(mine, DOCUMENT_FIELDS);
  // Without a mark of last time, such as after opening the same backup in both designs, the newer one counts.
  const news = newsOf(marks, before ?? (theirs.updatedAt > mine.updatedAt ? "" : marks), here, DOCUMENT_FIELDS);
  if (!news.length) return mine;
  // "1.250" is not the same in every way of writing numbers. So both speak the same one first.
  const { currency } = news.includes("currency") ? theirs : mine;
  const next = withFields(withCurrency(mine, currency), withCurrency(theirs, currency), news);
  const later = new Date(Math.max(Date.parse(theirs.updatedAt) || 0, (Date.parse(mine.updatedAt) || 0) + 1));
  return { ...next, paidOn: next.status === "paid" ? next.paidOn : "", updatedAt: later.toISOString() };
}

/** The documents of the classic design, from the texts it stores. */
export function classicDocuments(text: string | null, builtIns: string | null = null): InvoiceDocument[] {
  const list = valueOf(text);
  if (!Array.isArray(list)) return [];
  const documents = list.map(normalizeDocument).filter((doc) => doc !== null);
  const saved = valueOf(builtIns);
  if (Array.isArray(saved)) {
    documents.forEach((doc, i) => {
      const entry: unknown = saved[i];
      if (isObject(entry) && entry.id === doc.id && entry.updatedAt === doc.updatedAt) restoreMarkers(doc, entry.fields);
    });
  }
  return documents;
}

/** Adds what is new or changed over there. What was deleted here does not come back, unless somebody goes on with it there. */
export function takeDocuments(shelf: Shelf, text: string, builtIns: string | null): Shelf {
  const seen = markOf(text);
  if (seen === shelf.classic.seen) return shelf;
  const theirs = classicDocuments(text, builtIns);
  const at = new Map(shelf.documents.map((doc, i) => [doc.id, i]));
  const documents = [...shelf.documents];
  const marks: Record<string, string> = {};
  let added = false;
  for (const doc of theirs) {
    const now = marksOf(doc, DOCUMENT_FIELDS);
    const before = Object.hasOwn(shelf.classic.marks, doc.id) ? shelf.classic.marks[doc.id] : undefined;
    const place = at.get(doc.id);
    marks[doc.id] = now;
    if (before === now) continue;
    if (place !== undefined) documents[place] = merged(documents[place], doc, now, before);
    else {
      at.set(doc.id, documents.push(doc) - 1);
      added = true;
    }
  }
  return { documents: added ? newestFirst(documents) : documents, classic: { seen, marks } };
}

/** The saved defaults for new documents. */
export interface Defaults {
  /** Null as long as nobody has saved any. */
  profile: Profile | null;
  classic: Pick<Taken, "seen"> & { marks: string };
}
export const NO_DEFAULTS: Defaults = { profile: null, classic: { seen: "", marks: "" } };

export function takeDefaults(defaults: Defaults, text: string, builtIns: string | null): Defaults {
  const seen = markOf(text);
  const stored = valueOf(text);
  if (seen === defaults.classic.seen || !stored) return defaults;
  const theirs = normalizeProfile(stored);
  restoreMarkers(theirs, valueOf(builtIns));
  const marks = marksOf(theirs, PROFILE_FIELDS);
  const { profile: mine, classic } = defaults;
  if (marks === classic.marks) return { profile: mine, classic: { seen, marks } };
  const news = mine ? newsOf(marks, classic.marks, marksOf(mine, PROFILE_FIELDS), PROFILE_FIELDS) : [];
  return { profile: mine ? withFields(mine, theirs, news) : theirs, classic: { seen, marks } };
}
