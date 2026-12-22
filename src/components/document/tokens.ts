/**
 * Shared design tokens for the HTML preview and the PDF output.
 * All sizes are in points (pt) so the on-screen preview and the A4 PDF match.
 */
export const INK = "#111827";
export const TEXT = "#1f2937";
export const MUTED = "#6b7280";
export const SUBTLE = "#9ca3af";
export const BORDER = "#e5e7eb";
export const HAIRLINE = "#f0f1f3";

export const PAGE = { width: 595.28, height: 841.89 };

export const MARGIN = {
  modern: { top: 44, bottom: 56, x: 40 },
  classic: { top: 48, bottom: 60, x: 52 },
  minimal: { top: 52, bottom: 56, x: 48 },
} as const;

/** Table column widths in pt; description takes the remaining width. */
export const COLS = { qty: 42, unit: 42, price: 72, discount: 40, tax: 52, amount: 84 };

export const FONT_SANS = "IBM Plex Sans";
export const FONT_SERIF = "IBM Plex Serif";
