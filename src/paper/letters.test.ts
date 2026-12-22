import { describe, expect, test } from "vitest";
import { isCovered } from "./letters";

describe("the fonts inside the PDF", () => {
  test.each(["Łódź, Ñandú & Søren", "€1.234,50 – “ok” … №7", "Ελλάδα", "Київ, Москва", "Nguyễn Thị Ánh", "two\nlines", ""])("write %j themselves", (text) => {
    expect(isCovered(text)).toBe(true);
  });
  test.each(["فاتورة", "請求書", "चालान", "청구서", "Paid 🎉"])("leave %j to the browser", (text) => {
    expect(isCovered(text)).toBe(false);
  });
});
