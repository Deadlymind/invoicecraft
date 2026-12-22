import { parseIsoDate } from "./dates";
import { docTypeLabel } from "./defaults";
import { checkIban, isBic, looksLikeIban } from "./iban";
import { computeTotals, isValidDecimal } from "./money";
import type { InvoiceDocument } from "./types";
import type { Words } from "./words";

/** What a careful colleague would point out before a document goes out. */

/** The parts of the paper that open when they are clicked. */
export type Part = "details" | "business" | "client" | "items" | "totals" | "payment" | "notes";

export interface Finding {
  id: string;
  part: Part;
  /** The number of the line it is about, from 0. */
  line?: number;
  text: string;
}

export function reviewDocument(doc: InvoiceDocument, others: readonly InvoiceDocument[], { t }: Pick<Words, "t">): Finding[] {
  const found: Finding[] = [];
  const say = (id: string, part: Part, text: string, line?: number) => found.push({ id, part, text, line });
  const kind = t(docTypeLabel(doc.type));
  const amounts = doc.currency.numberFormat;

  if (!doc.business.name.trim()) say("business", "business", t("Your name or company is missing."));
  if (!doc.client.name.trim()) say("client", "client", t("The client is missing."));

  const number = doc.number.trim();
  if (!number) say("number", "details", t("The number is missing."));
  else if (others.some((other) => other.id !== doc.id && other.type === doc.type && other.number.trim() === number)) {
    say("number-twice", "details", t("Another document has the number {number} too.", { number }));
  }
  if (!parseIsoDate(doc.issueDate)) say("date", "details", t("The date is missing."));
  else if (parseIsoDate(doc.dueDate) && doc.dueDate < doc.issueDate) {
    say("due", "details", doc.type === "quote" ? t("The quotation ends before its own date.") : t("The due date is before the issue date."));
  }

  const isEmpty = (item: InvoiceDocument["items"][number]) => !item.description.trim() && !item.unitPrice.trim();
  if (doc.items.every(isEmpty)) say("items", "items", t("There is nothing on it yet: add what you did and what it costs."));
  doc.items.forEach((item, index) => {
    const where = { line: index + 1 };
    if (!item.description.trim() && item.unitPrice.trim()) say(`text-${item.id}`, "items", t("Line {line} has a price but no description.", where), index);
    const unreadable = !isValidDecimal(item.quantity, amounts) || !isValidDecimal(item.unitPrice, amounts) || !isValidDecimal(item.discount);
    if (unreadable) say(`number-${item.id}`, "items", t("A number in line {line} cannot be read, so it counts as zero.", where), index);
  });
  if (![doc.shipping, doc.amountPaid].every((value) => isValidDecimal(value, amounts)) || !isValidDecimal(doc.discount.value, doc.discount.type === "fixed" ? amounts : undefined) || !doc.taxes.every((tax) => isValidDecimal(tax.rate))) {
    say("totals", "totals", t("A number in the totals cannot be read, so it counts as zero."));
  }
  const totals = computeTotals(doc);
  if (doc.type !== "quote" && totals.total.greaterThan(0) && totals.balanceDue.isNegative()) say("overpaid", "totals", t("More has been paid than the total."));

  const { accountNumber, swift } = doc.payment;
  if (doc.type !== "quote" && looksLikeIban(accountNumber)) {
    const iban = checkIban(accountNumber);
    if (!iban.ok) say("iban", "payment", ibanMessage(iban, t));
  }
  if (swift.trim() && !isBic(swift)) say("bic", "payment", t("A BIC has 8 or 11 letters and digits. Please compare it with your bank statement."));
  if (doc.status === "paid" && !doc.paidOn) say("paid-on", "details", t("{type} {number} is marked as paid without a day.", { type: kind, number }));
  return found;
}

/** Says what is wrong with an account number and where to look. */
export function ibanMessage(check: Exclude<ReturnType<typeof checkIban>, { ok: true }>, t: Words["t"]): string {
  switch (check.problem) {
    case "country":
      return t("This account number starts with a country that has no IBAN.");
    case "length":
      return t("This IBAN has {found} characters, but in this country it has {expected}.", { found: check.found ?? 0, expected: check.expected ?? 0 });
    case "checksum":
      return t("This IBAN does not add up. One character is wrong or two are swapped.");
    default:
      return t("This does not look like an IBAN.");
  }
}
