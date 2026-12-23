import { describe, expect, test } from "vitest";
import { isBuiltIn } from "./builtins";
import { currencySettingsFor } from "./currencies";
import { createDocument, defaultProfile, QUOTE_TERMS } from "./defaults";
import { copyDocument, repeatDocument, switchType, withCurrency, withLanguage, withStatus } from "./documents";
import { computeTotals, formatMoney } from "./money";
import { openInvoice, sampleDocument, sampleYear } from "./sample";
import type { InvoiceDocument } from "./types";

const profile = defaultProfile();
const paid: InvoiceDocument = { ...openInvoice("2026-10-05"), status: "paid", paidOn: "2026-10-20", reminders: ["2026-10-30"], amountPaid: "539.36" };

describe("a copy", () => {
  const copy = copyDocument(paid, { number: "INV-0043", today: "2026-12-22", profile });
  test("is a new, unpaid document of today with the same time to pay", () => {
    expect(copy).toMatchObject({ number: "INV-0043", status: "draft", issueDate: "2026-12-22", dueDate: "2027-01-05", paidOn: "", reminders: [], amountPaid: "" });
    expect(copy.id).not.toBe(paid.id);
    expect(copy.items.map((item) => item.id)).not.toEqual(paid.items.map((item) => item.id));
    expect(copy.items.map((item) => item.description)).toEqual(paid.items.map((item) => item.description));
  });
  test("shares nothing with the original", () => {
    copy.client.name = "Somebody else";
    expect(paid.client.name).toBe("Hotel Halfpast");
  });
});

describe("an invoice made from a quotation", () => {
  const quote: InvoiceDocument = { ...createDocument("quote", profile, []), title: "Estimate", number: "QUO-0007", issueDate: "2026-11-01", dueDate: "2026-12-01" };
  test("keeps the order number of the client", () => {
    expect(copyDocument({ ...quote, reference: " PO-4711 " }, { type: "invoice", number: "INV-0001", today: "2026-12-22", profile }).reference).toBe("PO-4711, QUO-0007");
  });
  const invoice = copyDocument(quote, { type: "invoice", number: "INV-0001", today: "2026-12-22", profile });
  test("refers to the quotation and is due in two weeks", () => {
    expect(invoice).toMatchObject({ type: "invoice", title: "", reference: "QUO-0007", issueDate: "2026-12-22", dueDate: "2027-01-05" });
  });
  test("gets the terms of an invoice, but only when nobody wrote others", () => {
    expect(quote.terms).toBe(QUOTE_TERMS);
    expect(invoice.terms).toBe(profile.terms);
    expect(isBuiltIn(invoice, "terms")).toBe(true);
    const own = copyDocument({ ...quote, terms: "Half in advance" }, { type: "invoice", number: "INV-0001", today: "2026-12-22", profile });
    expect(own.terms).toBe("Half in advance");
  });
});

test("what came in on a proforma counts for the invoice made from it, but not for a copy", () => {
  const proforma: InvoiceDocument = { ...paid, type: "proforma", status: "sent", amountPaid: "100" };
  const to = (source: InvoiceDocument, type?: "invoice") => copyDocument(source, { type, number: "INV-0001", today: "2026-12-22", profile }).amountPaid;
  expect(to(proforma, "invoice")).toBe("100");
  expect(to(proforma)).toBe("");
  // Marked as paid without an amount, all of it came in.
  const german = withCurrency({ ...proforma, amountPaid: "" }, { ...proforma.currency, numberFormat: "dot-comma" });
  expect(to({ ...german, status: "paid" }, "invoice")).toBe("539,36");
});

describe("the same again next month", () => {
  test("moves both dates and the month in the texts", () => {
    const rent: InvoiceDocument = { ...paid, issueDate: "2026-12-31", dueDate: "2027-01-14", subject: "Rent for December 2026", items: [{ ...paid.items[0], description: "Rent 12/2026", details: "Dec 2026, December 20266, 112/2026" }] };
    const { copy: next, moved } = repeatDocument(rent, "INV-0043", "en");
    expect(moved).toBe(true);
    expect(next).toMatchObject({ number: "INV-0043", status: "draft", issueDate: "2027-01-31", dueDate: "2027-02-14", subject: "Rent for January 2027", amountPaid: "", reminders: [] });
    expect(next.items[0]).toMatchObject({ description: "Rent 01/2027", details: "Jan 2027, December 20266, 112/2026" });
  });
  test("in the language of the document too", () => {
    expect(repeatDocument({ ...paid, issueDate: "2026-02-28", subject: "Miete Februar 2026" }, "7", "de").copy.subject).toBe("Miete März 2026");
  });
  test("says when nothing in the texts has moved", () => {
    const { copy, moved } = repeatDocument({ ...paid, issueDate: "2026-02-28", subject: "Order of 2025-11-30" }, "7", "en");
    expect([copy.subject, moved]).toEqual(["Order of 2025-11-30", false]);
  });
});

