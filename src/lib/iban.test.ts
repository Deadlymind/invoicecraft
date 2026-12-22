import { describe, expect, test } from "vitest";
import { checkIban, compactIban, isBic, looksLikeIban, spacedIban } from "./iban";

// The published examples of the IBAN registry. Nobody has these accounts.
const EXAMPLES = [
  "IE29 AIBK 9311 5212 3456 78",
  "DE89 3704 0044 0532 0130 00",
  "FR14 2004 1010 0505 0001 3M02 606",
  "ES91 2100 0418 4502 0005 1332",
  "IT60 X054 2811 1010 0000 0123 456",
  "NL91 ABNA 0417 1643 00",
  "BE68 5390 0754 7034",
  "AT61 1904 3002 3457 3201",
  "PT50 0002 0123 1234 5678 9015 4",
  "PL61 1090 1014 0000 0712 1981 2874",
  "GB29 NWBK 6016 1331 9268 19",
  "CH93 0076 2011 6238 5295 7",
  "NO93 8601 1117 947",
  "MT84 MALT 0110 0001 2345 MTLC AST0 01S",
  "TN59 1000 6035 1835 9847 8831",
];

describe("account numbers", () => {
  test.each(EXAMPLES)("%s adds up", (iban) => {
    expect(checkIban(iban)).toMatchObject({ ok: true, iban: iban.replaceAll(" ", ""), country: iban.slice(0, 2) });
    expect(spacedIban(iban.toLowerCase().replaceAll(" ", "-"))).toBe(iban);
  });
  test("one wrong digit is noticed, wherever it is", () => {
    for (const example of EXAMPLES) {
      const iban = compactIban(example);
      for (let at = 2; at < iban.length; at += 1) {
        if (!/\d/.test(iban[at])) continue;
        const wrong = iban.slice(0, at) + ((Number(iban[at]) + 1) % 10) + iban.slice(at + 1);
        expect(checkIban(wrong).ok, wrong).toBe(false);
      }
    }
  });
  test("two swapped digits are noticed", () => {
    expect(checkIban("DE89 3704 0044 0532 0103 00")).toEqual({ ok: false, problem: "checksum" });
  });
  test("says what is wrong", () => {
    expect(checkIban("12345678")).toEqual({ ok: false, problem: "shape" });
    expect(checkIban("US64 SVBK US6S 3300 9586 73")).toEqual({ ok: false, problem: "country" });
    expect(checkIban("DE89 3704 0044 0532 0130")).toEqual({ ok: false, problem: "length", expected: 22, found: 20 });
  });
  test("knows where euros can be sent to", () => {
    expect(checkIban("CH93 0076 2011 6238 5295 7")).toMatchObject({ sepa: true, eea: false });
    expect(checkIban("TN59 1000 6035 1835 9847 8831")).toMatchObject({ sepa: false, eea: false });
    expect(checkIban("IE29 AIBK 9311 5212 3456 78")).toMatchObject({ sepa: true, eea: true });
  });
  test("an account number of another kind is not taken for an IBAN", () => {
    expect(looksLikeIban("0012 345 678")).toBe(false);
    expect(looksLikeIban("IBAN: IE29 AIBK")).toBe(true);
  });
  test("a BIC has 8 or 11 characters", () => {
    for (const bic of ["AIBKIE2D", "aibk ie 2d xxx"]) expect(isBic(bic), bic).toBe(true);
    for (const bic of ["AIBKIE2", "AIBKIE2DX", "1IBKIE2D", ""]) expect(isBic(bic), bic).toBe(false);
  });
});
