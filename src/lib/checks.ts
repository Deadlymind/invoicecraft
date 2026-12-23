import { parseIsoDate } from "./dates";
import { docTypeLabel } from "./defaults";
import { checkIban, isBic, looksLikeIban } from "./iban";
import { computeTotals, formatQuantity, isValidDecimal, parseDecimal } from "./money";
import { reasonOf } from "./tax";
import type { InvoiceDocument, NumberFormat } from "./types";
import { taxScheme } from "./ubl";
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

interface Typed {
  text: string;
  format?: NumberFormat;
}
/** The first number that does not count as it was meant, with what it counts as. Null means that it counts as nothing. */
function misread(numbers: readonly Typed[], shown: NumberFormat): { typed: string; number: string | null } | undefined {
  const wrong = numbers.find(({ text, format }) => !isValidDecimal(text, format));
  const value = wrong && parseDecimal(wrong.text, wrong.format);
  return wrong && { typed: wrong.text.trim(), number: value ? formatQuantity(value, shown) : null };
}

export function reviewDocument(doc: InvoiceDocument, others: readonly InvoiceDocument[], { t }: Pick<Words, "t">): Finding[] {
  const found: Finding[] = [];
  const say = (id: string, part: Part, text: string, line?: number) => found.push({ id, part, text, line });
  const kind = t(docTypeLabel(doc.type));
  const amounts = doc.currency.numberFormat;

  const { business, client } = doc;
  const asksForMoney = doc.type !== "quote";
  const totals = computeTotals(doc);
  if (!business.name.trim()) say("business", "business", t("Your name or company is missing."));
  else if (asksForMoney && !business.address.trim()) say("business-address", "business", t("Your address is missing."));
  if (!client.name.trim()) say("client", "client", t("The client is missing."));
  else if (asksForMoney && !client.address.trim()) say("client-address", "client", t("The address of the client is missing."));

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
    const wrong = misread([{ text: item.quantity, format: amounts }, { text: item.unitPrice, format: amounts }, { text: item.discount }], amounts);
    if (!wrong) return;
    const { typed, number: counts } = wrong;
    say(`number-${item.id}`, "items", counts === null ? t("A number in line {line} cannot be read, so it counts as zero.", where) : t("“{typed}” in line {line} counts as {number}. Is that what you mean?", { ...where, typed, number: counts }), index);
  });
  const wrong = misread([{ text: doc.shipping, format: amounts }, { text: doc.amountPaid, format: amounts }, { text: doc.discount.value, format: doc.discount.type === "fixed" ? amounts : undefined }, ...doc.taxes.map(({ rate }) => ({ text: rate }))], amounts);
  if (wrong) say("totals", "totals", wrong.number === null ? t("A number in the totals cannot be read, so it counts as zero.") : t("“{typed}” in the totals counts as {number}. Is that what you mean?", { typed: wrong.typed, number: wrong.number }));
  if (asksForMoney && totals.total.greaterThan(0) && totals.balanceDue.isNegative()) say("overpaid", "totals", t("More has been paid than the total."));

  if (asksForMoney) {
    const used = totals.taxes.map(({ id, rate }) => ({ tax: doc.taxes.find((tax) => tax.id === id), rate })).flatMap(({ tax, rate }) => (tax ? [{ tax, rate }] : []));
    // Sales tax in America is charged without one.
    if (business.name.trim() && !business.taxId.trim() && used.some(({ tax, rate }) => !rate.isZero() && taxScheme(tax.name) !== "LOC")) {
      say("tax-number", "business", t("You charge tax, but your tax number is missing."));
    }
    const reason = used.map(({ tax, rate }) => reasonOf(tax, rate)).find((found) => found?.value === "reverse" || found?.value === "intra");
    if (reason && client.name.trim() && !client.taxId.trim()) say("client-tax-number", "client", t("Without tax for this reason, the tax number of the client has to be on it: {reason}", { reason: t(reason.label) }));
  }

  const { accountNumber, swift, paymentLink, instructions } = doc.payment;
  if (asksForMoney && doc.status !== "cancelled" && totals.balanceDue.greaterThan(0) && ![accountNumber, paymentLink, instructions].some((text) => text.trim())) {
    say("pay", "payment", t("There are no bank details and no payment link on it."));
  }
  if (asksForMoney && looksLikeIban(accountNumber)) {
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
