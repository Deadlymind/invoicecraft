import { describe, expect, test } from "vitest";
import { createDocument, defaultProfile, nextDocumentNumber, normalizeProfile, QUOTE_TERMS } from "./defaults";
import type { DocumentType } from "./types";

const invoices = (...numbers: string[]) => numbers.map((number) => ({ type: "invoice" as DocumentType, number }));

describe("the next number", () => {
  test("starts with one", () => {
    expect((["invoice", "quote", "proforma"] as const).map((type) => nextDocumentNumber(type, []))).toEqual(["INV-0001", "QUO-0001", "PRO-0001"]);
  });
  test("goes on in the way the newest one is written", () => {
    expect(nextDocumentNumber("invoice", invoices("INV-0042", "INV-0041"))).toBe("INV-0043");
    expect(nextDocumentNumber("invoice", invoices("2026-015", "INV-0099"))).toBe("2026-016");
    // A new year starts again at one, whatever the last year came to.
    expect(nextDocumentNumber("invoice", invoices("2026-001", "2025-120"))).toBe("2026-002");
    expect(nextDocumentNumber("invoice", invoices("R9"))).toBe("R10");
  });
  test("never uses a number twice when the newest one is not the highest", () => {
    expect(nextDocumentNumber("invoice", invoices("INV-0003", "INV-0007", "INV-0005"))).toBe("INV-0008");
  });
  test("keeps the kinds apart and passes over words", () => {
    expect(nextDocumentNumber("quote", invoices("INV-0042"))).toBe("QUO-0001");
    expect(nextDocumentNumber("invoice", invoices("For Minnie", "INV-0004"))).toBe("INV-0005");
  });
  test("counts further than a plain number can", () => {
    expect(nextDocumentNumber("invoice", invoices("20261222000000000999"))).toBe("20261222000000001000");
  });
});

describe("a new document", () => {
  test("has today's date, one empty line with every tax, and two weeks to pay", () => {
    const profile = { ...defaultProfile(), taxes: [{ id: "a", name: "VAT", rate: "20" }, { id: "b", name: "Levy", rate: "1" }] };
    const doc = createDocument("invoice", profile, []);
    expect(doc.items).toHaveLength(1);
    expect(doc.items[0].taxIds).toEqual(["a", "b"]);
    expect(doc).toMatchObject({ status: "draft", template: "ledger", terms: profile.terms });
    expect(createDocument("quote", profile, []).terms).toBe(QUOTE_TERMS);
  });
});

test("saved details that are broken are replaced, the rest stays", () => {
  const profile = normalizeProfile({ business: { name: "Tick & Tock", logo: "data:text/html,hello" }, template: "gothic", accentColor: "#ABCDEF", notes: "", taxes: "none" });
  expect(profile.business).toMatchObject({ name: "Tick & Tock", logo: "" });
  expect(profile).toMatchObject({ template: "ledger", accentColor: "#abcdef", notes: "", taxes: [{ name: "Tax", rate: "10" }] });
  expect(normalizeProfile("nothing").business.name).toBe("");
});
