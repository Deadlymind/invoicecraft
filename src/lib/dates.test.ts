import { describe, expect, test } from "vitest";
import { addDaysIso, addMonthsIso, daysBetween, formatDate, monthOf, parseIsoDate } from "./dates";

describe("dates", () => {
  test("a day that no calendar has is not a date", () => {
    for (const day of ["2026-02-29", "2026-02-30", "2026-13-01", "2026-00-10", "2026-04-31", "26-1-1", ""]) expect(parseIsoDate(day), day).toBeNull();
    expect(parseIsoDate("2028-02-29")).toEqual({ y: 2028, m: 2, d: 29 });
    expect(monthOf("2026-02-30")).toBe("");
  });
  test("days are counted across the change of the clocks and of the year", () => {
    expect(addDaysIso("2026-03-28", 2)).toBe("2026-03-30");
    expect(addDaysIso("2026-12-22", 14)).toBe("2027-01-05");
    expect(daysBetween("2026-10-24", "2026-10-26")).toBe(2);
    expect(daysBetween("2026-12-22", "2026-12-01")).toBe(-21);
    expect(daysBetween("", "2026-12-01")).toBeNull();
  });
  test("a month after the 31st is the last day of a shorter month", () => {
    expect(addMonthsIso("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonthsIso("2028-01-31", 1)).toBe("2028-02-29");
    expect(addMonthsIso("2026-12-15", 1)).toBe("2027-01-15");
    expect(addMonthsIso("2026-01-15", -1)).toBe("2025-12-15");
  });
  test("are written in the chosen format and in the language of the document", () => {
    expect(formatDate("2026-12-05", "D MMM YYYY")).toBe("5 Dec 2026");
    expect(formatDate("2026-12-05", "MMM D, YYYY")).toBe("Dec 5, 2026");
    expect(formatDate("2026-12-05", "DD/MM/YYYY")).toBe("05/12/2026");
    expect(formatDate("2026-12-05", "MM/DD/YYYY")).toBe("12/05/2026");
    expect(formatDate("2026-12-05", "DD.MM.YYYY")).toBe("05.12.2026");
    expect(formatDate("2026-12-05", "YYYY-MM-DD")).toBe("2026-12-05");
    expect(formatDate("2026-12-05", "D MMM YYYY", "de")).toMatch(/^5\. Dez\.? 2026$/);
    expect(formatDate("2026-12-05", "D MMM YYYY", "ja")).toBe("2026年12月5日");
    // Digits stay the ones the rest of the invoice is written in.
    expect(formatDate("2026-12-05", "D MMM YYYY", "ar")).toMatch(/5.*2026/);
  });
});
