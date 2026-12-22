import { describe, expect, test } from "vitest";
import { defaultProfile } from "./defaults";
import { buildExport, parseImport } from "./json-io";
import { openInvoice } from "./sample";

/** What is left of a value in a file. */
const plain = (value: unknown): unknown => JSON.parse(JSON.stringify(value));

describe("files", () => {
  test("a backup comes back exactly as it went out", () => {
    const doc = openInvoice("2026-12-22");
    const profile = { ...defaultProfile(), notes: "See you soon" };
    const text = JSON.stringify(buildExport([doc], profile));
    const back = parseImport(`\ufeff${text}`);
    expect(back.skipped).toBe(0);
    expect(plain(back.documents)).toEqual(plain([doc]));
    expect(back.profile?.notes).toBe("See you soon");
  });
  test("a single document and a bare list are fine too, and junk is counted", () => {
    const doc = openInvoice("2026-12-22");
    expect(parseImport(JSON.stringify(doc)).documents).toHaveLength(1);
    expect(parseImport(JSON.stringify([doc, "junk", { a: 1 }]))).toMatchObject({ skipped: 2, profile: null });
  });
  test("anything else says so", () => {
    expect(() => parseImport("not json")).toThrow("This file is not valid JSON.");
    expect(() => parseImport("[]")).toThrow("No InvoiceCraft documents were found in this file.");
    expect(() => parseImport("null")).toThrow("No InvoiceCraft documents were found in this file.");
  });
  test("nothing dangerous or impossible gets in", () => {
    const [doc] = parseImport(
      JSON.stringify({
        number: 7,
        type: "spaceship",
        status: "lost",
        issueDate: "2026-02-31",
        accentColor: "red",
        business: { name: ["a"], logo: "javascript:alert(1)" },
        items: [{ quantity: 2, unitPrice: null, taxIds: ["gone", 5] }, "x"],
        taxes: [{ id: "a", rate: 19 }],
        currency: { code: "eur", decimals: 99, symbol: "€€€€€€€€€€" },
        reminders: ["2026-12-01", "soon"],
        language: "javascript",
      }),
    ).documents;
    expect(doc).toMatchObject({ number: "7", type: "invoice", status: "draft", issueDate: "", accentColor: "#4f46e5", reminders: ["2026-12-01"], language: "" });
    expect(doc.business).toMatchObject({ name: "", logo: "" });
    expect(doc.items).toHaveLength(1);
    expect(doc.items[0]).toMatchObject({ quantity: "2", unitPrice: "", taxIds: [] });
    expect(doc.currency).toMatchObject({ code: "EUR", decimals: 4, symbol: "€€€€€€" });
    // It was written before there was a choice of designs.
    expect(doc.template).toBe("modern");
  });
});
