import { inheritText, isBuiltIn, markers, restoreMarkers } from "./builtins";
import { addDaysIso, addMonthsIso, daysBetween, parseIsoDate } from "./dates";
import { QUOTE_TERMS } from "./defaults";
import { newId } from "./ids";
import type { DocumentStatus, DocumentType, InvoiceDocument, Profile } from "./types";

/** What happens to a document in its life: it is copied, turned into an invoice, repeated, sent and paid. */

interface CopyOptions {
  number: string;
  today: string;
  /** Turns a quotation or proforma into this type. */
  type?: DocumentType;
  /** Where the terms of a new invoice come from. */
  profile: Profile;
}

/** A copy is a new, unpaid document dated today. The due date keeps its distance from the issue date. */
export function copyDocument(source: InvoiceDocument, { number, today, type = source.type, profile }: CopyOptions): InvoiceDocument {
  const converted = type !== source.type;
  const resetTerms = converted && source.type === "quote" && source.terms === QUOTE_TERMS && isBuiltIn(source, "terms");
  const span = converted ? null : daysBetween(source.issueDate, source.dueDate);
  const now = new Date().toISOString();
  const copy: InvoiceDocument = {
    ...structuredClone(source),
    id: newId(),
    type,
    status: "draft",
    // "Estimate" is a fine heading for a quotation and a wrong one for the invoice made from it.
    title: converted ? "" : source.title,
    number,
    reference: converted ? source.number : source.reference,
    issueDate: today,
    dueDate: !converted && !source.dueDate ? "" : addDaysIso(today, span !== null && span >= 0 ? span : type === "quote" ? 30 : 14),
    paidOn: "",
    reminders: [],
    amountPaid: "",
    terms: resetTerms ? profile.terms : source.terms,
    createdAt: now,
    updatedAt: now,
  };
  restoreMarkers(copy, markers(source));
  if (resetTerms) Object.assign(copy, inheritText(copy, source, profile));
  copy.items = copy.items.map((item) => ({ ...item, id: newId() }));
  return copy;
}

/** "December 2026" becomes "January 2027" in the texts of a repeated invoice, in the language of the document. */
function moveMonth(text: string, from: string, to: string, lang: string): string {
  const a = parseIsoDate(from);
  const b = parseIsoDate(to);
  if (!text || !a || !b) return text;
  const pairs: [string, string][] = [];
  const at = (date: typeof a) => Date.UTC(date.y, date.m - 1, 1);
  for (const language of new Set([lang || "en", "en"])) {
    for (const month of ["long", "short"] as const) {
      const format = new Intl.DateTimeFormat(language, { month, year: "numeric", timeZone: "UTC", calendar: "gregory", numberingSystem: "latn" });
      pairs.push([format.format(at(a)), format.format(at(b))]);
    }
  }
  const two = (value: number) => String(value).padStart(2, "0");
  pairs.push([`${two(a.m)}/${a.y}`, `${two(b.m)}/${b.y}`], [`${two(a.m)}.${a.y}`, `${two(b.m)}.${b.y}`]);
  return pairs.reduce(
    (moved, [old, next]) => moved.replace(new RegExp(`(?<![\\p{L}\\p{N}./-])${old.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`, "giu"), () => next),
    text,
  );
}

/** The same invoice one month on: for rent, retainers and winding the lobby clock. */
export function repeatDocument(source: InvoiceDocument, number: string, lang: string): InvoiceDocument {
  const from = source.issueDate;
  const issueDate = addMonthsIso(from, 1);
  const span = daysBetween(from, source.dueDate);
  const now = new Date().toISOString();
  const copy: InvoiceDocument = {
    ...structuredClone(source),
    id: newId(),
    status: "draft",
    number,
    issueDate,
    // Due on the 15th stays due on the 15th when both dates move by a month; otherwise the distance counts.
    dueDate: !source.dueDate ? "" : span !== null && span >= 0 ? addDaysIso(issueDate, span) : issueDate,
    paidOn: "",
    reminders: [],
    amountPaid: "",
    createdAt: now,
    updatedAt: now,
  };
  restoreMarkers(copy, markers(source));
  const move = (text: string) => moveMonth(text, from, issueDate, lang);
  copy.subject = move(copy.subject);
  copy.items = copy.items.map((item) => ({ ...item, id: newId(), description: move(item.description), details: move(item.details) }));
  return copy;
}

/** Sets the status. The day of payment is kept as long as the document counts as paid. */
export function withStatus(doc: InvoiceDocument, status: DocumentStatus, today: string): InvoiceDocument {
  return { ...doc, status, paidOn: status === "paid" ? doc.paidOn || today : "" };
}
