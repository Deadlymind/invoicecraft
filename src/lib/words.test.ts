import { describe, expect, test } from "vitest";
import { english, isRtl, wordsFrom } from "./words";

describe("the words of a document", () => {
  const polish = wordsFrom("pl", { "{count} days": "{count} dni||one={count} dzień||few={count} dni||many={count} dni", "{count} day": "{count} dni||one={count} dzień||few={count} dni||many={count} dni", Total: "Razem" });
  test("are the English ones when there is no translation", () => {
    expect(polish.t("Total")).toBe("Razem");
    expect(polish.t("Balance due")).toBe("Balance due");
    expect(english.t("Dear {name},", { name: "Ms $1 {x}" })).toBe("Dear Ms $1 {x},");
  });
  test("follow the number", () => {
    expect([1, 3, 5].map((count) => polish.plural(count, "{count} day", "{count} days"))).toEqual(["1 dzień", "3 dni", "5 dni"]);
    expect([0, 1, 2].map((count) => english.plural(count, "{count} day", "{count} days"))).toEqual(["0 days", "1 day", "2 days"]);
  });
  test("run from right to left in Arabic and Urdu", () => {
    expect(["ar", "ur", "en", "ja"].map(isRtl)).toEqual([true, true, false, false]);
  });
});
