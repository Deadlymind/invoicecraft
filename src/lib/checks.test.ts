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
});
test("a line that cannot be read is named by its number", () => {
  const [first, second, third] = sample.items;
  const found = reviewDocument({ ...sample, items: [first, { ...second, unitPrice: "lots" }, { ...third, description: " " }] }, [], english);
  expect(found.map(({ line, text }) => [line, text])).toEqual([
    [1, "A number in line 2 cannot be read, so it counts as zero."],
    [2, "Line 3 has a price but no description."],
  ]);
});
