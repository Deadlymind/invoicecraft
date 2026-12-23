import { checkIban, isBic, looksLikeIban } from "./iban";
import { computeTotals, type Dec } from "./money";
import type { InvoiceDocument } from "./types";

/**
 * The text inside a SEPA payment code (European Payments Council, EPC069-12, version 002).
 * Banking apps in the euro area read it and fill in the transfer.
 */
export interface Transfer {
  name: string;
  iban: string;
  bic: string;
  amount: Dec;
  /** What the payer sees as the reason, usually the invoice number. */
  reason: string;
}

/** Why there is no payment code. The editor turns this into a sentence. */
export type NoCode =
  | "off" | "quote" | "currency" | "no-account" | "not-iban" | "iban-country" | "iban-length" | "iban-checksum" | "outside-sepa" | "needs-bic" | "bic"
  | "no-name" | "cancelled" | "nothing-due" | "too-much";

export type PaymentCode = { ok: true; text: string; transfer: Transfer } | { ok: false; reason: NoCode };

/** Banks accept a small set of characters in the reason for payment. Accents lose their mark, the rest becomes a space. */
export function sepaText(input: string, length: number): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ß/g, "ss")
    .replace(/[^A-Za-z0-9/\-?:().,'+ ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, length)
    .trim();
}

function transferText({ name, iban, bic, amount, reason }: Transfer): string {
  // Line ends are LF. The standard ends the text with the last line that says something.
  return ["BCD", "002", "1", "SCT", bic, name, iban, `EUR${amount.toFixed(2)}`, "", "", reason].join("\n").replace(/\n+$/, "");
}

/** Whether this document can carry a payment code, and what is in it. */
export function paymentCode(doc: InvoiceDocument): PaymentCode {
  const no = (reason: NoCode): PaymentCode => ({ ok: false, reason });
  if (!doc.options.showPaymentCode) return no("off");
  if (doc.type === "quote") return no("quote");
  if (doc.status === "cancelled") return no("cancelled");
  if (doc.currency.code !== "EUR") return no("currency");
  const { accountNumber, accountHolder, swift } = doc.payment;
  if (!accountNumber.trim()) return no("no-account");
  if (!looksLikeIban(accountNumber)) return no("not-iban");
  const account = checkIban(accountNumber);
  if (!account.ok) return no(account.problem === "shape" ? "not-iban" : `iban-${account.problem}`);
  if (!account.sepa) return no("outside-sepa");
  const bic = swift.replace(/\s/g, "").toUpperCase();
  if (bic && !isBic(bic)) return no("bic");
  if (!bic && !account.eea) return no("needs-bic");
  const name = (accountHolder.trim() || doc.business.name.trim()).replace(/\s+/g, " ").slice(0, 70).trim();
  if (!name) return no("no-name");
  const amount = computeTotals(doc).balanceDue.toDecimalPlaces(2);
  if (amount.lessThan("0.01")) return no("nothing-due");
  if (amount.greaterThan("999999999.99")) return no("too-much");
  const transfer: Transfer = { name, iban: account.iban, bic, amount, reason: sepaText(doc.number, 140) };
  return { ok: true, transfer, text: transferText(transfer) };
}
