import { describe, expect, test } from "vitest";
import { createDocument, defaultProfile, nextDocumentNumber, normalizeProfile, QUOTE_TERMS } from "./defaults";
import type { DocumentType } from "./types";

const today = "2026-12-22";
const invoices = (...numbers: string[]) => numbers.map((number) => ({ type: "invoice" as DocumentType, number, issueDate: today }));
const next = (...numbers: string[]) => nextDocumentNumber("invoice", invoices(...numbers), today);

describe("the next number", () => {
  test("starts with one", () => {
    expect((["invoice", "quote", "proforma"] as const).map((type) => nextDocumentNumber(type, [], today))).toEqual(["INV-0001", "QUO-0001", "PRO-0001"]);
  });
  test("goes on in the way the newest one is written", () => {
    expect(next("INV-0042", "INV-0041")).toBe("INV-0043");
    expect(next("2026-015", "INV-0099")).toBe("2026-016");
    // A new year starts again at one, whatever the last year came to.
    expect(next("2026-001", "2025-120")).toBe("2026-002");
    expect(next("R9")).toBe("R10");
  });
  test("never uses a number twice when the newest one is not the highest", () => {
    expect(next("INV-0003", "INV-0007", "INV-0005")).toBe("INV-0008");
  });
  test("keeps the kinds apart and passes over words", () => {
    expect(nextDocumentNumber("quote", invoices("INV-0042"), today)).toBe("QUO-0001");
    expect(next("For Minnie", "INV-0004")).toBe("INV-0005");
  });
  test("counts further than a plain number can", () => {
    expect(next("20261222000000000999")).toBe("20261222000000001000");
  });
  test("of a copy goes on where the original was, unless that way was given up", () => {
    const list = invoices("W-0007", "INV-0043", "W-0006", "INV-0042");
    const like = (number: string) => nextDocumentNumber("invoice", list, today, { type: "invoice", number, issueDate: today });
    expect(["W-0006", "INV-0042"].map(like)).toEqual(["W-0008", "INV-0044"]);
  });
});

describe("a new document", () => {
  test("charges no tax that nobody has asked for", () => {
    const doc = createDocument("invoice", defaultProfile(), []);
    expect([doc.taxes, doc.items[0].taxIds]).toEqual([[], []]);
  });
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
  expect(profile).toMatchObject({ template: "ledger", accentColor: "#abcdef", notes: "", taxes: [] });
  expect(normalizeProfile("nothing").business.name).toBe("");
});
