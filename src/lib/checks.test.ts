import { expect, test } from "vitest";
import { reviewDocument } from "./checks";
import { createDocument, defaultProfile } from "./defaults";
import { openInvoice } from "./sample";
import type { InvoiceDocument } from "./types";
import { english } from "./words";

const sample = openInvoice("2026-12-22");
const ids = (part: Partial<InvoiceDocument>, others: InvoiceDocument[] = []) => reviewDocument({ ...sample, ...part }, others, english).map(({ id }) => id);

test("a finished invoice has nothing to point out", () => {
  expect(ids({})).toEqual([]);
});
test("an empty one says what is missing, and where to write it", () => {
  const found = reviewDocument(createDocument("invoice", defaultProfile(), []), [], english);
  expect(found.map(({ id, part }) => [id, part])).toEqual([["business", "business"], ["client", "client"], ["items", "items"]]);
});
test("small mistakes are noticed before the client does", () => {
  expect(ids({}, [{ ...sample, id: "other" }])).toEqual(["number-twice"]);
  expect(ids({}, [{ ...sample, id: "other", type: "quote" }])).toEqual([]);
  expect(ids({ number: "" })).toEqual(["number"]);
  expect(ids({ issueDate: "" })).toEqual(["date"]);
  expect(ids({ dueDate: "2026-12-01" })).toEqual(["due"]);
  expect(ids({ amountPaid: "1000" })).toEqual(["overpaid"]);
  expect(ids({ shipping: "a little" })).toEqual(["totals"]);
  expect(ids({ payment: { ...sample.payment, accountNumber: "IE29 AIBK 9311 5212 3456 79" } })).toEqual(["iban"]);
  expect(ids({ payment: { ...sample.payment, swift: "AIBK" } })).toEqual(["bic"]);
  expect(ids({ business: { ...sample.business, address: " " } })).toEqual(["business-address"]);
  expect(ids({ client: { ...sample.client, address: "" } })).toEqual(["client-address"]);
});
test("an invoice says who charges the tax, and who does not have to", () => {
  const business = { ...sample.business, taxId: "" };
  expect(ids({ business })).toEqual(["tax-number"]);
  // Nobody needs a number for a rate of zero, for a quotation, or for sales tax in America.
  expect(ids({ business, taxes: [] })).toEqual([]);
  expect(ids({ business, type: "quote" })).toEqual([]);
  expect(ids({ business, taxes: [{ id: "vat", name: "Sales tax", rate: "8.25" }] })).toEqual([]);
  const taxes = [{ id: "vat", name: "VAT", rate: "0", reason: "reverse" as const }];
  expect(ids({ taxes })).toEqual(["client-tax-number"]);
  expect(ids({ taxes, client: { ...sample.client, taxId: "FR 00 123456789" } })).toEqual([]);
});
test("an invoice that is still to be paid says how", () => {
  const payment = { ...sample.payment, accountNumber: "", instructions: "" };
  expect(ids({ payment })).toEqual(["pay"]);
  for (const part of [{ status: "paid", paidOn: "2026-12-22" }, { status: "cancelled" }, { type: "quote" }, { payment: { ...payment, paymentLink: "https://pay.example/42" } }, { payment: { ...payment, instructions: "Cash, please" } }] as Partial<InvoiceDocument>[]) expect(ids({ payment, ...part })).toEqual([]);
});
test("a number that may be meant otherwise is shown the way it counts", () => {
  const [first, ...rest] = sample.items;
  const text = (part: Partial<InvoiceDocument>) => reviewDocument({ ...sample, ...part }, [], english).map((finding) => finding.text);
  expect(text({ items: [{ ...first, unitPrice: "1,23,4" }, ...rest] })).toEqual(["“1,23,4” in line 1 counts as 1,234. Is that what you mean?"]);
  expect(text({ shipping: "1.2.3" })).toEqual(["“1.2.3” in the totals counts as 123. Is that what you mean?"]);
});
test("a line that cannot be read is named by its number", () => {
  const [first, second, third] = sample.items;
  const found = reviewDocument({ ...sample, items: [first, { ...second, unitPrice: "lots" }, { ...third, description: " " }] }, [], english);
  expect(found.map(({ line, text }) => [line, text])).toEqual([
    [1, "A number in line 2 cannot be read, so it counts as zero."],
    [2, "Line 3 has a price but no description."],
  ]);
});
