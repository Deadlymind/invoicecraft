import { describe, expect, test } from "vitest";
import { calendarFile } from "./calendar";

const now = new Date("2026-12-22T10:20:30.456Z");
const doc = { id: "abc", dueDate: "2026-12-31" };

describe("the calendar file", () => {
  test("puts the due date in as a whole day with a reminder at nine", () => {
    const lines = calendarFile(doc, { title: "Invoice INV-0042 is due: €539.36", description: "Hotel Halfpast" }, now)?.split("\r\n") ?? [];
    expect(lines.slice(0, 2)).toEqual(["BEGIN:VCALENDAR", "VERSION:2.0"]);
    expect(lines).toContain("UID:abc@invoicecraft");
    expect(lines).toContain("DTSTAMP:20261222T102030Z");
    expect(lines).toContain("DTSTART;VALUE=DATE:20261231");
    // The day after, because the end does not belong to it any more.
    expect(lines).toContain("DTEND;VALUE=DATE:20270101");
    expect(lines).toContain("TRIGGER:PT9H");
    expect(lines.slice(-2)).toEqual(["END:VCALENDAR", ""]);
  });
  test("marks commas, semicolons and line ends, and folds long lines between letters", () => {
    const title = "Uhr, Zeit; und ein langer Name mit Umlauten: ÄÖÜäöüß 時計の修理 ".repeat(3).trim();
    const file = calendarFile(doc, { title, description: "a\nb\\c" }, now) ?? "";
    const encoder = new TextEncoder();
    for (const line of file.split("\r\n")) expect(encoder.encode(line).length).toBeLessThanOrEqual(75);
    const unfolded = file.replaceAll("\r\n ", "");
    expect(unfolded).toContain(`SUMMARY:${title.replace(/([,;])/g, "\\$1")}\r\n`);
    expect(unfolded).toContain("DESCRIPTION:a\\nb\\\\c\r\n");
  });
  test("is not made without a due date", () => {
    expect(calendarFile({ ...doc, dueDate: "" }, { title: "", description: "" }, now)).toBeNull();
  });
});
