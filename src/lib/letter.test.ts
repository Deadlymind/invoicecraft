import { describe, expect, test } from "vitest";
import { letterText, mailAddress, reminderLetter, suggestedPayBy, suggestedTone, TONES } from "./letter";
import { openInvoice } from "./sample";
import { english, wordsFrom } from "./words";

const late = openInvoice("2026-12-01");
const options = { today: "2026-12-22", payBy: "2027-01-01", words: english };

describe("the reminder letter", () => {
  test("names the invoice, the amount, the new date and the account in every tone", () => {
    const texts = TONES.map(({ value }) => letterText(reminderLetter(late, { ...options, tone: value })));
    for (const text of texts) {
      for (const part of ["INV-0042", "€539.36", "1 Jan 2027", "IE29 AIBK 9311 5212 3456 78", "Dear Accounts department,", "Minnie Hand\nOdd Hours Clock Repair"]) expect(text).toContain(part);
      expect(text).not.toMatch(/\{\w+\}/);
    }
    expect(new Set(texts).size).toBe(3);
  });
  test("counts the days that have passed", () => {
    // Due on 15 December.
    expect(reminderLetter(late, { ...options, tone: "firm" }).paragraphs[0]).toContain("7 days late");
    expect(reminderLetter(late, { ...options, today: "2026-12-16", tone: "firm" }).paragraphs[0]).toContain("1 day late");
  });
  test("speaks of no due date when there is none", () => {
    for (const { value: tone } of TONES) {
      const text = letterText(reminderLetter({ ...late, dueDate: "" }, { ...options, tone }));
      expect(text).toContain("€539.36");
      expect(text).not.toMatch(/due on|days? late|\{\w+\}/);
    }
  });
  test("asks only for what is still open", () => {
    expect(letterText(reminderLetter({ ...late, amountPaid: "39.36" }, { ...options, tone: "friendly" }))).toContain("€500.00");
  });
  test("opens in the mail program, also for several people", () => {
    const letter = reminderLetter(late, { ...options, tone: "friendly" });
    const [to, rest] = mailAddress(" accounts@halfpast.example; night+desk@halfpast.example ", letter).split("?");
    expect(to).toBe("mailto:accounts@halfpast.example,night%2Bdesk@halfpast.example");
    expect(new URLSearchParams(rest).get("subject")).toBe("A reminder about invoice INV-0042");
    expect(new URLSearchParams(rest).get("body")).toBe(letterText(letter));
    expect(mailAddress("", letter)).toMatch(/^mailto:\?subject=/);
  });
  test("works without a contact and without an account", () => {
    const letter = reminderLetter({ ...late, client: { ...late.client, contactName: "" }, payment: { ...late.payment, accountNumber: "" } }, { ...options, tone: "friendly" });
    expect(letter.greeting).toBe("Hello,");
    expect(letter.paragraphs).toHaveLength(2);
  });
  test("is written in the language of the invoice", () => {
    const words = wordsFrom("de", { "Kind regards": "Mit freundlichen Grüßen" });
    expect(reminderLetter(late, { ...options, words, tone: "final" }).closing).toBe("Mit freundlichen Grüßen");
  });
  test("gets firmer from letter to letter", () => {
    expect([0, 1, 2, 5].map(suggestedTone)).toEqual(["friendly", "firm", "final", "final"]);
    expect(suggestedPayBy("2026-12-22", "friendly")).toBe("2027-01-01");
    expect(suggestedPayBy("2026-12-22", "final")).toBe("2026-12-29");
  });
});
