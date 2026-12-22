import { markSample } from "./builtins";
import { currencySettingsFor, currencyStyle } from "./currencies";
import { addDaysIso } from "./dates";
import { PLUM, defaultOptions, docTypePrefix, emptyParty } from "./defaults";
import { withCurrency } from "./documents";
import type { DocumentStatus, DocumentType, InvoiceDocument, LineItem, Party } from "./types";

/**
 * The workshop on the front page and in the empty ledger. Nobody in it exists: the addresses end in
 * ".example", and the account is the published example for Ireland in the IBAN registry, so nobody can be paid by mistake.
 */
export const SAMPLE_BUSINESS = "Odd Hours Clock Repair";
const WORKSHOP: InvoiceDocument["business"] = {
  name: SAMPLE_BUSINESS,
  contactName: "Minnie Hand",
  email: "hello@oddhours.example",
  phone: "",
  address: "3 Pendulum Yard\nBallytock, Ireland",
  taxId: "VAT no. IE0000000T",
  website: "oddhours.example",
  logo: "",
};
const ACCOUNT: InvoiceDocument["payment"] = {
  bankName: "Bank of Ballytock",
  accountHolder: SAMPLE_BUSINESS,
  accountNumber: "IE29 AIBK 9311 5212 3456 78",
  swift: "",
  routing: "",
  paymentLink: "",
  instructions: "Please give the invoice number as the reference.",
};

const client = (name: string, contactName: string, address: string, email: string): Party => ({ ...emptyParty(), name, contactName, address, email });
const HOTEL = client("Hotel Halfpast", "Accounts department", "30 Noon Street\nBallytock, Ireland", "accounts@halfpast.example");
const CLIENTS: readonly Party[] = [
  HOTEL,
  client("The Punctual Bakery", "Doughlas Oates", "5 Early Lane\nBallytock, Ireland", "orders@punctual.example"),
  client("Museum of Lost Hours", "Accounts department", "2 Yesterday Square\nTickford, Ireland", "museum@losthours.example"),
  client("Quarter To Café", "Bea Latte", "15 Quarter Row\nBallytock, Ireland", "hello@quarterto.example"),
  client("Late Again Theatre", "Miss Cue", "8 Curtain Street\nTickford, Ireland", "stage@lateagain.example"),
  client("Second Hand Books", "Paige Endpaper", "60 Minute Lane\nTickford, Ireland", "books@secondhand.example"),
];
const RAILWAY = client("Slowcoach Railway", "Platform 2", "1 Branch Line\nMildly, United Kingdom", "platform2@slowcoach.example");

type Job = Pick<LineItem, "description" | "details" | "unit" | "unitPrice">;
const job = (description: string, details: string, unit: string, unitPrice: string): Job => ({ description, details, unit, unitPrice });
const WINDING = job("Winding the lobby clock", "Every Monday, before breakfast", "visits", "18");
const CUCKOO = job("Teaching the cuckoo to stay quiet after ten", "Two evenings and one relapse", "", "140");
const HAND = job("Brass minute hand", "The old one was a butter knife", "", "64.50");
const JOBS: readonly Job[] = [
  WINDING,
  CUCKOO,
  HAND,
  job("Cleaning a grandfather clock", "Found: two mice, one of them retired", "hours", "52"),
  job("Tuning the station bell", "It now rings before the train, not after", "", "380"),
  job("New spring for a kitchen timer", "Tested with eggs", "", "24"),
  job("Repairing a tower clock", "All four faces now agree", "hours", "68"),
];

const line = (id: string, from: Job, quantity: string, taxed = true): LineItem => ({ id, ...from, quantity, discount: "", taxIds: taxed ? ["vat"] : [] });

const sheet = (part: Partial<InvoiceDocument> & Pick<InvoiceDocument, "id" | "number" | "issueDate" | "dueDate" | "client" | "items">): InvoiceDocument =>
  markSample({
    schemaVersion: 1,
    type: "invoice",
    status: "sent",
    title: "",
    subject: "",
    reference: "",
    paidOn: "",
    reminders: [],
    language: "",
    business: { ...WORKSHOP },
    taxes: [{ id: "vat", name: "VAT", rate: "23" }],
    discount: { type: "percent", value: "" },
    shipping: "",
    amountPaid: "",
    currency: currencyStyle("EUR", "en"),
    payment: { ...ACCOUNT },
    notes: "Thank you for your time.",
    terms: "Payment is due within 14 days of the invoice date.",
    template: "ledger",
    accentColor: PLUM,
    options: defaultOptions(),
    createdAt: `${part.issueDate}T09:00:00.000Z`,
    updatedAt: `${part.issueDate}T09:00:00.000Z`,
    ...part,
  });

