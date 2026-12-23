// Shows the site in a language in which every word that goes through the dictionary reads ⟦like this⟧.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import type { Page } from "@playwright/test";

/** Texts in quotes, and texts between tags. Each on its own, because the one can stand inside the other. */
const WAYS = [/"((?:[^"\\\n]|\\.)*)"/g, /[>}]([^<>{}]+)(?=[<{])/g];

/** Every text in the source. That much of what is found is code does no harm here. */
export function texts(folder = "src"): string[] {
  const found = new Set<string>();
  for (const entry of readdirSync(folder, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || !/\.tsx?$/.test(entry.name) || /\.test\./.test(entry.name)) continue;
    const source = readFileSync(path.join(entry.parentPath, entry.name), "utf8");
    for (const way of WAYS) {
      for (const [, raw] of source.matchAll(way)) {
        const text = raw.replaceAll("&amp;", "&").replace(/\\n/g, "\n");
        // A text of several lines, such as an address, is looked up line by line.
        for (const part of [text, ...text.split("\n")]) found.add(part.replace(/\s+/g, " ").trim());
      }
    }
  }
  return [...found].filter((text) => /\p{L}/u.test(text));
}

export async function speakInBrackets(page: Page): Promise<void> {
  const words = Object.fromEntries(texts().map((text) => [text, `⟦${text}⟧`]));
  await page.route("**/locales/fr.json*", (route) => route.fulfill({ json: words }));
  await page.addInitScript(() => localStorage.setItem("loadout.language", "fr"));
}

/** Names stay what they are in every language. */
const NAMES =
  "InvoiceCraft|Loadout|GitHub|Odd Hours Clock Repair|Minnie Hand|Bank of Ballytock|Hotel Halfpast|The Punctual Bakery|Doughlas Oates|Museum of Lost Hours|Quarter To Café|Bea Latte|Late Again Theatre|Miss Cue|Second Hand Books|Paige Endpaper|Slowcoach Railway|[\\w.]+@[\\w.]+|[\\w.]+\\.example";

/** Texts on the page that were written past the dictionary, and would stay English in every other language. */
export const writtenPast = (page: Page): Promise<string[]> =>
  page.evaluate((names) => {
    // Names of months, currencies and languages come from the browser, in the language of the page.
    const months = ["en", "fr"].flatMap((lang) =>
      (["long", "short"] as const).flatMap((month) => Array.from({ length: 12 }, (_, i) => new Intl.DateTimeFormat(lang, { month, timeZone: "UTC" }).format(Date.UTC(2026, i, 15)).replace(".", "\\.?"))),
    );
    const known = new RegExp(`${names}|\\b(?:${months.sort((a, b) => b.length - a.length).join("|")}|euros?|[Ff]rançais)(?!\\p{L})`, "gu");
    const left = new Set<string>();
    // The shared parts bring words of their own, in every language.
    const skip = "script, style, noscript, textarea, option, svg, [data-kit], .ld-lang, [data-design], p[data-user-content], #ld-failure";
    const consider = (value: string | null) => {
      let text = value ?? "";
      // One text can be part of another: "⟦Quotation QUO-0007, stamped ⟦Accepted⟧⟧".
      for (let before = ""; before !== text; ) {
        before = text;
        text = text.replace(/⟦[^⟦⟧]*⟧/g, " ");
      }
      text = text.replace(known, " ").replace(/\s+/g, " ").trim();
      if (/\p{Ll}{2,}/u.test(text)) left.add(text);
    };
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode: (node) => (node instanceof Element && node.matches(skip) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
    });
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (node instanceof Element) for (const name of ["aria-label", "title", "placeholder", "alt"]) consider(node.getAttribute(name));
      else consider(node.nodeValue);
    }
    return [...left];
  }, NAMES);