describe("changing the kind before it goes out", () => {
  const invoice = createDocument("invoice", profile, []);
  test("takes the number, the terms and the time to pay along", () => {
    const quote = switchType(invoice, "quote", [invoice], profile);
    expect(quote).toMatchObject({ type: "quote", number: "QUO-0001", terms: QUOTE_TERMS });
    expect(switchType(quote, "invoice", [quote], profile)).toMatchObject({ type: "invoice", number: "INV-0001", terms: profile.terms, dueDate: invoice.dueDate });
  });
  test("counts on in the way the numbers are written, and an invoice is never accepted", () => {
    const quote = { ...createDocument("quote", profile, []), number: "QUO-0001", status: "accepted" as const };
    const own = [{ type: "invoice" as const, number: "2026-014", issueDate: "2026-12-01" }];
    expect(switchType(quote, "invoice", own, profile)).toMatchObject({ number: "2026-015", status: "draft" });
  });
  test("leaves what somebody wrote", () => {
    const own = { ...invoice, number: "2026-15", terms: "Cash only", dueDate: "2027-06-01" };
    expect(switchType(own, "quote", [], profile)).toMatchObject({ number: "2026-15", terms: "Cash only", dueDate: "2027-06-01" });
  });
});

test("another number format keeps every amount", () => {
  const english = { ...currencySettingsFor("EUR"), numberFormat: "comma-dot" as const };
  const doc: InvoiceDocument = { ...paid, currency: english, shipping: "1,250", discount: { type: "fixed", value: "10.125" }, items: [{ ...paid.items[0], quantity: "1.250", unitPrice: "1,200" }] };
  const german = withCurrency(doc, { ...english, numberFormat: "dot-comma" });
  // "1.250" would be one thousand two hundred and fifty now.
  expect(german).toMatchObject({ shipping: "1250", discount: { value: "10,125" }, items: [{ quantity: "1,250", unitPrice: "1200" }] });
  expect(computeTotals(german).balanceDue.toFixed(2)).toBe(computeTotals(doc).balanceDue.toFixed(2));
});

test("another language writes the amounts its own way, unless somebody has chosen one", () => {
  const doc: InvoiceDocument = { ...paid, currency: { ...currencySettingsFor("EUR"), numberFormat: "comma-dot", symbolPosition: "before" } };
  const written = (one: InvoiceDocument) => formatMoney(computeTotals(one).total, one.currency);
  const german = withLanguage(doc, "de", "en");
  expect([written(doc), written(german), german.items[2].unitPrice]).toEqual(["€539.36", "539,36\u00a0€", "64,50"]);
  expect(written(withLanguage(german, "", "en"))).toBe("€539.36");
  const chosen = { ...doc, currency: { ...doc.currency, numberFormat: "apostrophe-dot" as const } };
  expect(withLanguage(chosen, "de", "en")).toMatchObject({ language: "de", currency: { numberFormat: "apostrophe-dot", symbolPosition: "before" } });
});

test("the samples are written the way the reader's language does it, and add up to the same", () => {
  const today = "2026-12-22";
  const total = (doc: InvoiceDocument) => formatMoney(computeTotals(doc).total, doc.currency);
  expect(total(sampleDocument(today))).toBe("€539.36");
  expect(total(sampleDocument(today, "de"))).toBe("539,36\u00a0€");
  expect(sampleDocument(today, "de").items.map((item) => item.unitPrice)).toEqual(["18", "140", "64,50"]);
  const sums = (lang?: string) => sampleYear(today, lang).map((doc) => computeTotals(doc).total.toFixed(2));
  for (const lang of ["de", "fr", "hi", "ar", "ja"]) expect(sums(lang), lang).toEqual(sums());
});

test("the invoice on the front page is the newest one in the ledger of the workshop", () => {
  const today = "2026-12-22";
  const [newest, ...others] = sampleYear(today);
  expect(newest).toMatchObject({ number: openInvoice(today).number, issueDate: today, client: openInvoice(today).client, items: openInvoice(today).items });
  expect(others.filter((doc) => doc.type === "invoice").every((doc) => doc.number < newest.number)).toBe(true);
});

test("the day of payment is noted once and forgotten when it was a mistake", () => {
  const now = withStatus({ ...paid, status: "sent", paidOn: "" }, "paid", "2026-12-22");
  expect(now.paidOn).toBe("2026-12-22");
  expect(withStatus(now, "paid", "2026-12-24").paidOn).toBe("2026-12-22");
  expect(withStatus(now, "sent", "2026-12-24").paidOn).toBe("");
});
