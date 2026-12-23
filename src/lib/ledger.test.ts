import { describe, expect, test } from "vitest";
import { type Standing, currenciesOf, matchesSearch, monthsUpTo, readEntry, scaleFor, sortEntries, summarise, yearsOf } from "./ledger";
import { ZERO } from "./money";
import { openInvoice, sampleYear } from "./sample";
import type { InvoiceDocument } from "./types";

const today = "2026-12-22";
const invoice = openInvoice("2026-12-01"); // due on 15 December
const read = (part: Partial<InvoiceDocument>) => readEntry({ ...invoice, ...part }, today);

describe("where a document stands", () => {
  test.each<[Standing, Partial<InvoiceDocument>]>([
    ["late", {}],
    ["open", { dueDate: today }],
    ["open", { dueDate: "" }],
    ["paid", { status: "paid" }],
    ["paid", { amountPaid: "539.36" }],
    ["draft", { status: "draft" }],
    ["cancelled", { status: "cancelled" }],
    ["waiting", { type: "quote", dueDate: "2027-01-05" }],
    ["expired", { type: "quote" }],
    ["accepted", { type: "quote", status: "accepted" }],
    ["waiting", { type: "proforma", dueDate: "2027-01-05" }],
  ])("%s", (standing, part) => {
    expect(read(part).standing).toBe(standing);
  });
  test("counts the days since it was due", () => {
    expect(read({}).daysLate).toBe(7);
    expect(read({ status: "paid" }).daysLate).toBe(0);
  });
  test("a part payment leaves the rest open, and nobody pays more than everything", () => {
    const part = read({ amountPaid: "39.36" });
    expect([part.paid.toFixed(2), part.open.toFixed(2)]).toEqual(["39.36", "500.00"]);
    const over = read({ amountPaid: "1000" });
    expect([over.paid.toFixed(2), over.open.toFixed(2)]).toEqual(["539.36", "0.00"]);
  });
  test("a credit note is money that still goes out, and never late", () => {
    const [first] = invoice.items;
    const back = (part: Partial<InvoiceDocument>) => read({ taxes: [], items: [{ ...first, quantity: "1", unitPrice: "-100", taxIds: [] }], ...part });
    const shown = ({ paid, open, standing }: ReturnType<typeof read>) => [paid.toFixed(2), open.toFixed(2), standing];
    expect(shown(back({}))).toEqual(["0.00", "-100.00", "open"]);
    expect(shown(back({ amountPaid: "-40" }))).toEqual(["-40.00", "-60.00", "open"]);
    expect(shown(back({ status: "paid" }))).toEqual(["-100.00", "0.00", "paid"]);
  });
});

describe("the year", () => {
  const entries = sampleYear(today).map((doc) => readEntry(doc, today));
  const months = monthsUpTo("2026-12");
  const euros = summarise(entries, "EUR", months);
  test("ends with the month of today", () => {
    expect(months).toHaveLength(12);
    expect([months[0], months[11]]).toEqual(["2026-01", "2026-12"]);
    expect(monthsUpTo("2026-02")[0]).toBe("2025-03");
  });
  test("paid, open and late are together what was invoiced: in sum, by month and by client", () => {
    for (const figures of [euros, ...euros.months, ...euros.clients]) expect(figures.paid.plus(figures.open).plus(figures.late).equals(figures.invoiced)).toBe(true);
    for (const parts of [euros.months, euros.clients]) {
      expect(parts.reduce((sum, part) => sum.plus(part.invoiced), ZERO).equals(euros.invoiced)).toBe(true);
      expect(parts.reduce((sum, part) => sum + part.invoices, 0)).toBe(euros.invoices);
    }
  });
  test("counts invoices that went out, one currency at a time", () => {
    const counted = entries.filter(({ doc }) => doc.type === "invoice" && doc.status !== "draft");
    expect(euros.invoices + summarise(entries, "GBP", months).invoices).toBe(counted.length);
    expect(summarise(entries, "GBP", months).invoiced.toFixed(2)).toBe("1140.00");
    expect(currenciesOf(entries)).toEqual(["EUR", "GBP"]);
    expect(yearsOf(entries)).toEqual(["2026"]);
  });
  test("has something of everything to look at", () => {
    expect(new Set(entries.map((entry) => entry.standing))).toEqual(new Set(["late", "open", "waiting", "draft", "accepted", "paid"]));
    expect(new Set(entries.map((entry) => entry.doc.number)).size).toBe(entries.length);
  });
  test("starts with what is late longest", () => {
    const sorted = sortEntries(entries, "standing");
    const late = sorted.filter((entry) => entry.standing === "late");
    expect(sorted.slice(0, late.length)).toEqual(late);
    expect(late.map((entry) => entry.daysLate)).toEqual(late.map((entry) => entry.daysLate).toSorted((a, b) => b - a));
    expect(sortEntries(entries, "amount")[0].total.greaterThanOrEqualTo(sortEntries(entries, "amount", true)[0].total)).toBe(true);
  });
});

test("search finds every word, with or without its accents", () => {
  const entry = read({ client: { ...invoice.client, name: "Café Zürich" }, number: "INV-0099" });
  for (const words of ["cafe zurich", "ZÜRICH", "0099 cafe", "cuckoo", "539.36", ""]) expect(matchesSearch(entry, words), words).toBe(true);
  // 1003.68 stands in the list as €1,003.68, or as 1 003,68 €, and is found both ways.
  const large = read({ items: [{ ...invoice.items[0], quantity: "1", unitPrice: "1003.68", taxIds: [] }] });
  for (const words of ["1,003.68", "€1,003.68", "1003.68"]) expect(matchesSearch(large, words), words).toBe(true);
  const french = read({ ...large.doc, currency: { ...invoice.currency, numberFormat: "space-comma", symbolPosition: "after" } });
  for (const words of ["1 003,68", "1003,68 €"]) expect(matchesSearch(french, words), words).toBe(words !== "1003,68 €");
  for (const words of ["cafe berlin", "0100"]) expect(matchesSearch(entry, words), words).toBe(false);
});

test("the scale of the chart has at most four round steps and room for the highest bar", () => {
  expect(scaleFor(1450)).toEqual([0, 500, 1000, 1500]);
  expect(scaleFor(0)).toEqual([0, 1]);
  for (const largest of [0.03, 1, 7, 99, 100, 101, 2400, 987654, 1e15]) {
    const scale = scaleFor(largest);
    expect(scale.length).toBeLessThanOrEqual(5);
    expect(scale.at(-1)).toBeGreaterThanOrEqual(largest);
    // The highest bar fills more than half of the height.
    expect(largest / (scale.at(-1) ?? 1)).toBeGreaterThan(0.5);
  }
});
