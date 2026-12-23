import type { DocView } from "@/lib/view-model";
import { COLS, MARGIN, PAGE } from "./tokens";

/** Letters that take a whole square, such as those of Chinese, Japanese and Korean. */
const SQUARE = /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe4f\uff01-\uff60\uffe0-\uffe6]/;

/**
 * About how wide a text is, in parts of its size, and rather too wide than too narrow. It asks no font,
 * so the sheet on screen and the PDF come to the same result.
 */
export function breadth(text: string): number {
  let sum = 0;
  for (const letter of text) {
    if (/\p{M}/u.test(letter)) continue;
    else if (/[\d\p{Sc}]/u.test(letter)) sum += 0.68;
    else if (/[\s.,:;'’|!()[\]/-]/.test(letter)) sum += 0.34;
    else if (SQUARE.test(letter)) sum += 1.05;
    else if (/[mwMW%@—]/.test(letter)) sum += 0.95;
    else sum += /\p{Lu}/u.test(letter) ? 0.72 : 0.58;
  }
  return sum;
}

/** Whether price and amount need more than half of the screen of a phone each, before they get too small to read. */
export const isLongLine = (price: string, amount: string): boolean => breadth(price) > 5.3 || breadth(amount) > 5.8;

/** How wide the widest of some texts is, in parts of its size. */
export const widest = (texts: string[]): number => texts.reduce((most, text) => Math.max(most, breadth(text)), 0);

/** The largest size, up to the usual one, at which a sum stays on one line. */
export const fitted = (usual: number, text: string, room: number): number => (text ? Math.min(usual, room / breadth(text)) : usual);
/** The same for a date or a reference number, which may break at a space. Very long ones break anywhere before they become unreadable. */
export const fittedWords = (usual: number, text: string, room: number): number => Math.max(6.5, Math.min(...text.split(" ").map((word) => fitted(usual, word, room))));

/** About how many lines a text takes at a size in a room, both in points. */
const linesOf = (text: string, size: number, room: number): number => text.split("\n").reduce((sum, line) => sum + Math.max(1, Math.ceil((breadth(line) * size) / room)), 0);
/**
 * Whether a block with this text may be split between two pages. Otherwise it moves to the next one in one piece,
 * and one that is higher than a whole page would lose everything below the edge.
 */
export const goesOn = (text: string, size: number, room: number): boolean => linesOf(text, size, room) > 45;
/** Whether payment and notes stand below each other in full width, because one of them is too long for a column. */
export const isStacked = ({ notes, paymentInstructions }: DocView): boolean => goesOn(notes, 8.5, 200) || goesOn(paymentInstructions, 8.5, 200);

/** The space beside the text of a cell, on both sides together. */
const PAD = 12;
/** What the description keeps, however large the amounts are. */
const WORDS = 130;

export interface Columns {
  qty: number;
  unit: number;
  price: number;
  discount: number;
  tax: number;
  amount: number;
  /** The size of the print in the columns, and of their heads. */
  size: number;
  head: number;
}

/**
 * The widths of the table. A column grows with the longest amount or word in it, so that nothing is cut or
 * broken in the middle. When all of them together would leave no room for the description, the print shrinks.
 */
export function columnsOf({ template, columns, copy, items, summary }: DocView): Columns {
  const ledger = template === "ledger";
  const need = (least: number, head: string, texts: string[], most = Infinity) => Math.max(least - PAD, 8 * widest(head.split(" ")), Math.min(most, 9 * widest(texts)));
  const qty = need(COLS.qty, copy.quantity, items.map((item) => item.quantity));
  const unit = columns.unit ? need(COLS.unit, copy.unit, items.flatMap((item) => item.unit.split(/\s+/)), 84) : 0;
  const price = need(COLS.price, copy.price, items.map((item) => (ledger ? item.plainPrice : item.unitPrice)));
  const discount = columns.discount ? need(COLS.discount, copy.discount, items.map((item) => item.discount)) : 0;
  const tax = columns.tax ? need(COLS.tax, copy.tax, items.flatMap((item) => item.tax.split(" "))) : 0;
  const amount = need(COLS.amount, ledger ? copy.amountIn : copy.amount, ledger ? [...items.map((item) => item.plainAmount), ...summary.map((row) => row.plain)] : items.map((item) => item.amount));
  const all = [qty, unit, price, discount, tax, amount].filter(Boolean);
  const room = PAGE.width - 2 * MARGIN[template].x - WORDS - PAD * all.length;
  const share = Math.min(1, room / all.reduce((sum, width) => sum + width, 0));
  const wide = (width: number) => (width ? width * share + PAD : 0);
  return { qty: wide(qty), unit: wide(unit), price: wide(price), discount: wide(discount), tax: wide(tax), amount: wide(amount), size: 9 * share, head: 8 * share };
}

/** How wide the block of sums under the table is. */
export const sumsWidth = (template: DocView["template"], { amount }: Columns): number => (template === "ledger" ? Math.max(250, amount + 104) : 236);
/** The room for a sum beside its label. */
export const besideLabel = (width: number, label: string, size: number): number => width - PAD - 12 - Math.min(96, breadth(label) * size);
