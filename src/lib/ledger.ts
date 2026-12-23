import { daysBetween, monthOf } from "./dates";
import { computeTotals, type Dec, formatMoney, type Totals, ZERO } from "./money";
import type { InvoiceDocument } from "./types";

/** Reads the saved documents as a ledger: what was invoiced, what came in, what is still out and what is late. */

export type Standing = "late" | "open" | "waiting" | "draft" | "accepted" | "expired" | "paid" | "cancelled";

export interface Entry {
  doc: InvoiceDocument;
  standing: Standing;
  total: Dec;
  paid: Dec;
  /** Still to come. */
  open: Dec;
  /** Days past the due date, 0 when it is not late. */
  daysLate: number;
  /** Year and month of the document, such as "2026-12". Empty without a date. */
  month: string;
}

// Adding up is the slow part, and a document that did not change has the same totals.
const known = new WeakMap<InvoiceDocument, Totals>();
export function totalsOf(doc: InvoiceDocument): Totals {
  let totals = known.get(doc);
  if (!totals) {
    totals = computeTotals(doc);
    known.set(doc, totals);
  }
  return totals;
}

export function readEntry(doc: InvoiceDocument, today: string): Entry {
  const { total, amountPaid } = totalsOf(doc);
  const settled = doc.status === "paid";
  // More than the total can come in, but an invoice is never more than paid. With a credit note it is the other way round.
  const [least, most] = total.isNegative() ? [total, ZERO] : [ZERO, total];
  const part = amountPaid.lessThan(least) ? least : amountPaid.greaterThan(most) ? most : amountPaid;
  const paid = settled ? total : doc.type === "quote" ? ZERO : part;
  const open = total.minus(paid);
  const over = doc.dueDate ? (daysBetween(doc.dueDate, today) ?? 0) : 0;

  let standing: Standing;
  if (doc.status === "draft" || doc.status === "cancelled") standing = doc.status;
  else if (settled || (doc.type !== "quote" && !total.isZero() && open.isZero())) standing = "paid";
  // Only a client can be late. What a credit note still owes is open.
  else if (doc.type === "invoice") standing = over > 0 && open.greaterThan(0) ? "late" : "open";
  else if (doc.status === "accepted") standing = "accepted";
  else standing = over > 0 ? "expired" : "waiting";

  return { doc, standing, total, paid, open, daysLate: standing === "late" ? over : 0, month: monthOf(doc.issueDate) };
}

/** Only invoices that went out count as money. Quotations, proformas, drafts and cancelled ones do not. */
export const counts = ({ doc, standing }: Entry): boolean => doc.type === "invoice" && standing !== "draft" && standing !== "cancelled";

export interface Figures {
  invoiced: Dec;
  paid: Dec;
  /** Not paid and not due yet. */
  open: Dec;
  late: Dec;
  invoices: number;
}
export interface MonthFigures extends Figures {
  month: string;
}
export interface ClientFigures extends Figures {
  name: string;
}

const none = (): Figures => ({ invoiced: ZERO, paid: ZERO, open: ZERO, late: ZERO, invoices: 0 });
function add<T extends Figures>(to: T, entry: Entry): T {
  const late = entry.standing === "late";
  return {
    ...to,
    invoiced: to.invoiced.plus(entry.total),
    paid: to.paid.plus(entry.paid),
    open: late ? to.open : to.open.plus(entry.open),
    late: late ? to.late.plus(entry.open) : to.late,
    invoices: to.invoices + 1,
  };
}

/** The twelve months that end with the given one, oldest first. */
export function monthsUpTo(month: string, length = 12): string[] {
  const [year, number] = month.split("-").map(Number);
  return Array.from({ length }, (_, i) => {
    const index = year * 12 + number - 1 - (length - 1 - i);
    return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
  });
}

export interface Summary extends Figures {
  months: MonthFigures[];
  /** Largest amount first. */
  clients: ClientFigures[];
}

