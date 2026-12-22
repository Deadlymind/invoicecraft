import { Font } from "@react-pdf/renderer";
import type { TemplateId } from "@/lib/types";

/**
 * The fonts inside the PDF, all under the SIL Open Font License. IBM Plex is part of the project. Besley and
 * Be Vietnam Pro are copied from their packages by scripts/fonts.mjs, one file for each group of letters,
 * and a text falls back from file to file until every letter is found.
 */

const DISPLAY = ["Besley", "Besley Ext", "IBM Plex Serif"];
const TEXT = ["Be Vietnam Pro", "Be Vietnam Pro Ext", "Be Vietnam Pro Vi", "IBM Plex Sans"];
const SANS = ["IBM Plex Sans"];
const SERIF = ["IBM Plex Serif"];

export const familyOf = (template: TemplateId): string[] => ({ ledger: TEXT, modern: SANS, classic: SERIF, minimal: SANS })[template];
export { DISPLAY };

let registered = false;

/** `base` is the address of the folder with the font files. */
export function registerFonts(base: string): void {
  if (registered) return;
  registered = true;
  const file = (name: string) => `${base}/${name}.woff`;
  const family = (name: string, weights: Record<number, string>, italic?: string) =>
    Font.register({
      family: name,
      fonts: [
        ...Object.entries(weights).map(([weight, source]) => ({ src: file(source), fontWeight: Number(weight) })),
        ...(italic ? [{ src: file(italic), fontWeight: 400, fontStyle: "italic" as const }] : []),
      ],
    });
  family("IBM Plex Sans", { 400: "IBMPlexSans-Regular", 500: "IBMPlexSans-Medium", 600: "IBMPlexSans-SemiBold", 700: "IBMPlexSans-Bold" }, "IBMPlexSans-Italic");
  family("IBM Plex Serif", { 400: "IBMPlexSerif-Regular", 500: "IBMPlexSerif-SemiBold", 600: "IBMPlexSerif-SemiBold", 700: "IBMPlexSerif-Bold" }, "IBMPlexSerif-Italic");
  for (const [name, part] of [["Besley", "latin"], ["Besley Ext", "latin-ext"]]) family(name, { 700: `besley-${part}-700-normal` });
  for (const [name, part] of [["Be Vietnam Pro", "latin"], ["Be Vietnam Pro Ext", "latin-ext"], ["Be Vietnam Pro Vi", "vietnamese"]]) {
    family(name, { 400: `be-vietnam-pro-${part}-400-normal`, 500: `be-vietnam-pro-${part}-500-normal`, 600: `be-vietnam-pro-${part}-600-normal` });
  }
  // No dictionary hyphenation (it mangles names). Long unbroken strings may still wrap.
  Font.registerHyphenationCallback((word) => (word.length > 24 ? Array.from(word) : [word]));
}
