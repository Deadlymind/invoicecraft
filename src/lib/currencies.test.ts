import { describe, expect, test } from "vitest";
import { CURRENCIES, currencyForLanguage, currencyName, currencySettingsFor, currencyStyle } from "./currencies";
import { FAQ } from "./faq";
import { formatMoney, parseDecimal } from "./money";

describe("currencies", () => {
  test("there are as many as the questions page says, each one once", () => {
    expect(FAQ.find(({ id }) => id === "currencies")?.a).toContain(`${CURRENCIES.length} currencies`);
    expect(new Set(CURRENCIES.map(({ code }) => code)).size).toBe(CURRENCIES.length);
  });
  test("have as many decimal places as people pay with", () => {
    // Written down here, because the numbers that come with a browser change from version to version.
    // Hungary, Indonesia, Iraq and Taiwan have a smaller unit on paper, but no coins for it.
    const others: Record<string, number> = { JPY: 0, KRW: 0, VND: 0, HUF: 0, IDR: 0, IQD: 0, TWD: 0, ISK: 0, CLP: 0, XOF: 0, XAF: 0, UGX: 0, TND: 3, KWD: 3, BHD: 3, OMR: 3, JOD: 3, LYD: 3 };
    for (const { code, decimals } of CURRENCIES) expect(decimals, code).toBe(others[code] ?? 2);
    for (const code of Object.keys(others)) expect(CURRENCIES.some((currency) => currency.code === code), code).toBe(true);
  });
  test("a first invoice is in the money of the visitor's country", () => {
    const tags: [string, string][] = [["de", "EUR"], ["de-CH", "CHF"], ["en-GB", "GBP"], ["en", "USD"], ["ja", "JPY"], ["pt-BR", "BRL"], ["ar-TN", "TND"], ["hi", "INR"], ["ar-KW", "KWD"], ["is", "ISK"], ["zh-TW", "TWD"], ["es-CL", "CLP"], ["fr-SN", "XOF"], ["not a language", "USD"]];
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
