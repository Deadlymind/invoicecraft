import { describe, expect, test, vi } from "vitest";
import { english, isRtl, loadWords, wordsFrom } from "./words";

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
  test("are fetched once, and again after a failure", async () => {
    let offline = true;
    const asked: string[] = [];
    vi.stubGlobal("fetch", async (address: string) => {
      asked.push(address);
      if (offline) throw new TypeError("offline");
      return new Response(JSON.stringify({ Total: "Totaal" }));
    });
    await expect(Promise.all([loadWords("nl"), loadWords("nl")])).rejects.toThrow("offline");
    offline = false;
    const [first, second] = await Promise.all([loadWords("nl"), loadWords("nl")]);
    expect(first.t("Total")).toBe("Totaal");
    expect(second).toBe(first);
    expect(await loadWords("nl")).toBe(first);
    // The classic design has a file of the same name, and the address says whose is meant.
    expect(asked).toEqual(["/locales/nl.json?look=new", "/locales/nl.json?look=new"]);
  });
  test("run from right to left in Arabic and Urdu", () => {
    expect(["ar", "ur", "en", "ja"].map(isRtl)).toEqual([true, true, false, false]);
  });
});
