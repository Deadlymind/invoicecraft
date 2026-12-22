import { describe, expect, test } from "vitest";
import { currencySettingsFor } from "./currencies";
import { type Dec, computeTotals, countOn, formatMoney, formatNumber, formatUnitPrice, isValidDecimal, parseDecimal, reformatAmount, roundTo, ZERO } from "./money";
import { openInvoice } from "./sample";
import type { InvoiceDocument, NumberFormat } from "./types";

const dec = (text: string): Dec => {
  const value = parseDecimal(text);
  if (!value) throw new Error(`not a number: ${text}`);
  return value;
};
const item = (quantity: string, unitPrice: string, taxIds: string[] = [], discount = "") => ({ id: `${quantity}x${unitPrice}`, description: "", details: "", quantity, unit: "", unitPrice, discount, taxIds });
const doc = (part: Partial<InvoiceDocument>): InvoiceDocument => ({ ...openInvoice("2026-12-22"), taxes: [], ...part });

describe("reading numbers", () => {
  test.each<[string, string, NumberFormat?]>([
    ["1,234.56", "1234.56"],
    ["1.234,56", "1234.56"],
    ["12,5", "12.5"],
    ["  7 ", "7"],
    ["1’234.50", "1234.5"],
    ["1 234,5", "1234.5"],
    ["€ 40", "40"],
    ["40 €", "40"],
    ["CHF 12.00", "12"],
    ["19 %", "19"],
    ["−5", "-5"],
    ["1,200", "1.2"],
    ["1,200", "1200", "comma-dot"],
    ["1.200", "1200", "dot-comma"],
    ["1,234,567", "1234567"],
    ["12,34,567.8", "1234567.8", "lakh-dot"],
    ["٣٫٥", "3.5"],
    ["१२", "12"],
    ["４２", "42"],
    [".5", "0.5"],
  ])("%s is %s", (typed, value, format) => {
    expect(parseDecimal(typed, format)?.toFixed()).toBe(value);
  });
  test.each(["", "abc", "12abc", "1-2", "--1", "e5", "1e5", "0x10"])("%s is not a number", (typed) => {
    expect(parseDecimal(typed)).toBeNull();
  });
  test("an empty field is fine and counts as zero, letters are not", () => {
    expect(isValidDecimal(" ")).toBe(true);
    expect(isValidDecimal("twelve")).toBe(false);
  });
  test("counting on keeps the way of writing, stops at zero and leaves credits below it", () => {
    expect(countOn("12", 1, "comma-dot")).toBe("13");
    expect(countOn("1,5", 1, "dot-comma")).toBe("2,5");
    expect([countOn("2,5", 1), countOn("2.5", 1), countOn("7", 10)]).toEqual(["3,5", "3.5", "17"]);
    expect(countOn("1.234,5", -10, "dot-comma")).toBe("1224,5");
    expect(countOn("0.5", -1, "comma-dot")).toBe("0");
    expect(countOn("", 1, "comma-dot")).toBe("1");
    expect(countOn("a dozen", 1, "comma-dot")).toBe("1");
    expect(countOn("-1", -1, "comma-dot")).toBe("-2");
    expect(countOn("-1", 1, "comma-dot")).toBe("0");
  });
  test("a typed amount keeps its value in another number format", () => {
    const formats: NumberFormat[] = ["comma-dot", "dot-comma", "space-comma", "apostrophe-dot", "lakh-dot"];
    for (const from of formats) {
      for (const to of formats) {
        for (const value of ["1234.5", "0.125", "1200", "64.50"]) {
          const typed = formatNumber(dec(value), from, { maxDecimals: 4 });
          expect(parseDecimal(reformatAmount(typed, from, to), to)?.toFixed(), `${typed} from ${from} to ${to}`).toBe(dec(value).toFixed());
        }
      }
    }
  });
});

describe("writing amounts", () => {
  test("in the way of each currency", () => {
    expect(formatMoney(dec("1234567.5"), currencySettingsFor("EUR"))).toBe("1\u00a0234\u00a0567,50\u00a0€");
    expect(formatMoney(dec("-1234.5"), currencySettingsFor("USD"))).toBe("-$1,234.50");
    expect(formatMoney(dec("1234.5"), currencySettingsFor("JPY"))).toBe("¥1,235");
    expect(formatMoney(dec("1234567.891"), currencySettingsFor("INR"))).toBe("₹12,34,567.89");
    expect(formatMoney(dec("1234.5"), currencySettingsFor("CHF"))).toBe("CHF\u00a01’234.50");
  });
  test("never as minus zero", () => {
    expect(formatMoney(dec("-0.001"), currencySettingsFor("USD"))).toBe("$0.00");
  });
  test("with every decimal place of a unit price that somebody typed", () => {
    expect(formatUnitPrice(dec("0.125"), currencySettingsFor("USD"))).toBe("$0.125");
    expect(formatUnitPrice(dec("18"), currencySettingsFor("USD"))).toBe("$18.00");
  });
});

