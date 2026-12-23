import { describe, expect, test } from "vitest";
import { ACCENT_PRESETS } from "./defaults";
import { openInvoice } from "./sample";
import type { InvoiceDocument } from "./types";
import { accentText, buildDocView, contrast, documentFileName, onAccent, tint, webAddress } from "./view-model";
import { english, wordsFrom } from "./words";

const sample = openInvoice("2026-12-22");
const view = (part: Partial<InvoiceDocument> = {}) => buildDocView({ ...sample, ...part }, english);

describe("the printed document", () => {
  test("closes with the total", () => {
    expect(view().summary.map(({ label, value }) => [label, value])).toEqual([["Subtotal", "€438.50"], ["VAT 23%", "€100.86"], ["Total", "€539.36"]]);
    expect(view()).toMatchObject({ total: "€539.36", balanceDue: "€539.36", showBalance: false, stamp: null, columns: { unit: true, discount: false, tax: false } });
  });
  test("goes on with what was paid and what is due", () => {
    expect(view({ amountPaid: "100" }).summary.slice(-2).map(({ label, value }) => [label, value])).toEqual([["Amount paid", "-€100.00"], ["Balance due", "€439.36"]]);
    // Nobody pays a quotation, and nobody has to pay what was cancelled.
    expect(view({ amountPaid: "100", type: "quote" }).showBalance).toBe(false);
    expect(view({ amountPaid: "100", status: "cancelled" })).toMatchObject({ showBalance: false, code: null });
  });
  test("asks for nothing once it is marked as paid, whatever was written down before", () => {
    for (const amountPaid of ["", "100"]) {
      const paid = view({ status: "paid", amountPaid });
      expect(paid.summary.slice(-2).map(({ label, value }) => [label, value])).toEqual([["Amount paid", "-€539.36"], ["Balance due", "€0.00"]]);
      expect(paid).toMatchObject({ balanceDue: "€0.00", code: null });
    }
  });
  test("says what each of several rates was charged on", () => {
    const [first, second, third] = sample.items;
    const taxes = [...sample.taxes, { id: "low", name: "VAT", rate: "13.5" }];
    const shown = view({ taxes, items: [first, second, { ...third, taxIds: ["low"] }] });
    // 23 % of 374.00 is 86.02, and 13.5 % of 64.50 is 8.7075.
    expect(shown.summary.map(({ label, value }) => [label, value])).toEqual([["Subtotal", "€438.50"], ["VAT 23% on €374.00", "€86.02"], ["VAT 13.5% on €64.50", "€8.71"], ["Total", "€533.23"]]);
    // One rate, but not for all of it.
    expect(view({ items: [first, second, { ...third, taxIds: [] }] }).summary[1].label).toBe("VAT 23% on €374.00");
  });
  test("says why no tax is charged, once for each reason", () => {
    const taxes = (["reverse", "reverse", "exempt"] as const).map((reason, i) => ({ id: String(i), name: "VAT", rate: "0", reason }));
    const shown = view({ taxes, items: sample.items.map((item, i) => ({ ...item, taxIds: [String(i)] })) });
    expect(shown.reasons).toEqual(["Reverse charge: the customer accounts for the tax.", "Exempt from tax."]);
    // A reason means nothing as soon as there is a rate again.
    expect(view({ taxes: [{ id: "vat", name: "VAT", rate: "23", reason: "reverse" }] }).reasons).toEqual([]);
  });
  test("writes percentages the way each language does", () => {
    const label = (lang: string, numberFormat: "comma-dot" | "dot-comma") => buildDocView({ ...sample, taxes: [{ id: "vat", name: "X", rate: "7.7" }], currency: { ...sample.currency, numberFormat } }, wordsFrom(lang, {})).summary[1].label;
    expect([label("en", "comma-dot"), label("de", "dot-comma"), label("tr", "dot-comma"), label("ar", "comma-dot")]).toEqual(["X 7.7%", "X 7,7 %", "X %7,7", "X 7.7%"]);
  });
  test("shows columns only when there is something in them", () => {
    const [first, ...rest] = sample.items;
    const taxes = [...sample.taxes, { id: "low", name: "VAT", rate: "13.5" }];
    const shown = view({ taxes, items: [{ ...first, discount: "10", unit: "" }, ...rest.map((item) => ({ ...item, taxIds: ["low"] }))] });
    expect(shown.columns).toEqual({ unit: false, discount: true, tax: true });
    expect(shown.items.map((item) => item.tax)).toEqual(["23%", "13.5%", "13.5%"]);
  });
  test("wears a stamp with the day when it is paid", () => {
    const options = { ...sample.options, showStamp: true };
    expect(view({ options, status: "paid", paidOn: "2026-12-24" }).stamp).toEqual({ word: "Paid", date: "24 Dec 2026", tone: "good" });
    expect(view({ options, status: "cancelled" }).stamp).toEqual({ word: "Cancelled", date: "", tone: "bad" });
  });
  test("speaks the language of the document, but keeps what somebody wrote", () => {
    const words = wordsFrom("de", { Invoice: "Rechnung", Total: "Summe", "Winding the lobby clock": "Die Uhr in der Halle aufziehen" });
    const german = buildDocView({ ...sample, items: [sample.items[0], { ...sample.items[1], description: "Winding the lobby clock" }] }, words);
    expect(german).toMatchObject({ title: "Rechnung", lang: "de", rtl: false });
    expect(german.summary.at(-1)?.label).toBe("Summe");
    expect(german.items[0].description).toBe("Die Uhr in der Halle aufziehen");
    const typed = JSON.parse(JSON.stringify(sample)) as InvoiceDocument;
    expect(buildDocView(typed, words).items[0].description).toBe("Winding the lobby clock");
  });
  test("is plain data, so that a worker can print it", () => {
    expect(structuredClone(view())).toEqual(view());
  });
  test("has a name that every computer accepts", () => {
    expect(documentFileName(sample, english)).toBe("Invoice-INV-0042-Hotel-Halfpast");
    expect(documentFileName({ ...sample, number: "2026/12:7", client: { ...sample.client, name: " A <b> | c? " } }, english)).toBe("Invoice-2026-12-7-A-b-c");
    expect(documentFileName({ ...sample, number: "F-12/2026", client: { ...sample.client, name: "" } }, english)).toBe("Invoice-F-12-2026");
  });
});

test("a payment link leads somewhere only when it is the address of a web page", () => {
  expect(webAddress(" https://pay.example/minnie?for=42 ")).toBe("https://pay.example/minnie?for=42");
  expect(webAddress("pay.example/minnie")).toBe("https://pay.example/minnie");
  for (const none of ["", "see below", "Minnie", "javascript:alert(1)", "mailto:minnie@oddhours.example", "https://"]) expect(webAddress(none), none).toBe("");
});

describe("colours on paper", () => {
  const colours = [...ACCENT_PRESETS, "#ffff00", "#ffffff", "#00ff88", "#ff9900", "#777777", "#000000"];
  test.each(colours)("%s can be read as text, and so can the text on it", (colour) => {
    expect(contrast(accentText(colour), "#ffffff")).toBeGreaterThanOrEqual(4.5);
    expect(contrast(colour, onAccent(colour))).toBeGreaterThanOrEqual(4.4);
  });
  test("a dark accent stays exactly as it was chosen", () => {
    expect(accentText("#7b2d7e")).toBe("#7b2d7e");
    expect(tint("#000000", 0.5)).toBe("#808080");
  });
});
