import { Image, Text as VectorText, View } from "@react-pdf/renderer";
import type { Style } from "@react-pdf/stylesheet";
import { createContext, type ReactNode, use } from "react";
import { seat } from "./pdf-fonts";
import { TEXT } from "./tokens";

/** What the page is set in, for the texts that say nothing else. */
export const TypeContext = createContext<{ family: string[]; size: number; lineHeight: number }>({ family: ["IBM Plex Sans"], size: 9, lineHeight: 1.3 });

/** Every letter the embedded IBM Plex files can draw: Latin, Greek, Cyrillic, punctuation and currency signs. */
const COVERED =
  /^[\n\r\t\u0020-\u007e\u00a0-\u017f\u018f\u0192\u01a0\u01a1\u01af\u01b0\u01cd-\u01dc\u01fa-\u01ff\u0218-\u021b\u0237\u0259\u02bb\u02bc\u02c6\u02c7\u02d8-\u02dd\u0300-\u0304\u0306-\u030c\u0312\u0315\u031b\u0323\u0326-\u0328\u0384-\u038a\u038c\u038e-\u03a1\u03a3-\u03ce\u0400-\u045f\u0462\u0463\u046a\u046b\u0472-\u0475\u0490-\u04c2\u04cf-\u04d9\u04dc-\u04e9\u04ee-\u04f9\u0e3f\u1e0c\u1e0d\u1e24\u1e25\u1e36\u1e37\u1e40-\u1e47\u1e62\u1e63\u1e6c\u1e6d\u1e80-\u1e85\u1e92\u1e93\u1e9e\u1ea0-\u1ef9\u2000-\u200b\u2010-\u2015\u2018-\u201a\u201c-\u201e\u2020-\u2022\u2026\u202f\u2030\u2032\u2033\u2039\u203a\u2044\u2070\u2074-\u2079\u2080-\u2089\u20a1\u20a4\u20a6\u20a8-\u20ae\u20b1\u20b2\u20b4\u20b5\u20b8-\u20ba\u20bd\u20bf\u2113\u2116\u2122\u2126\u212e\u2153-\u215e\u2190-\u2199\u2202\u2206\u220f\u2211\u2212\u2215\u2219\u221a\u221e\u222b\u2248\u2260\u2264\u2265\u25ca\u2713\ufb01\ufb02]*$/;
/** Hebrew, Arabic and their neighbours are written from right to left. */
const LEFTWARDS = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff]/;

const isCovered = (text: string): boolean => COVERED.test(text);

const SCALE = 4; // 288 dpi at the PDF's 72 points per inch

/** Splits a text into lines that fit, at spaces first and inside a word only when it has to be. */
function wrap(text: string, max: number, measure: (text: string) => number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split(/\r?\n/)) {
    let line = "";
    for (const word of paragraph.split(/(\s+)/)) {
      if (line && measure(line + word) > max) {
        lines.push(line.trimEnd());
        line = "";
      }
      if (!line && !word.trim()) continue;
      if (measure(word) <= max) {
        line += word;
        continue;
      }
      for (const { segment } of new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(word)) {
        if (line && measure(line + segment) > max) {
          lines.push(line);
          line = "";
        }
        line += segment;
      }
    }
    lines.push(line);
  }
  return lines;
}

/**
 * The embedded fonts lack Arabic, Indic, Thai, Chinese and other scripts. The browser can draw all of them, so
 * only these texts become small pictures at 288 dpi, and the rest of the PDF stays real text.
 */
function drawLines(text: string, style: Style, limit: number) {
  if (!text) return null;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser cannot draw the text of the PDF.");
  const size = Number(style.fontSize) || 9;
  const font = `${style.fontWeight || 400} ${size * SCALE}px "Loadout Script", system-ui, sans-serif`;
  ctx.font = font;
  const measure = (part: string) => ctx.measureText(part).width;
  const leftwards = LEFTWARDS.test(text);
  // Where the style says nothing, the writing direction decides.
  const side = style.textAlign ?? (leftwards ? "right" : "left");
  const alignSelf = side === "center" ? "center" : side === "right" ? "flex-end" : "flex-start";
  return wrap(text, Math.max(1, limit * SCALE - 4), measure).map((line, i) => {
    const width = Math.ceil(measure(line)) + 4;
    const height = Math.ceil(size * SCALE * (leftwards ? 1.85 : 1.52));
    // Setting the size empties the canvas and forgets the font.
    canvas.width = width;
    canvas.height = height;
    ctx.font = font;
    ctx.fillStyle = style.color || TEXT;
    ctx.direction = leftwards ? "rtl" : "ltr";
    ctx.textAlign = "center";
    const box = ctx.measureText(line);
    ctx.fillText(line, width / 2, (height + box.actualBoundingBoxAscent - box.actualBoundingBoxDescent) / 2);
    // eslint-disable-next-line jsx-a11y/alt-text -- the pictures of react-pdf have no alt
    return <Image key={i} src={canvas.toDataURL("image/png")} style={{ width: width / SCALE, height: height / SCALE, alignSelf }} />;
  });
}

type PageInfo = { pageNumber: number; totalPages: number };
interface Props {
  children?: ReactNode;
  style?: Style | Style[];
  fixed?: boolean;
  render?: (page: PageInfo) => string;
  /** The room for a drawn text in points, where the style does not say it. */
  limit?: number;
}

/** The same text where a browser would put it: with the spare height of the line above and below. */
function seated(style: Style, page: { family: string[]; size: number; lineHeight: number }): Style {
  const lineHeight = Number(style.lineHeight) || page.lineHeight;
  const fontSize = Number(style.fontSize) || page.size;
  const family = style.fontFamily ? [style.fontFamily].flat() : page.family;
  const by = seat(family, lineHeight) * fontSize;
  // Said for every text: what a page says about its lines counts in points and would fit only one size. And the
  // library multiplies the two where they stand together, so the size has to be there as well.
  const placed: Style = { ...style, fontSize, lineHeight };
  const inside = Number(style.paddingVertical ?? 0);
  if (inside <= Math.abs(by)) return { ...placed, marginTop: Number(style.marginTop ?? 0) + by, marginBottom: Number(style.marginBottom ?? 0) - by };
  // A cell with rules and a background stays where it is, and only its text moves.
  delete placed.paddingVertical;
  return { ...placed, paddingTop: inside + by, paddingBottom: inside - by };
}

export function Text({ children, style, fixed, render, limit = 136 }: Props) {
  const page = use(TypeContext);
  const text = render ? render({ pageNumber: 2, totalPages: 2 }) : [children].flat().join("");
  const merged: Style = Object.assign({}, ...[style].flat());
  if (typeof document === "undefined" || isCovered(text)) {
    const placed = seated(merged, page);
    return render ? (
      <VectorText style={placed} fixed={fixed} render={render} />
    ) : (
      <VectorText style={placed} fixed={fixed}>
        {children}
      </VectorText>
    );
  }
  const width = typeof merged.width === "number" ? merged.width - 2 * Number(merged.paddingHorizontal || 0) : limit;
  if (render) {
    return <View fixed={fixed} style={style} render={(info) => drawLines(render({ pageNumber: info.pageNumber, totalPages: "totalPages" in info ? Number(info.totalPages) : 1 }), merged, width)} />;
  }
  return (
    <View fixed={fixed} style={style}>
      {drawLines(text, merged, width)}
    </View>
  );
}
