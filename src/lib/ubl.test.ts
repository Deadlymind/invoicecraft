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
  test("spreads a discount to the cent over what is taxed alike", () => {
    const taxes = [{ id: "a", name: "VAT", rate: "20" }, { id: "b", name: "VAT", rate: "10" }];
    const [first] = sample.items;
    const items = ([["33.33", ["a"]], ["33.33", ["b"]], ["33.34", []]] as const).map(([unitPrice, taxIds], i) => ({ ...first, id: String(i), quantity: "1", unitPrice, taxIds: [...taxIds] }));
    const root = parse(ublInvoice({ ...sample, taxes, items, discount: { type: "percent", value: "10" } }));
    const allowances = root.children.filter((tag) => tag.name === "cac:AllowanceCharge");
    // 90 % of 33.33 is 29.997, and of 33.34 it is 30.006. Rounded alone they would come to 90.01.
    expect(allowances.map((tag) => [child(tag, "BaseAmount").text, child(tag, "MultiplierFactorNumeric").text, child(tag, "Amount").text])).toEqual([["33.33", "10", "3.33"], ["33.33", "10", "3.33"], ["33.34", "10", "3.34"]]);
    expect(child(root, "LegalMonetaryTotal/AllowanceTotalAmount").text).toBe("10.00");
    const parts = child(root, "TaxTotal").children.filter((tag) => tag.name === "cac:TaxSubtotal");
    expect(parts.map((tag) => [child(tag, "TaxableAmount").text, child(tag, "TaxAmount").text])).toEqual([["30.00", "6.00"], ["30.00", "3.00"]]);
    expect(child(root, "LegalMonetaryTotal/PayableAmount").text).toBe("99.00");
  });
  test("says why no tax is charged, in codes and in words", () => {
    const category = (reason: NonNullable<InvoiceDocument["taxes"][number]["reason"]>, rate = "0") => {
      const root = parse(ublInvoice({ ...sample, taxes: [{ id: "vat", name: "VAT", rate, reason }] }));
      return child(root, "TaxTotal/TaxSubtotal/TaxCategory").children.map((tag) => `${tag.name.slice(4)} ${tag.text}`.trim());
    };
    expect(category("reverse").slice(0, -1)).toEqual(["ID AE", "Percent 0", "TaxExemptionReasonCode VATEX-EU-AE", "TaxExemptionReason Reverse charge: the customer accounts for the tax."]);
    expect(category("intra").slice(0, 3)).toEqual(["ID K", "Percent 0", "TaxExemptionReasonCode VATEX-EU-IC"]);
    expect(category("export").slice(0, 3)).toEqual(["ID G", "Percent 0", "TaxExemptionReasonCode VATEX-EU-G"]);
    expect(category("exempt").slice(0, -1)).toEqual(["ID E", "Percent 0", "TaxExemptionReason Exempt from tax."]);
    expect(category("outside").slice(0, -1)).toEqual(["ID O", "TaxExemptionReasonCode VATEX-EU-O", "TaxExemptionReason Not subject to tax."]);
    // With a rate it is an ordinary tax again.
    expect(category("reverse", "23").slice(0, -1)).toEqual(["ID S", "Percent 23"]);
  });
  test("gives back with a negative quantity, never with a negative price", () => {
    const [first] = sample.items;
    const root = parse(ublInvoice({ ...sample, taxes: [], items: [{ ...first, quantity: "2", unitPrice: "-7.5", taxIds: [] }] }));
    expect([child(root, "InvoiceLine/InvoicedQuantity").text, child(root, "InvoiceLine/Price/PriceAmount").text, child(root, "InvoiceLine/LineExtensionAmount").text]).toEqual(["-2", "7.5", "-15.00"]);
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
    expect(ublProblem({ ...sample, status: "cancelled" })).toBe("cancelled");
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