describe("totals", () => {
  test("are exact where floating point is not", () => {
    const { lines, subtotal } = computeTotals(doc({ items: [item("3", "0.1"), item("1", "1.005")] }));
    expect(lines.map((line) => line.net.toFixed(2))).toEqual(["0.30", "1.01"]);
    expect(subtotal.toFixed(2)).toBe("1.31");
  });
  test("spread a discount over the taxes and count three decimals in Tunisia", () => {
    const totals = computeTotals(
      doc({
        currency: currencySettingsFor("TND"),
        taxes: [{ id: "a", name: "TVA", rate: "19" }, { id: "b", name: "FODEC", rate: "1" }],
        items: [item("2.5", "100.125", ["a", "b"]), item("1", "50")],
        discount: { type: "percent", value: "10" },
      }),
    );
    expect(totals.subtotal.toFixed(3)).toBe("300.313");
    expect(totals.documentDiscount.toFixed(3)).toBe("30.031");
    expect(totals.total.toFixed(3)).toBe("315.339");
  });
  test("of the invoice on the front page", () => {
    const totals = computeTotals(openInvoice("2026-12-22"));
    expect(totals.subtotal.toFixed(2)).toBe("438.50");
    expect(totals.taxTotal.toFixed(2)).toBe("100.86");
    expect(totals.total.toFixed(2)).toBe("539.36");
  });
  test("keep a fixed discount below the subtotal, and shipping free of tax", () => {
    const totals = computeTotals(doc({ taxes: [{ id: "a", name: "VAT", rate: "20" }], items: [item("1", "100", ["a"])], discount: { type: "fixed", value: "500" }, shipping: "9.90" }));
    expect(totals.documentDiscount.toFixed(2)).toBe("100.00");
    expect(totals.taxTotal.isZero()).toBe(true);
    expect(totals.total.toFixed(2)).toBe("9.90");
  });
  test("read the amounts in the number format of the document", () => {
    const currency = { ...currencySettingsFor("EUR"), numberFormat: "dot-comma" as const };
    expect(computeTotals(doc({ currency, items: [item("1.200", "1,5")] })).total.toFixed(2)).toBe("1800.00");
  });
  test("stay exact with very large numbers", () => {
    expect(computeTotals(doc({ items: [item("3", "999999999999999999.99")] })).total.toFixed(2)).toBe("2999999999999999999.97");
  });
  test("always add up on paper, whatever is on it", () => {
    // The same thousand documents every time.
    let seed = 42;
    const next = (limit: number) => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed % limit;
    };
    const amount = () => `${next(3000)}.${next(1000)}`;
    for (let round = 0; round < 1000; round += 1) {
      const decimals = next(5);
      const totals = computeTotals(
        doc({
          currency: { ...currencySettingsFor("USD"), decimals },
          taxes: [{ id: "a", name: "A", rate: `${next(30)}.${next(100)}` }, { id: "b", name: "B", rate: String(next(12)) }],
          items: Array.from({ length: 1 + next(6) }, () => item(String(next(40)), amount(), [["a"], ["b"], ["a", "b"], []][next(4)], String(next(60)))),
          discount: { type: next(2) ? "percent" : "fixed", value: String(next(110)) },
          shipping: next(2) ? amount() : "",
          amountPaid: next(2) ? amount() : "",
        }),
      );
      const lines = totals.lines.reduce((sum, line) => sum.plus(line.net), ZERO);
      expect(lines.equals(totals.subtotal)).toBe(true);
      const taxes = totals.taxes.reduce((sum, tax) => sum.plus(tax.amount), ZERO);
      expect(totals.subtotal.minus(totals.documentDiscount).plus(taxes).plus(totals.shipping).equals(totals.total)).toBe(true);
      expect(totals.total.minus(totals.amountPaid).equals(totals.balanceDue)).toBe(true);
      for (const value of [totals.subtotal, totals.documentDiscount, totals.taxTotal, totals.total, totals.balanceDue]) expect(roundTo(value, decimals).equals(value)).toBe(true);
    }
  });
});
