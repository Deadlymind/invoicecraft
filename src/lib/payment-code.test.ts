import jsQR from "jsqr";
import { describe, expect, test } from "vitest";
import { type NoCode, paymentCode, sepaText } from "./payment-code";
import { qrMatrix } from "./qr";
import { openInvoice } from "./sample";
import type { InvoiceDocument } from "./types";

const sample = openInvoice("2026-12-22");
const paid = (part: Partial<InvoiceDocument["payment"]>): Partial<InvoiceDocument> => ({ payment: { ...sample.payment, ...part } });

/** Draws the code the way it is printed, with its white border, and reads it like a camera does. */
function scan(text: string): string | undefined {
  const grid = qrMatrix(text);
  if (!grid) return undefined;
  const scale = 4;
  const width = (grid.length + 8) * scale;
  const pixels = new Uint8ClampedArray(width * width * 4).fill(255);
  for (let y = 0; y < width; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (grid[Math.floor(y / scale) - 4]?.[Math.floor(x / scale) - 4]) pixels.fill(0, (y * width + x) * 4, (y * width + x) * 4 + 3);
    }
  }
  return jsQR(pixels, width, width)?.data;
}

describe("the payment code", () => {
  test("holds what a banking app needs, line by line", () => {
    const code = paymentCode(sample);
    expect(code.ok && code.text.split("\n")).toEqual(["BCD", "002", "1", "SCT", "", "Odd Hours Clock Repair", "IE29AIBK93115212345678", "EUR539.36", "", "", "INV-0042"]);
  });
  test("can be read by a camera", () => {
    const code = paymentCode(sample);
    if (!code.ok) throw new Error(code.reason);
    expect(scan(code.text)).toBe(code.text);
  });
  test("can be read in every size a payment code may have", () => {
    for (let length = 1; length <= 331; length += 6) {
      const text = Array.from({ length }, (_, i) => String.fromCharCode(33 + ((i * 37 + length * 11) % 90))).join("");
      expect(scan(text), `${length} letters`).toBe(text);
    }
    expect(scan("Überweisung für das Café, 時計")).toBe("Überweisung für das Café, 時計");
    expect(qrMatrix("x".repeat(332))).toBeNull();
  });
  test("asks for the amount that is still open", () => {
    const code = paymentCode({ ...sample, amountPaid: "100" });
    expect(code.ok && code.transfer.amount.toFixed(2)).toBe("439.36");
  });
  test("names the business when the account has no holder", () => {
    const code = paymentCode({ ...sample, ...paid({ accountHolder: " " }) });
    expect(code.ok && code.transfer.name).toBe("Odd Hours Clock Repair");
  });
  test.each<[NoCode, Partial<InvoiceDocument>]>([
    ["off", { options: { ...sample.options, showPaymentCode: false } }],
    ["quote", { type: "quote" }],
    ["cancelled", { status: "cancelled" }],
    ["nothing-due", { status: "paid" }],
    ["currency", { currency: { ...sample.currency, code: "GBP" } }],
    ["no-account", paid({ accountNumber: "" })],
    ["not-iban", paid({ accountNumber: "0012345678" })],
    ["iban-checksum", paid({ accountNumber: "IE29 AIBK 9311 5212 3456 79" })],
    ["iban-length", paid({ accountNumber: "IE29 AIBK 9311 5212 3456" })],
    ["iban-country", paid({ accountNumber: "US64 SVBK US6S 3300 9586 73" })],
    ["outside-sepa", paid({ accountNumber: "TN59 1000 6035 1835 9847 8831" })],
    ["needs-bic", paid({ accountNumber: "CH93 0076 2011 6238 5295 7" })],
    ["bic", paid({ swift: "AIBK" })],
    ["no-name", { ...paid({ accountHolder: "" }), business: { ...sample.business, name: "" } }],
    ["nothing-due", { amountPaid: "539.36" }],
    ["too-much", { items: [{ ...sample.items[0], quantity: "1", unitPrice: "1000000000" }] }],
  ])("is left out for a reason: %s", (reason, part) => {
    expect(paymentCode({ ...sample, ...part })).toEqual({ ok: false, reason });
  });
  test("keeps to the letters that banks accept", () => {
    expect(sepaText("Rechnung №7 – Straße & Café_1", 140)).toBe("Rechnung 7 Strasse Cafe 1");
    expect(sepaText("a".repeat(200), 140)).toHaveLength(140);
  });
});
