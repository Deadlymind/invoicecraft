import { inheritText, isBuiltIn, markers, restoreMarkers } from "./builtins";
import { currencySettingsFor, currencyStyle } from "./currencies";
import { addDaysIso, addMonthsIso, daysBetween, todayIso } from "./dates";
import { docTypePrefix, nextDocumentNumber, type Numbered, QUOTE_TERMS, statusesFor } from "./defaults";
import { newId } from "./ids";
import { computeTotals, reformatAmount, typedDecimal } from "./money";
import { monthMover } from "./months";
import type { CurrencySettings, DocumentStatus, DocumentType, InvoiceDocument, Profile } from "./types";

/** What happens to a document in its life: it is copied, turned into an invoice, repeated, sent and paid. */

interface CopyOptions {
  number: string;
  today: string;
  /** Turns a quotation or proforma into this type. */
  type?: DocumentType;
  /** Where the terms of a new invoice come from. */
  profile: Profile;
}

/** What came in on a proforma, as it is written on the invoice made from it. */
function advanceOf(source: InvoiceDocument): string {
  return source.status === "paid" ? typedDecimal(computeTotals(source).amountPaid, source.currency.numberFormat) : source.amountPaid;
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
    // The client's order number stays, and the quotation can be found again.
    reference: converted ? [source.reference, source.number].map((text) => text.trim()).filter(Boolean).join(", ") : source.reference,
    issueDate: today,
    dueDate: !converted && !source.dueDate ? "" : addDaysIso(today, span !== null && span >= 0 ? span : type === "quote" ? 30 : 14),
    paidOn: "",
    reminders: [],
    amountPaid: converted && source.type === "proforma" ? advanceOf(source) : "",
    terms: resetTerms ? profile.terms : source.terms,
    createdAt: now,
    updatedAt: now,
  };
  restoreMarkers(copy, markers(source));
  if (resetTerms) Object.assign(copy, inheritText(copy, source, profile));
  copy.items = copy.items.map((item) => ({ ...item, id: newId() }));
  return copy;
}

/** The day of the invoice that is written a month after this one. */
export const monthAfter = ({ issueDate }: Pick<InvoiceDocument, "issueDate">): string => addMonthsIso(issueDate, 1) || todayIso();

/**
 * The same invoice one month on: for rent, retainers and winding the lobby clock. The months in the subject and in the
 * lines move on with it. `moved` says whether there were any.
 */
export function repeatDocument(source: InvoiceDocument, number: string, lang: string): { copy: InvoiceDocument; moved: boolean } {
  const issueDate = monthAfter(source);
  const span = daysBetween(source.issueDate, source.dueDate);
  const now = new Date().toISOString();
  const copy: InvoiceDocument = {
    ...structuredClone(source),
    id: newId(),
    status: "draft",
    number,
    issueDate,
    // The client gets the same number of days to pay, because the terms on the paper name them.
    dueDate: !source.dueDate ? "" : span !== null && span >= 0 ? addDaysIso(issueDate, span) : issueDate,
    paidOn: "",
    reminders: [],
    amountPaid: "",
    createdAt: now,
    updatedAt: now,
  };
  restoreMarkers(copy, markers(source));
  const mover = monthMover(source.issueDate, lang);
  let moved = false;
  const move = (text: string) => {
    const next = mover(text);
    moved ||= next !== text;
    return next;
  };
  copy.subject = move(copy.subject);
  copy.items = copy.items.map((item) => ({ ...item, id: newId(), description: move(item.description), details: move(item.details) }));
  return { copy, moved };
}

const usualSpan = (type: DocumentType) => (type === "quote" ? 30 : 14);

/** Makes a quotation out of an invoice and the other way round, before it goes out. What was still at its default follows. */
export function switchType(doc: InvoiceDocument, type: DocumentType, numbers: readonly (Numbered & { id?: string })[], profile: Profile): InvoiceDocument {
  if (doc.type === type) return doc;
  const others = numbers.filter(({ id }) => id !== doc.id);
  const date = doc.issueDate || todayIso();
  // A number the app has proposed follows the type. One that somebody wrote stays.
  const proposed = doc.number.startsWith(docTypePrefix(doc.type)) || doc.number === nextDocumentNumber(doc.type, others, date);
  const number = proposed ? nextDocumentNumber(type, others, date) : doc.number;
  const dueDate = daysBetween(doc.issueDate, doc.dueDate) === usualSpan(doc.type) ? addDaysIso(doc.issueDate, usualSpan(type)) : doc.dueDate;
  // An invoice cannot be accepted, and nobody pays a quotation.
  const status = statusesFor(type).includes(doc.status) ? doc.status : "draft";
  const next = { ...doc, type, number, dueDate, status, paidOn: status === "paid" ? doc.paidOn : "" };
  if (doc.type === "quote" && doc.terms === QUOTE_TERMS && isBuiltIn(doc, "terms")) return inheritText({ ...next, terms: profile.terms }, doc, profile);
  if (type === "quote" && doc.terms === profile.terms) return inheritText({ ...next, terms: QUOTE_TERMS }, doc);
  return next;
}

/** Another way of writing numbers, or another currency. What was typed is rewritten so that it keeps its value. */
export function withCurrency(doc: InvoiceDocument, currency: CurrencySettings): InvoiceDocument {
  const from = doc.currency.numberFormat;
  const to = currency.numberFormat;
  if (from === to) return { ...doc, currency };
  const move = (text: string) => reformatAmount(text, from, to);
  return {
    ...doc,
    currency,
    items: doc.items.map((item) => ({ ...item, quantity: move(item.quantity), unitPrice: move(item.unitPrice) })),
    discount: doc.discount.type === "fixed" ? { ...doc.discount, value: move(doc.discount.value) } : doc.discount,
    shipping: move(doc.shipping),
    amountPaid: move(doc.amountPaid),
  };
}

/**
 * Another language for the document. It brings its own way of writing amounts, unless somebody has chosen another one
 * by hand. `app` is the language of the app, for a document without one of its own.
 */
export function withLanguage(doc: InvoiceDocument, language: string, app: string): InvoiceDocument {
  const { currency } = doc;
  const usual = [currencySettingsFor(currency.code), currencyStyle(currency.code, doc.language || app)];
  const next = { ...doc, language };
  if (!usual.some((style) => style.symbolPosition === currency.symbolPosition && style.numberFormat === currency.numberFormat)) return next;
  const { symbolPosition, numberFormat } = currencyStyle(currency.code, language || app);
  return withCurrency(next, { ...currency, symbolPosition, numberFormat });
}

/** Sets the status. The day of payment is kept as long as the document counts as paid. */
export function withStatus(doc: InvoiceDocument, status: DocumentStatus, today: string): InvoiceDocument {
  return { ...doc, status, paidOn: status === "paid" ? doc.paidOn || today : "" };
}
