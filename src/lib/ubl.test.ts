import { describe, expect, test } from "vitest";
import { openInvoice } from "./sample";
import type { InvoiceDocument } from "./types";
import { bareTaxId, taxScheme, ublInvoice, ublProblem, unitCode } from "./ubl";

const sample = openInvoice("2026-12-22");

interface Tag {
  name: string;
  attributes: string;
  text: string;
  children: Tag[];
}
/** Reads the file strictly: every tag has to be closed in the right order. */
function parse(xml: string): Tag {
  const root: Tag = { name: "", attributes: "", text: "", children: [] };
  const open = [root];
  const body = xml.replace(/^<\?xml[^>]*\?>/, "");
  for (const [, closing, name, attributes, text] of body.matchAll(/<(\/?)([\w:]+)([^>]*)>([^<]*)/g)) {
    if (closing) {
      expect(open.pop()?.name).toBe(name);
      continue;
    }
    const tag: Tag = { name, attributes, text, children: [] };
    open.at(-1)?.children.push(tag);
    open.push(tag);
  }
  expect(open).toHaveLength(1);
  return root.children[0];
}
const child = (tag: Tag, path: string): Tag => {
  const found = path.split("/").reduce<Tag | undefined>((at, name) => at?.children.find((one) => one.name.endsWith(`:${name}`)), tag);
  if (!found) throw new Error(`no ${path}`);
  return found;
};
const cents = (tag: Tag, path: string) => Math.round(Number(child(tag, path).text) * 100);

/** The order the standard asks for, as far as InvoiceCraft uses it. */
const ORDER = "UBLVersionID ID IssueDate DueDate InvoiceTypeCode Note DocumentCurrencyCode OrderReference AccountingSupplierParty AccountingCustomerParty PaymentMeans PaymentTerms AllowanceCharge TaxTotal LegalMonetaryTotal InvoiceLine".split(" ");

describe("the e-invoice", () => {
  test("names both sides, the account and the amount to pay", () => {
    const root = parse(ublInvoice(sample));
    expect(root.name).toBe("Invoice");
    expect(root.attributes).toContain("urn:oasis:names:specification:ubl:schema:xsd:Invoice-2");
    expect(child(root, "ID").text).toBe("INV-0042");
    expect(child(root, "IssueDate").text).toBe("2026-12-22");
    expect(child(root, "AccountingSupplierParty/Party/PartyTaxScheme/CompanyID").text).toBe("IE0000000T");
    expect(child(root, "AccountingCustomerParty/Party/PartyName/Name").text).toBe("Hotel Halfpast");
    expect(child(root, "PaymentMeans/PaymentMeansCode").text).toBe("58");
    expect(child(root, "PaymentMeans/PayeeFinancialAccount/ID").text).toBe("IE29AIBK93115212345678");
    expect(child(root, "LegalMonetaryTotal/PayableAmount")).toMatchObject({ text: "539.36", attributes: ' currencyID="EUR"' });
    expect(root.children.filter((tag) => tag.name === "cac:InvoiceLine")).toHaveLength(3);
  });
  test("keeps the order of the standard", () => {
    const doc: InvoiceDocument = { ...sample, reference: "PO 7", shipping: "9", discount: { type: "percent", value: "5" }, amountPaid: "10" };
    const places = parse(ublInvoice(doc)).children.map((tag) => ORDER.indexOf(tag.name.replace(/^\w+:/, "")));
    expect(places).not.toContain(-1);
    expect(places).toEqual([...places].sort((a, b) => a - b));
  });
  test("adds up in the way a computer checks it", () => {
    const doc: InvoiceDocument = { ...sample, shipping: "9.90", discount: { type: "percent", value: "7.5" }, amountPaid: "100", items: sample.items.map((item, i) => ({ ...item, discount: i ? "" : "12" })) };
    const root = parse(ublInvoice(doc));
    const sum = "LegalMonetaryTotal";
    const lines = root.children.filter((tag) => tag.name === "cac:InvoiceLine").reduce((all, line) => all + cents(line, "LineExtensionAmount"), 0);
    expect(cents(root, `${sum}/LineExtensionAmount`)).toBe(lines);
    expect(cents(root, `${sum}/TaxExclusiveAmount`)).toBe(lines - cents(root, `${sum}/AllowanceTotalAmount`) + cents(root, `${sum}/ChargeTotalAmount`));
    expect(cents(root, `${sum}/TaxInclusiveAmount`)).toBe(cents(root, `${sum}/TaxExclusiveAmount`) + cents(root, "TaxTotal/TaxAmount"));
    expect(cents(root, `${sum}/PayableAmount`)).toBe(cents(root, `${sum}/TaxInclusiveAmount`) - cents(root, `${sum}/PrepaidAmount`));
  });
  test("survives every letter somebody can type", () => {
    const name = 'Tick & "Tock" <Ltd> \u0007 時計';
    const xml = ublInvoice({ ...sample, business: { ...sample.business, name } });
    expect(xml).toContain("Tick &amp; &quot;Tock&quot; &lt;Ltd&gt;  時計");
    expect(() => parse(xml)).not.toThrow();
  });
  test("calls a proforma a proforma, and a transfer outside the euro another transfer", () => {
    expect(child(parse(ublInvoice({ ...sample, type: "proforma" })), "InvoiceTypeCode").text).toBe("325");
    expect(child(parse(ublInvoice({ ...sample, currency: { ...sample.currency, code: "GBP" } })), "PaymentMeans/PaymentMeansCode").text).toBe("30");
  });
  test("says what is missing before it is written", () => {
    expect(ublProblem(sample)).toBeNull();
    expect(ublProblem({ ...sample, type: "quote" })).toBe("quote");
    expect(ublProblem({ ...sample, number: " " })).toBe("number");
    expect(ublProblem({ ...sample, issueDate: "" })).toBe("date");
    expect(ublProblem({ ...sample, business: { ...sample.business, name: "" } })).toBe("seller");
    expect(ublProblem({ ...sample, client: { ...sample.client, name: "" } })).toBe("buyer");
    expect(ublProblem({ ...sample, items: [] })).toBe("lines");
  });
  test("knows units, kinds of tax and numbers with words in front", () => {
    expect(["hours", "Std.", "days", "kg", "visits", ""].map(unitCode)).toEqual(["HUR", "HUR", "DAY", "KGM", "C62", "C62"]);
    expect(["GST", "Sales tax", "MwSt."].map(taxScheme)).toEqual(["GST", "LOC", "VAT"]);
    expect(["VAT no. IE1234567T", "USt-IdNr. DE 123456789", "12 345", "none"].map(bareTaxId)).toEqual(["IE1234567T", "DE 123456789", "12 345", "none"]);
  });
});
