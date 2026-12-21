import { Image, Text as VectorText, View } from "@react-pdf/renderer";
import type { Style } from "@react-pdf/stylesheet";
import type { ReactNode } from "react";
import { TEXT } from "./tokens";

const needsShaping = /[\u0590-\u0aff\u200c\u200d\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\ufb50-\ufeff\uff00-\uffef]/;
const arabic = /[\u0590-\u08ff]/;
const scale = 4; // 288 dpi at the PDF's 72 points per inch

// The embedded Plex faces lack these scripts. Draw only the affected runs
// using the browser's local shaping engine, leaving the rest of the PDF vector.
function drawLines(text: string, style: Style, limit: number) {
  if (!text) return null;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");
  const size = Number(style.fontSize) || 9;
  const font = (style.fontWeight || 400) + " " + size * scale + 'px "Loadout Script", system-ui, sans-serif';
  ctx.font = font;
  const max = Math.max(1, limit * scale - 4);
  const lines: string[] = [];
  const measure = (s: string) => ctx.measureText(s).width;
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
      const segments = typeof Intl.Segmenter === "function"
        ? Array.from(new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(word), (p) => p.segment)
        : Array.from(word);
      for (const piece of segments) {
        if (line && measure(line + piece) > max) {
          lines.push(line);
          line = "";
        }
        line += piece;
      }
    }
    lines.push(line);
  }
  const rtl = arabic.test(text);
  const alignSelf = style.textAlign === "center" ? "center" : rtl || style.textAlign === "right" ? "flex-end" : "flex-start";
  return lines.map((line, i) => {
    const width = Math.ceil(measure(line)) + 4;
    const height = Math.ceil(size * scale * (rtl ? 1.85 : 1.52));
    canvas.width = width;
    canvas.height = height;
    ctx.font = font;
    ctx.fillStyle = style.color || TEXT;
    ctx.direction = rtl ? "rtl" : "ltr";
    ctx.textAlign = "center";
    const box = ctx.measureText(line);
    const baseline = (height + box.actualBoundingBoxAscent - box.actualBoundingBoxDescent) / 2;
    ctx.fillText(line, width / 2, baseline);
    // eslint-disable-next-line jsx-a11y/alt-text -- react-pdf Image has no alt
    return <Image key={i} src={canvas.toDataURL("image/png")} style={{ width: width / scale, height: height / scale, alignSelf }} />;
  });
}

type PageInfo = { pageNumber: number; totalPages: number };
type Props = {
  children?: ReactNode;
  style?: Style | Style[];
  fixed?: boolean;
  render?: (page: PageInfo) => string;
  limit?: number;
};

export function Text({ children, style, fixed, render, limit = 136 }: Props) {
  const text = render ? render({ pageNumber: 2, totalPages: 2 }) : [children].flat().join("");
  if (typeof document === "undefined" || !needsShaping.test(text)) {
    return render ? <VectorText style={style} fixed={fixed} render={render} /> : <VectorText style={style} fixed={fixed}>{children}</VectorText>;
  }
  const merged: Style = Object.assign({}, ...[style].flat());
  const width = typeof merged.width === "number" ? merged.width - 2 * Number(merged.paddingHorizontal || 0) : limit;
  if (render) {
    return <View fixed={fixed} style={style} render={(info) => drawLines(render({ pageNumber: info.pageNumber, totalPages: "totalPages" in info ? Number(info.totalPages) : 1 }), merged, width)} />;
  }
  return <View fixed={fixed} style={style}>{drawLines(text, merged, width)}</View>;
}