/** €1,234.56 for one reader is 1.234,56 € for another. The samples are written the way the reader's language does it. */
const written = (doc: InvoiceDocument, lang: string): InvoiceDocument => (lang === "en" ? doc : withCurrency(doc, currencyStyle(doc.currency.code, lang)));

/** The invoice that lies open on the front page. Its subject line is the headline of the site. */
export function openInvoice(today: string): InvoiceDocument {
  return sheet({
    id: "sample",
    number: "INV-0042",
    subject: "Change a number. The rest adds up.",
    issueDate: today,
    dueDate: addDaysIso(today, 14),
    client: { ...HOTEL },
    items: [line("winding", WINDING, "13"), line("cuckoo", CUCKOO, "1"), line("hand", HAND, "1")],
  });
}

/** The same invoice as Minnie would have written it, with a subject line of its own. */
const hotelInvoice = (today: string): InvoiceDocument => ({ ...openInvoice(today), status: "draft", subject: "Clock care at the hotel" });

/** For somebody who asks the editor for an example. */
export const sampleDocument = (today: string, lang = "en"): InvoiceDocument => written(hotelInvoice(today), lang);

type Row = readonly [daysAgo: number, client: number, job: number, quantity: string, terms: number, paidAfter: number | null, extra?: Partial<InvoiceDocument>];
/** A year in the workshop, oldest first: days ago, client, job, quantity, days to pay, and paid after how many days. */
const YEAR: readonly Row[] = [
  [351, 0, 0, "13", 14, 9],
  [338, 3, 5, "2", 14, 2],
  [322, 2, 6, "9", 30, 28],
  [309, 1, 5, "4", 14, 11],
  [291, 5, 3, "3", 14, 20],
  [276, 4, 1, "1", 30, 30],
  [261, 0, 0, "13", 14, 8],
  [248, 2, 3, "11", 30, 26],
  [230, 3, 2, "2", 14, 12],
  [214, 5, 5, "3", 14, 6],
  [203, 1, 3, "4", 14, 15],
  [187, 2, 6, "14", 30, 29],
  [170, 0, 0, "13", 14, 10],
  [156, 4, 3, "8", 30, null],
  [141, 3, 5, "1", 14, 3],
  [127, 1, 2, "1", 14, 13],
  [112, 2, 6, "18", 30, 31],
  [97, 5, 3, "5", 14, 18],
  [79, 0, 0, "13", 14, 9],
  [64, 4, 2, "3", 14, null],
  [52, 3, 3, "2", 14, 16],
  [41, 1, 1, "2", 14, null, { amountPaid: "200" }],
  [27, 2, 6, "12", 30, null],
  [16, 5, 5, "6", 30, null],
  [6, 1, 5, "8", 14, null],
];

/** A year of invoices up to the given day, newest first, the way the store keeps them. */
export function sampleYear(today: string, lang = "en"): InvoiceDocument[] {
  const documents: InvoiceDocument[] = [];
  type Part = Partial<InvoiceDocument> & Pick<InvoiceDocument, "client" | "items">;
  const add = (type: DocumentType, status: DocumentStatus, daysAgo: number, terms: number, part: Part) => {
    const issueDate = addDaysIso(today, -daysAgo);
    documents.push(sheet({ id: "", number: "", type, status, issueDate, dueDate: addDaysIso(issueDate, terms), ...part }));
  };
  for (const [daysAgo, who, what, quantity, terms, paidAfter, extra] of YEAR) {
    add("invoice", paidAfter === null ? "sent" : "paid", daysAgo, terms, {
      client: { ...CLIENTS[who] },
      items: [line("a", JOBS[what], quantity)],
      paidOn: paidAfter === null ? "" : addDaysIso(today, paidAfter - daysAgo),
      ...extra,
    });
  }
  const bell = (quantity: string) => ({ client: { ...RAILWAY }, currency: currencySettingsFor("GBP"), items: [line("a", JOBS[4], quantity, false)] });
  add("invoice", "paid", 133, 30, { ...bell("2"), paidOn: addDaysIso(today, -101) });
  add("invoice", "sent", 22, 30, bell("1"));
  documents.push(hotelInvoice(today));
  add("quote", "accepted", 45, 30, { client: { ...CLIENTS[2] }, items: [line("a", JOBS[6], "12")] });
  add("quote", "sent", 5, 30, { client: { ...CLIENTS[4] }, items: [line("a", JOBS[3], "6"), line("b", CUCKOO, "1")] });

  // Numbers follow the dates, as they would in a real ledger. The last one is INV-0042, from the front page.
  documents.sort((a, b) => a.issueDate.localeCompare(b.issueDate));
  const next = { invoice: 15, quote: 6, proforma: 1 };
  for (const doc of documents) {
    doc.number = `${docTypePrefix(doc.type)}${String(next[doc.type]++).padStart(4, "0")}`;
    doc.id = `sample-${doc.number}`;
  }
  return documents.reverse().map((doc) => written(doc, lang));
}