/** Adds up the entries of one currency over the given months. */
export function summarise(entries: readonly Entry[], currency: string, months: readonly string[]): Summary {
  let all = none();
  const byMonth = new Map<string, MonthFigures>(months.map((month) => [month, { month, ...none() }]));
  const byClient = new Map<string, ClientFigures>();
  for (const entry of entries) {
    if (!counts(entry) || entry.doc.currency.code !== currency) continue;
    const month = byMonth.get(entry.month);
    if (!month) continue;
    all = add(all, entry);
    byMonth.set(entry.month, add(month, entry));
    const name = entry.doc.client.name.trim();
    byClient.set(name, add(byClient.get(name) ?? { name, ...none() }, entry));
  }
  return {
    ...all,
    months: [...byMonth.values()],
    clients: [...byClient.values()].sort((a, b) => b.invoiced.comparedTo(a.invoiced) || a.name.localeCompare(b.name)),
  };
}

/** Currencies in use, the one with the most invoices first. */
export function currenciesOf(entries: readonly Entry[]): string[] {
  const seen = new Map<string, number>();
  for (const entry of entries) seen.set(entry.doc.currency.code, (seen.get(entry.doc.currency.code) ?? 0) + (counts(entry) ? 1 : 0));
  return [...seen].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([code]) => code);
}

/** Calendar years that have documents, newest first. */
export const yearsOf = (entries: readonly Entry[]): string[] => [...new Set(entries.map((entry) => entry.month.slice(0, 4)).filter(Boolean))].sort().reverse();

const ORDER: readonly Standing[] = ["late", "open", "waiting", "draft", "accepted", "expired", "paid", "cancelled"];
export type SortKey = "standing" | "date" | "number" | "client" | "due" | "amount";

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
/** What needs attention comes first: the longest overdue, then what is due next, then the rest by date. */
function byStanding(a: Entry, b: Entry): number {
  const place = ORDER.indexOf(a.standing) - ORDER.indexOf(b.standing);
  if (place) return place;
  if (a.standing === "late" || a.standing === "open" || a.standing === "waiting") return a.doc.dueDate.localeCompare(b.doc.dueDate) || collator.compare(a.doc.number, b.doc.number);
  return b.doc.issueDate.localeCompare(a.doc.issueDate) || collator.compare(b.doc.number, a.doc.number);
}
const COMPARE: Record<SortKey, (a: Entry, b: Entry) => number> = {
  standing: byStanding,
  date: (a, b) => b.doc.issueDate.localeCompare(a.doc.issueDate),
  number: (a, b) => collator.compare(b.doc.number, a.doc.number),
  client: (a, b) => collator.compare(a.doc.client.name, b.doc.client.name),
  due: (a, b) => (a.doc.dueDate || "9999").localeCompare(b.doc.dueDate || "9999"),
  amount: (a, b) => b.total.comparedTo(a.total),
};
export function sortEntries(entries: readonly Entry[], key: SortKey, reversed = false): Entry[] {
  const sorted = [...entries].sort((a, b) => COMPARE[key](a, b) || byStanding(a, b));
  return reversed ? sorted.reverse() : sorted;
}

const plain = (text: string) => text.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
/** Every word of the search has to appear somewhere on the document. */
export function matchesSearch({ doc, total }: Entry, search: string): boolean {
  const words = plain(search).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const text = plain([doc.number, doc.title, doc.subject, doc.reference, doc.client.name, doc.client.contactName, doc.client.email, doc.business.name, total.toFixed(2), formatMoney(total, doc.currency), ...doc.items.map((item) => item.description)].join(" "));
  return words.every((word) => text.includes(word));
}

/** Round numbers for the scale of a chart: 0, 500, 1000, 1500 and not 0, 437, 874. At most four steps. */
export function scaleFor(largest: number): number[] {
  if (!(largest > 0)) return [0, 1];
  const rough = largest / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((n) => n * power).find((n) => largest / n <= 4) ?? 10 * power;
  const top = Math.ceil(largest / step - 1e-9);
  return Array.from({ length: top + 1 }, (_, i) => i * step);
}
