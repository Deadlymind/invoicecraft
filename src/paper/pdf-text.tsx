import { Image, Text as VectorText, View } from "@react-pdf/renderer";
import type { Style } from "@react-pdf/stylesheet";
import { createContext, type ReactNode, use } from "react";
import { isCovered } from "./letters";
import { seat } from "./pdf-fonts";
import { TEXT } from "./tokens";

/** What the page is set in, for the texts that say nothing else. */
export const TypeContext = createContext<{ family: string[]; size: number; lineHeight: number }>({ family: ["IBM Plex Sans"], size: 9, lineHeight: 1.3 });

/** Hebrew, Arabic and their neighbours are written from right to left. */
const LEFTWARDS = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff]/;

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
