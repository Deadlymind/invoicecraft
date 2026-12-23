import { addDaysIso, daysBetween, formatDate } from "./dates";
import { checkIban, spacedIban } from "./iban";
import { computeTotals, formatMoney } from "./money";
import type { InvoiceDocument } from "./types";
import type { Words } from "./words";

/** Writes the letter for an invoice nobody has paid yet, in the language of the invoice. */

export type Tone = "friendly" | "firm" | "final";
export const TONES: { value: Tone; label: string }[] = [
  { value: "friendly", label: "Friendly" },
  { value: "firm", label: "Firm" },
  { value: "final", label: "Final" },
];

export interface Letter {
  subject: string;
  greeting: string;
  paragraphs: string[];
  closing: string;
  sender: string;
}

export interface LetterOptions {
  tone: Tone;
  /** The day the letter is written. */
  today: string;
  /** The new date to pay by. */
  payBy: string;
  words: Words;
}

/** A week from today for the first letter, and always a day that is still to come. */
export const suggestedPayBy = (today: string, tone: Tone): string => addDaysIso(today, tone === "friendly" ? 10 : 7);

/** The first letter is friendly, the next one firm, and then comes the last. */
export const suggestedTone = (lettersSent: number): Tone => (lettersSent > 1 ? "final" : lettersSent ? "firm" : "friendly");

export function reminderLetter(doc: InvoiceDocument, { tone, today, payBy, words }: LetterOptions): Letter {
  const { t, plural, lang } = words;
  const date = (iso: string) => formatDate(iso, doc.options.dateFormat, lang);
  const amount = formatMoney(computeTotals(doc).balanceDue, doc.currency);
  const late = Math.max(0, daysBetween(doc.dueDate, today) ?? 0);
  // Without a day it was due on, no letter may speak of one.
  const wasDue = late > 0;
  const values = { number: doc.number, date: date(doc.issueDate), due: date(doc.dueDate), amount, payBy: date(payBy) };

  const written: Record<Tone, { subject: string; paragraphs: string[] }> = {
    friendly: {
      subject: t("A reminder about invoice {number}", values),
      paragraphs: [
        wasDue
          ? t("Invoice {number} of {date} was due on {due}, and we have not seen the payment of {amount} yet. It may simply have slipped through.", values)
          : t("We have not seen the payment of {amount} for invoice {number} of {date} yet. It may simply have slipped through.", values),
        t("If the money is already on its way, thank you, and please ignore this letter. If not, we would be glad to receive it by {payBy}.", values),
      ],
    },
    firm: {
      subject: t("Second reminder: invoice {number}", values),
      paragraphs: [
        wasDue
          ? plural(
              late,
              "Invoice {number} of {date} for {amount} was due on {due}. It is now {count} day late, and we have not heard from you.",
              "Invoice {number} of {date} for {amount} was due on {due}. It is now {count} days late, and we have not heard from you.",
              values,
            )
          : t("Invoice {number} of {date} for {amount} is still open, and we have not heard from you.", values),
        t("Please pay by {payBy}. If something on the invoice is not right, tell us and we will put it in order.", values),
      ],
    },
    final: {
      subject: t("Final reminder: invoice {number}", values),
      paragraphs: [
        wasDue ? t("Invoice {number} of {date} was due on {due}. The amount of {amount} is still open.", values) : t("The amount of {amount} for invoice {number} of {date} is still open.", values),
        t("This is our last reminder. Please pay the full amount by {payBy}. After that day we will have to take further steps to collect it.", values),
      ],
    },
  };

  const { subject, paragraphs } = written[tone];
  const account = doc.payment.accountNumber.trim();
  if (account) {
    const iban = checkIban(account).ok ? spacedIban(account) : account;
    const holder = doc.payment.accountHolder.trim() || doc.business.name.trim();
    paragraphs.push(
      holder
        ? t("Please pay to {holder}, account {account}, and give {number} as the reference.", { holder, account: iban, number: doc.number })
        : t("Please pay to account {account} and give {number} as the reference.", { account: iban, number: doc.number }),
    );
  }
  const contact = doc.client.contactName.trim();
  return {
    subject,
    greeting: contact ? t("Dear {name},", { name: contact }) : t("Hello,"),
    paragraphs,
    closing: t("Kind regards"),
    sender: [doc.business.contactName.trim(), doc.business.name.trim()].filter(Boolean).join("\n"),
  };
}

/** Opens the letter in the mail program. Several addresses may be separated by commas or semicolons. */
export function mailAddress(to: string, letter: Letter): string {
  const people = to.split(/[,;]/).map((one) => encodeURIComponent(one.trim()).replace(/%40/g, "@"));
  return `mailto:${people.filter(Boolean).join(",")}?subject=${encodeURIComponent(letter.subject)}&body=${encodeURIComponent(letterText(letter))}`;
}

/** The letter as plain text, for an e-mail. */
export const letterText = (letter: Letter): string => [letter.greeting, ...letter.paragraphs, [letter.closing, letter.sender].filter(Boolean).join("\n")].join("\n\n");
