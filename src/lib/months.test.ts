import { describe, expect, test } from "vitest";
import { monthMover } from "./months";

const moveMonths = (text: string, issued: string, lang: string) => monthMover(issued, lang)(text);

describe("the months in the texts of an invoice that is repeated", () => {
  const december = "2026-12-01";
  test.each([
    // The month before, the month itself and the one after it.
    ["en", "Retainer November 2026", "Retainer December 2026"],
    ["en", "Rent for December 2026", "Rent for January 2027"],
    ["en", "Deposit for January 2027, Dec 2026", "Deposit for February 2027, Jan 2027"],
    ["en", "November and December 2026", "December and January 2027"],
    ["en", "Rent for November", "Rent for December"],
    ["de", "Miete Dezember", "Miete Januar"],
    ["de", "Wartung im Dez. 2026", "Wartung im Jan. 2027"],
    ["fr", "Loyer de novembre 2026", "Loyer de décembre 2026"],
    ["es", "Alquiler de diciembre de 2026", "Alquiler de enero de 2027"],
    ["pl", "Czynsz za listopad 2026", "Czynsz za grudzień 2026"],
    ["ru", "Аренда за ноябрь 2026 г.", "Аренда за декабрь 2026 г."],
    ["tr", "Kasım 2026 kirası", "Aralık 2026 kirası"],
    ["ja", "2026年12月分の家賃", "2027年1月分の家賃"],
    ["ja", "家賃12月分", "家賃1月分"],
    ["ko", "2026년 12월 임대료", "2027년 1월 임대료"],
    ["ar", "إيجار ديسمبر ٢٠٢٦", "إيجار يناير ٢٠٢٧"],
    ["hi", "किराया दिसंबर 2026", "किराया जनवरी 2027"],
    // An invoice may be in English while the app is not.
    ["de", "Rent for December 2026", "Rent for January 2027"],
  ])("%s: %s", (lang, text, expected) => {
    expect(moveMonths(text, december, lang)).toBe(expected);
  });
  test.each([
    ["11/2026", "12/2026"],
    ["Miete 12.2026", "Miete 01.2027"],
    ["2026-12", "2027-01"],
    // From the first day to the last. November has 30 of them and December 31.
    ["01.11.2026 – 30.11.2026", "01.12.2026 – 31.12.2026"],
    ["1.11.–30.11.2026", "1.12.–31.12.2026"],
    ["01/11/2026-30/11/2026", "01/12/2026-31/12/2026"],
    ["11/01/2026 to 11/30/2026", "12/01/2026 to 12/31/2026"],
    ["2026-12-01 to 2026-12-31", "2027-01-01 to 2027-01-31"],
    // From the middle of one month to the middle of the next.
    ["15.11.–14.12.2026", "15.12.–14.01.2027"],
    ["15.12.2026 bis 14.01.2027", "15.01.2027 bis 14.02.2027"],
    ["1–30 November 2026", "1–31 December 2026"],
    ["November 1–30, 2026", "December 1–31, 2026"],
  ])("%s", (text, expected) => {
    expect(moveMonths(text, december, "en")).toBe(expected);
  });
  test("a shorter month ends earlier", () => {
    expect(moveMonths("1–31 January 2027", "2027-01-31", "en")).toBe("1–28 February 2027");
    expect(moveMonths("du 1er au 30 novembre 2026", december, "fr")).toBe("du 1er au 31 décembre 2026");
    expect(moveMonths("1.1.–31.1.2028", "2028-01-31", "de")).toBe("1.2.–29.2.2028");
  });
  test.each([
    "Order of 12.11.2026",
    "Order of 12 November 2026",
    "Your letter of November 12, 2026",
    "Visits on 5 and 19 December",
    "Offer 2026-11-12",
    "Paid 11/15/2026",
    "Rent for December 2025",
    "Rent for October 2026",
    "Model 112/2026 and December 20266",
    "Decembering",
    "Nothing to do with time",
    "",
  ])("%s stays", (text) => {
    expect(moveMonths(text, december, "en")).toBe(text);
  });
  test("a name that is also a month stays, unless it stands at the end", () => {
    expect(moveMonths("Hours of June Miller", "2026-06-30", "en")).toBe("Hours of June Miller");
    expect(moveMonths("This may take a while. May include parts", "2026-05-31", "en")).toBe("This may take a while. May include parts");
    expect(moveMonths("Rent for May", "2026-05-31", "en")).toBe("Rent for June");
    expect(moveMonths("Rent for May, and heating", "2026-05-31", "en")).toBe("Rent for June, and heating");
    expect(moveMonths("Hours of June Miller, June 2026", "2026-06-30", "en")).toBe("Hours of June Miller, July 2026");
  });
});
