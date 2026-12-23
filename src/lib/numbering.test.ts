import { describe, expect, test } from "vitest";
import { nextNumber } from "./numbering";

/** Numbers with their dates, newest first: "INV-0042 on 2026-12-20". */
const list = (...texts: string[]) => texts.map((text) => ({ number: text.split(" on ")[0], issueDate: text.split(" on ")[1] ?? "2026-12-20" }));
const next = (texts: string[], date = "2026-12-22", like?: string) => nextNumber(list(...texts), "INV-", date, like === undefined ? undefined : list(like)[0]);

describe("the next number", () => {
  test("the first one of all", () => {
    expect(next([])).toBe("INV-0001");
    expect(next(["Miller"])).toBe("INV-0001");
  });
  test.each([
    ["INV-0042", "INV-0043"],
    ["INV-9999", "INV-10000"],
    ["R9", "R10"],
    ["7", "8"],
    ["2026-015", "2026-016"],
    ["RE 2026/015", "RE 2026/016"],
    // The year stands at the end, and must not become 2027.
    ["12/2026", "13/2026"],
    ["INV-0042/26", "INV-0043/26"],
    ["0042-26", "0043-26"],
    // The third invoice in December.
    ["3/12/2026", "4/12/2026"],
    ["2026-12-007", "2026-12-008"],
    ["22.12.2026-1 on 2026-12-22", "22.12.2026-2"],
    ["R20261222-1 on 2026-12-22", "R20261222-2"],
    ["20261222001 on 2026-12-22", "20261222002"],
    ["2026001", "2026002"],
    // The 26th for client A7. Only a slash or a longer count makes it a year.
    ["A7-26", "A7-27"],
    // The twelfth of the year, not the month.
    ["2026-12", "2026-13"],
    // A year from April to March.
    ["2026-27/045", "2026-27/046"],
    ["INV/26-27/9", "INV/26-27/10"],
    // Digits of an Arabic and of a Hindi keyboard.
    ["٠٠٤٢", "٠٠٤٣"],
    ["INV-०००९", "INV-००१०"],
    ["0042a", "0043a"],
    // More than a plain number can count.
    ["99999999999999999999", "100000000000000000000"],
  ])("after %s comes %s", (number, expected) => {
    expect(next([number])).toBe(expected);
  });

  test("a new year begins with 1 again, in the same width", () => {
    expect(next(["2026-015", "2026-014"], "2027-01-04")).toBe("2027-001");
    expect(next(["12/2026"], "2027-01-04")).toBe("1/2027");
    expect(next(["INV-0042/26"], "2027-01-04")).toBe("INV-0001/27");
    expect(next(["2026120", "2026119"], "2027-01-04")).toBe("2027001");
    expect(next(["2026-9", "2026-8"], "2027-01-04")).toBe("2027-1");
    // Without a year in it the count goes on for ever.
    expect(next(["INV-0042"], "2027-01-04")).toBe("INV-0043");
  });
  test("those who went on counting the last time go on again", () => {
    expect(next(["2026-015", "2026-013", "2025-012 on 2025-12-01", "2025-001 on 2025-02-01"], "2027-01-04")).toBe("2027-016");
    expect(next(["2026-015", "2026-001", "2025-012 on 2025-12-01"], "2027-01-04")).toBe("2027-001");
  });
  test("a new month and a new day", () => {
    expect(next(["2026-12-007"], "2027-01-04")).toBe("2027-01-001");
    expect(next(["3/12/2026"], "2027-01-04")).toBe("1/01/2027");
    // Somebody who writes 9 for September writes 1 for January.
    expect(next(["3/12/2026", "4/9/2026 on 2026-09-02"], "2027-01-04")).toBe("1/1/2027");
    expect(next(["20261222001 on 2026-12-22"], "2026-12-23")).toBe("20261223001");
    expect(next(["22.12.2026-3 on 2026-12-22"], "2026-12-23")).toBe("23.12.2026-1");
  });
  test("the highest number of its year counts, not the highest of all", () => {
    expect(next(["2026-001", "2025-120 on 2025-12-28"])).toBe("2026-002");
    expect(next(["2026-007", "2026-009", "2026-008"])).toBe("2026-010");
  });
  test("around New Year the number may be ahead of the date, or behind it", () => {
    // Written on 30 December, but meant for the next year. The next one of these days goes on.
    expect(next(["2027-001 on 2026-12-30", "2026-015"], "2026-12-31")).toBe("2027-002");
    // Written on 3 January for the old year.
    expect(next(["2026-016 on 2027-01-03", "2026-015"], "2027-01-04")).toBe("2027-001");
    expect(next(["0016/26 on 2027-01-03", "0015/26"], "2027-01-04")).toBe("0001/27");
  });
  test("two numbers in a row do not turn a count into a year", () => {
    expect(next(["A7-26", "A7-25"])).toBe("A7-27");
    expect(next(["INV-2026", "INV-2025"])).toBe("INV-2027");
  });
  test("the group that differs is the one that counts", () => {
    // Number, shop and till, as in Croatia.
    expect(next(["124/1/1", "123/1/1"])).toBe("125/1/1");
    expect(next(["2026-0042-1", "2026-0041-1"], "2027-01-04")).toBe("2027-0001-1");
  });
  test("a letter behind one number is a correction and does not go on, behind all of them it does", () => {
    expect(next(["INV-0042a", "INV-0042", "INV-0041"])).toBe("INV-0043");
    expect(next(["12/B", "11/B"])).toBe("13/B");
    expect(next(["2026-015 Miller", "2026-014 Smith"])).toBe("2026-016");
  });
  test("the newest way of numbering goes on, and a number that is taken is skipped", () => {
    expect(next(["2026-001", "INV-0042"])).toBe("2026-002");
    // The first document of 2026 in the new style, while 2 and 3 were given by hand before.
    expect(next(["R1", "R-2", "R-3"])).toBe("R2");
    expect(next(["2026-002 on 2026-12-20", "2026-003 on 2025-06-01"])).toBe("2026-004");
  });
  test("a copy goes on in the series it was made from", () => {
    // Two series side by side, such as shop and workshop.
    expect(next(["W-031", "S-012", "W-030", "S-011"], undefined, "S-011")).toBe("S-013");
    expect(next(["A8-3", "A7-26"], undefined, "A7-26")).toBe("A7-27");
    // The old one has been given up.
    expect(next(["2026-002", "2026-001", "INV-0042", "INV-0041"], undefined, "INV-0041")).toBe("2026-003");
    expect(next(["2026-015", "2025-120 on 2025-12-28"], undefined, "2025-120 on 2025-12-28")).toBe("2026-016");
    expect(next(["2026-015"], undefined, "Miller")).toBe("2026-016");
  });
});
