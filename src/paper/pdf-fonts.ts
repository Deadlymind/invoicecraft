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
/** The same for columns of amounts. The digits of Plex are all equally wide, those of Be Vietnam Pro are not. */
export const figuresOf = (template: TemplateId): string[] => (template === "ledger" ? ["Figures", ...TEXT] : familyOf(template));
export { DISPLAY };

interface Reach {
  /** How far the letters go up and down from the line they stand on, in parts of their size. */
  up: number;
  down: number;
}
const reaches = new Map<string, Reach>();

/** Asks the font files themselves how tall their letters are. Has to happen before a page is laid out. */
export async function measureFonts(): Promise<void> {
  await Promise.all(
    [DISPLAY, TEXT, SANS, SERIF].map(async ([fontFamily]) => {
      if (reaches.has(fontFamily)) return;
      const wanted = { fontFamily, fontWeight: 700 };
      await Font.load(wanted);
      const font = Font.getFont(wanted).data;
      if (font) reaches.set(fontFamily, { up: font.ascent / font.unitsPerEm, down: -font.descent / font.unitsPerEm });
    }),
  );
}
const reachOf = (family: string[]): Reach => reaches.get(family[0] === "Figures" ? family[1] : family[0]) ?? { up: 1, down: 0.3 };

/**
 * Where a line of text stands in its box. The browser shares the spare height between above and below, the PDF
 * library leaves all of it below. This is how far down the text has to move so that both sheets look the same.
 */
export const seat = (family: string[], lineHeight: number): number => {
  const { up, down } = reachOf(family);
  return (lineHeight - up - down) / 2;
};
/** From the foot of the box up to the line the letters stand on, in parts of the size. */
export const below = (family: string[], lineHeight: number): number => seat(family, lineHeight) + reachOf(family).down;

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
  family("Figures", { 400: "figures-400", 500: "figures-500", 600: "figures-600" });
  for (const [name, part] of [["Be Vietnam Pro", "latin"], ["Be Vietnam Pro Ext", "latin-ext"], ["Be Vietnam Pro Vi", "vietnamese"]]) {
    family(name, { 400: `be-vietnam-pro-${part}-400-normal`, 500: `be-vietnam-pro-${part}-500-normal`, 600: `be-vietnam-pro-${part}-600-normal` });
  }
  // No dictionary hyphenation (it mangles names). A very long word may still break anywhere. In a web address or
  // a number that happens without a hyphen, which would look like a part of it.
  Font.registerHyphenationCallback((word) => {
    if (word.length <= 24) return [word];
    const code = /[\d@/:_=&?#]|\.\w/.test(word);
    return Array.from(word, (letter) => (code ? { string: letter, hyphen: null } : letter));
  });
}
