import { describe, expect, test } from "vitest";
import { sampleDocument } from "@/lib/sample";
import type { InvoiceDocument, TemplateId } from "@/lib/types";
import { buildDocView } from "@/lib/view-model";
import { english } from "@/lib/words";
import { breadth, columnsOf, fitted, fittedWords, goesOn, sumsWidth } from "./measure";
import { COLS, MARGIN, PAGE } from "./tokens";

const DESIGNS: TemplateId[] = ["ledger", "modern", "classic", "minimal"];
const base = sampleDocument("2026-12-22");
const lines = (part: Partial<InvoiceDocument["items"][number]>): InvoiceDocument => ({ ...base, items: base.items.map((item) => ({ ...item, ...part })) });
const columns = (doc: InvoiceDocument, template: TemplateId = "ledger") => {
  const view = buildDocView({ ...doc, template }, english);
  return { view, cols: columnsOf(view) };
};
/** Whether a text stays on one line in a column. */
const fits = (text: string, width: number, size: number) => breadth(text) * size <= width - 12 + 0.01;

describe("the table of the paper", () => {
  test("has its usual measures for a usual invoice", () => {
    for (const template of DESIGNS) {
      const { cols } = columns(base, template);
      expect(cols).toMatchObject({ qty: COLS.qty, unit: COLS.unit, price: COLS.price, amount: COLS.amount, size: 9, head: 8 });
      expect(cols.discount + cols.tax).toBe(0);
    }
  });
  test("a long unit gets room instead of being broken", () => {
    const { cols } = columns(lines({ unit: "evenings" }));
    expect(cols.unit).toBeGreaterThan(COLS.unit);
    expect(fits("evenings", cols.unit, cols.size)).toBe(true);
    // Two words may stand below each other.
    expect(columns(lines({ unit: "per visit" })).cols.unit).toBe(COLS.unit);
  });
  test("the largest amounts fit into their columns, and the description keeps its room", () => {
    const doc = lines({ quantity: "123456.7891", unitPrice: "9999999999.99", discount: "12.5", unit: "evenings" });
    for (const template of DESIGNS) {
      const { view, cols } = columns(doc, template);
      const [item] = view.items;
      const ledger = template === "ledger";
      expect(cols.size).toBeLessThan(9);
      expect(fits(item.quantity, cols.qty, cols.size)).toBe(true);
      expect(fits(ledger ? item.plainPrice : item.unitPrice, cols.price, cols.size)).toBe(true);
      expect(fits(ledger ? item.plainAmount : item.amount, cols.amount, cols.size)).toBe(true);
      const used = cols.qty + cols.unit + cols.price + cols.discount + cols.tax + cols.amount;
      expect(PAGE.width - 2 * MARGIN[template].x - used).toBeGreaterThanOrEqual(129.9);
      expect(sumsWidth(template, cols)).toBeGreaterThan(cols.amount);
    }
  });
});

describe("a sum in its place", () => {
  test("is only made smaller when it has to be", () => {
    expect(fitted(19, "€539.36", 200)).toBe(19);
    const size = fitted(19, "€398,598,761,804,450.14", 160);
    expect(size).toBeLessThan(19);
    expect(breadth("€398,598,761,804,450.14") * size).toBeCloseTo(160);
    expect(fitted(19, "", 100)).toBe(19);
  });
  test("a date keeps its size and a long reference number shrinks, but not beyond reading", () => {
    expect(fittedWords(9, "22 December 2026", 90)).toBe(9);
    expect(fittedWords(9, "PO-2026-000123456", 90)).toBeLessThan(9);
    expect(fittedWords(9, "X".repeat(80), 90)).toBe(6.5);
  });
});

test("only a text that could be higher than a page is split between two", () => {
  expect(goesOn("Every Monday, before breakfast", 8, 200)).toBe(false);
  expect(goesOn("One line\n".repeat(40), 8, 200)).toBe(false);
  expect(goesOn("One line\n".repeat(50), 8, 200)).toBe(true);
  expect(goesOn("the cuckoo was asked politely ".repeat(80), 8, 200)).toBe(true);
});
