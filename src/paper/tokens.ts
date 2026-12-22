import type { TemplateId } from "@/lib/types";

/**
 * Measures and colours shared by the sheet on screen and the PDF. Everything is in points of an A4 page,
 * so both agree. On screen a point is as large as the sheet is wide: see `--pt` in paper.css.
 */
export const PAGE = { width: 595.28, height: 841.89 };

export const TEXT = "#1f2937";
export const MUTED = "#6b7280";
/** The same on a tinted ground, where the lighter grey would be hard to read. */
export const QUIET = "#5b6270";
export const BORDER = "#e5e7eb";
export const HAIRLINE = "#eceef1";
export const INK: Record<TemplateId, string> = { ledger: "#2b1a30", modern: "#111827", classic: "#111827", minimal: "#111827" };

export const MARGIN: Record<TemplateId, { top: number; bottom: number; x: number }> = {
  ledger: { top: 46, bottom: 58, x: 46 },
  modern: { top: 44, bottom: 56, x: 40 },
  classic: { top: 48, bottom: 60, x: 52 },
  minimal: { top: 52, bottom: 56, x: 48 },
};

/** Table column widths. The description takes the remaining width. */
export const COLS = { qty: 44, unit: 44, price: 72, discount: 40, tax: 52, amount: 88 };

/** The payment code is a little larger than the 2 centimetres banks ask for. */
export const CODE = 78;
export const STAMP = 86;

export const STAMP_COLORS = { quiet: MUTED, good: "#1f7a4d", bad: "#b3261e" } as const;

/** The size of a word that has to fit across the stamp. */
export const stampSize = (word: string): number => Math.max(8, Math.min(18, 118 / Math.max(1, Array.from(word).length)));
