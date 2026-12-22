import { describe, expect, test } from "vitest";
import { CURRENCIES, currencyForLanguage, currencyName, currencySettingsFor, currencyStyle } from "./currencies";
import { FAQ } from "./faq";
import { formatMoney, parseDecimal } from "./money";

describe("currencies", () => {
  test("there are as many as the questions page says, each one once", () => {
    expect(FAQ.find(({ id }) => id === "currencies")?.a).toContain(`${CURRENCIES.length} currencies`);
    expect(new Set(CURRENCIES.map(({ code }) => code)).size).toBe(CURRENCIES.length);
  });
  test("have as many decimal places as the browser gives them, apart from those nobody uses any more", () => {
    // Nobody pays with the smallest coins of these, although the standard still has them.
    const rounded = new Set(["HUF", "IDR"]);
    for (const { code, decimals } of CURRENCIES) {
      if (rounded.has(code)) continue;
      expect(decimals, code).toBe(new Intl.NumberFormat("en", { style: "currency", currency: code }).resolvedOptions().maximumFractionDigits);
    }
  });
  test("a first invoice is in the money of the visitor's country", () => {
    const tags: [string, string][] = [["de", "EUR"], ["de-CH", "CHF"], ["en-GB", "GBP"], ["en", "USD"], ["ja", "JPY"], ["pt-BR", "BRL"], ["ar-TN", "TND"], ["hi", "INR"], ["not a language", "USD"]];
    for (const [tag, code] of tags) expect(currencyForLanguage(tag), tag).toBe(code);
  });
  test("a language writes its amounts in its own way", () => {
    const amount = parseDecimal("1234567.5");
    if (!amount) throw new Error("no amount");
    const write = (code: string, lang: string) => formatMoney(amount, currencyStyle(code, lang)).replaceAll("\u00a0", " ");
    expect(write("EUR", "de")).toBe("1.234.567,50 €");
    expect(write("EUR", "en")).toBe("€1,234,567.50");
    expect(write("EUR", "fr")).toBe("1 234 567,50 €");
    expect(write("INR", "hi")).toBe("₹12,34,567.50");
    expect(write("JPY", "ja")).toBe("¥1,234,568");
  });
  test("a currency nobody knows keeps its letters", () => {
    expect(currencyName("EUR", "de")).toBe("Euro");
    expect(currencyName("XYZ123", "en")).toBe("XYZ123");
    expect(currencyStyle("XXX", "en").code).toBe(currencySettingsFor("USD").code);
  });
});
