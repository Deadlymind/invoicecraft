import Decimal from "decimal.js";
import type { CurrencySettings, InvoiceDocument, NumberFormat } from "./types";

/**
 * All money math runs on arbitrary-precision decimals (never JS floats).
 * Amounts are rounded half-up to the currency precision at well-defined points:
 *   line gross, line discount, document discount, each tax amount, shipping, paid.
 * Totals are sums of already-rounded figures, so the printed numbers always add up.
 */
const D = Decimal.clone({ precision: 40, rounding: Decimal.ROUND_HALF_UP });
export type Dec = InstanceType<typeof D>;

export const ZERO = new D(0);

// Zero of every digit row people type on their own keyboards: Arabic, Persian and Urdu, Hindi, Bengali, full width.
const ZEROS = [0x0660, 0x06f0, 0x0966, 0x09e6, 0xff10];

/** Brings digits, signs and marks of other keyboards to the ones JavaScript reads. */
function plainDigits(input: string): string {
  return input
    .replace(/[\u0660-\u0669\u06f0-\u06f9\u0966-\u096f\u09e6-\u09ef\uff10-\uff19]/g, (digit) => {
      const code = digit.charCodeAt(0);
      const zero = ZEROS.find((start) => code >= start && code <= start + 9) ?? code;
      return String(code - zero);
    })
    .replace(/\u066b/g, ".") // Arabic decimal mark
    .replace(/\u066c/g, "") // Arabic thousands mark
    .replace(/[\u2212\u2013]/g, "-");
}

/**
 * Parses what people type or paste: "1,234.5", "1.234,5", "12,5", "  7 ", "1’234.50", "€ 40", "19 %".
 * Null means it cannot be read as a number.
 */
export function parseDecimal(input: string | number | null | undefined, format?: NumberFormat): Dec | null {
  if (input === null || input === undefined) return null;
  let s = plainDigits(String(input))
    .trim()
    // A currency sign or code around the amount, or a percent sign after it, comes along when pasting.
    .replace(/^[A-Z]{3}\s*(?=[-+\d.,])|(?<=\d)\s*[A-Z]{3}$/g, "")
    .replace(/[\p{Sc}%]/gu, "")
    .replace(/[\s'\u2019]/g, "");
  if (s === "") return null;
  const hasComma = s.includes(",");
  const hasDot = s.includes(".");
  // With the document's number format known, "1,200" in a 1,234.56 document (or "1.200" in a 1.234,56 one)
  // is one thousand two hundred, not 1.2.
  const grouped = (a: string, b: string) => /^[-+]?[1-9]\d{0,2}$/.test(a) && /^\d{3}$/.test(b);
  if (hasComma && hasDot) {
    // Whichever separator comes last is the decimal mark.
    if (s.lastIndexOf(",") > s.lastIndexOf(".")) s = s.replace(/\./g, "").replace(",", ".");
    else s = s.replace(/,/g, "");
  } else if (hasComma) {
    const parts = s.split(",");
    const commaGroups = format === "comma-dot" || format === "lakh-dot";
    // "1,234,567" (multiple commas) is grouping; a single comma is a decimal mark.
    s = parts.length > 2 || (commaGroups && grouped(parts[0], parts[1])) ? parts.join("") : parts.join(".");
  } else if (hasDot) {
    const parts = s.split(".");
    if (parts.length > 2 || (format === "dot-comma" && grouped(parts[0], parts[1]))) s = parts.join("");
  }
  if (!/^[-+]?(\d+\.?\d*|\.\d+)$/.test(s)) return null;
  try {
    return new D(s);
  } catch {
    return null;
  }
}

const decimalMark = (format: NumberFormat): string => (format === "dot-comma" || format === "space-comma" ? "," : ".");

/** Rewrites a typed amount so it keeps its value when the document's number format changes. */
export function reformatAmount(input: string, from: NumberFormat, to: NumberFormat): string {
  if (from === to || !/[.,]/.test(input)) return input;
  const v = parseDecimal(input, from);
  if (v === null || (decimalMark(from) === decimalMark(to) && parseDecimal(input, to)?.equals(v))) return input;
  // The digits stay the way they were typed, so 64.50 becomes 64,50. Only marks between thousands go.
  const digits = input.trim().replace(",", ".");
  return (/^\d+\.\d+$/.test(digits) && v.equals(digits) ? digits : v.toFixed()).replace(".", decimalMark(to));
}

/**
 * One more or one less of a typed number. Counting down stops at zero, but a credit that starts below it goes on.
 * Without a format, for percentages, the decimal mark stays the one that was typed.
 */
export function countOn(input: string, by: number, format?: NumberFormat): string {
  const from = parseDecimal(input, format) ?? ZERO;
  const next = from.plus(by);
  const mark = format ? decimalMark(format) : input.includes(",") ? "," : ".";
  return (next.isNegative() && !from.isNegative() ? ZERO : next).toFixed().replace(".", mark);
}

/** Nothing at all is fine: an empty field counts as zero. Letters are not. */
export function isValidDecimal(input: string, format?: NumberFormat): boolean {
  return input.trim() === "" || parseDecimal(input, format) !== null;
}

function num(input: string | null | undefined, format?: NumberFormat): Dec {
  return parseDecimal(input, format) ?? ZERO;
}

export function roundTo(value: Dec, decimals: number): Dec {
  return value.toDecimalPlaces(clampDecimals(decimals), Decimal.ROUND_HALF_UP);
}

export function clampDecimals(n: number): number {
  if (!Number.isFinite(n)) return 2;
  return Math.min(4, Math.max(0, Math.round(n)));
}

export interface LineTotals {
  id: string;
  quantity: Dec;
  unitPrice: Dec;
  gross: Dec;
  discountPercent: Dec;
  discountAmount: Dec;
  net: Dec;
}

export interface TaxLine {
  id: string;
  name: string;
  rate: Dec;
  base: Dec;
  amount: Dec;
}

export interface Totals {
  lines: LineTotals[];
  /** Sum of line gross amounts before line discounts. */
  grossTotal: Dec;
  lineDiscountTotal: Dec;
  /** Sum of line nets (after line discounts). */
  subtotal: Dec;
  documentDiscount: Dec;
  taxableAmount: Dec;
  taxes: TaxLine[];
  taxTotal: Dec;
  shipping: Dec;
  total: Dec;
  amountPaid: Dec;
  balanceDue: Dec;
}

function clampPercent(p: Dec): Dec {
  if (p.isNegative()) return ZERO;
  if (p.greaterThan(100)) return new D(100);
  return p;
}

export function computeTotals(
  doc: Pick<InvoiceDocument, "items" | "taxes" | "discount" | "shipping" | "amountPaid" | "currency">,
): Totals {
  const dp = clampDecimals(doc.currency.decimals);
  // Amounts and quantities are read in the document's number format; percentages are not (7,125% is 7.125%).
  const nf = doc.currency.numberFormat;

  const lines: LineTotals[] = doc.items.map((item) => {
    const quantity = num(item.quantity, nf);
    const unitPrice = num(item.unitPrice, nf);
    const gross = roundTo(quantity.times(unitPrice), dp);
    const discountPercent = clampPercent(num(item.discount));
    const discountAmount = roundTo(gross.times(discountPercent).dividedBy(100), dp);
    return {
      id: item.id,
      quantity,
      unitPrice,
      gross,
      discountPercent,
      discountAmount,
      net: gross.minus(discountAmount),
    };
  });

  const sum = (values: Dec[]) => values.reduce((a, b) => a.plus(b), ZERO);
  const grossTotal = sum(lines.map((l) => l.gross));
  const lineDiscountTotal = sum(lines.map((l) => l.discountAmount));
  const subtotal = sum(lines.map((l) => l.net));

  // Document-level discount, never larger than the (positive) subtotal.
  let documentDiscount = ZERO;
  const discountValue = num(doc.discount.value, doc.discount.type === "fixed" ? nf : undefined);
  if (discountValue.greaterThan(0)) {
    // A percentage also applies to a credit note (negative subtotal); a fixed amount only reduces a positive one.
    if (doc.discount.type === "percent") documentDiscount = roundTo(subtotal.times(clampPercent(discountValue)).dividedBy(100), dp);
    else if (subtotal.greaterThan(0)) documentDiscount = roundTo(Decimal.min(discountValue, subtotal) as Dec, dp);
  }
  const taxableAmount = subtotal.minus(documentDiscount);

  // The document discount is spread proportionally over every line, so each tax base shrinks by the same ratio.
  const discountFactor = subtotal.isZero() ? new D(1) : taxableAmount.dividedBy(subtotal);

  const taxes: TaxLine[] = doc.taxes.map((tax) => {
    const rate = num(tax.rate);
    const rawBase = sum(
      doc.items.map((item, i) => (item.taxIds.includes(tax.id) ? lines[i].net : ZERO)),
    );
    const base = roundTo(rawBase.times(discountFactor), dp);
    const amount = roundTo(base.times(rate).dividedBy(100), dp);
    return { id: tax.id, name: tax.name, rate, base, amount };
  });
  const usedTaxes = taxes.filter((t) => !t.base.isZero());
  const taxTotal = sum(usedTaxes.map((t) => t.amount));
  const shipping = roundTo(num(doc.shipping, nf), dp);
  const total = taxableAmount.plus(taxTotal).plus(shipping);
  const amountPaid = roundTo(num(doc.amountPaid, nf), dp);

  return {
    lines,
    grossTotal,
    lineDiscountTotal,
    subtotal,
    documentDiscount,
    taxableAmount,
    taxes: usedTaxes,
    taxTotal,
    shipping,
    total,
    amountPaid,
    balanceDue: total.minus(amountPaid),
  };
}

const SEPARATORS: Record<NumberFormat, { group: string; decimal: string }> = {
  "comma-dot": { group: ",", decimal: "." },
  "dot-comma": { group: ".", decimal: "," },
  "space-comma": { group: "\u00a0", decimal: "," },
  "apostrophe-dot": { group: "’", decimal: "." },
  "lakh-dot": { group: ",", decimal: "." },
};
/** Groups of three, or in India three and then twos: 12,34,567. */
const GROUPS: Partial<Record<NumberFormat, RegExp>> = { "lakh-dot": /\B(?=(\d{2})*\d{3}$)/g };

/** Format a plain number with grouping, e.g. quantities and percentages. */
export function formatNumber(
  value: Dec,
  format: NumberFormat,
  opts: { minDecimals?: number; maxDecimals?: number } = {},
): string {
  const { minDecimals = 0, maxDecimals = 4 } = opts;
  const { group, decimal } = SEPARATORS[format] ?? SEPARATORS["comma-dot"];
  let fixed = value.toDecimalPlaces(maxDecimals, Decimal.ROUND_HALF_UP).toFixed(maxDecimals);
  // Trim trailing zeros down to minDecimals.
  if (maxDecimals > minDecimals) {
    const [int, frac = ""] = fixed.split(".");
    let f = frac;
    while (f.length > minDecimals && f.endsWith("0")) f = f.slice(0, -1);
    fixed = f ? `${int}.${f}` : int;
  }
  const negative = fixed.startsWith("-");
  if (negative) fixed = fixed.slice(1);
  const [intPart, fracPart] = fixed.split(".");
  const grouped = intPart.replace(GROUPS[format] ?? /\B(?=(\d{3})+(?!\d))/g, group);
  const out = fracPart ? `${grouped}${decimal}${fracPart}` : grouped;
  return negative && /[1-9]/.test(out) ? `-${out}` : out;
}

/** The sign keeps its distance with a space that never breaks across two lines. */
const GAP = "\u00a0";

function amountText(value: Dec, currency: CurrencySettings, minDecimals: number, maxDecimals: number, showSymbol: boolean): string {
  const body = formatNumber(value.abs(), currency.numberFormat, { minDecimals, maxDecimals });
  const negative = value.isNegative() && /[1-9]/.test(body);
  const symbol = showSymbol ? currency.symbol || currency.code : "";
  let out = body;
  // "CHF 12.00" but "€12.00": a sign made of letters stands apart.
  if (symbol) out = currency.symbolPosition === "after" ? `${body}${GAP}${symbol}` : `${symbol}${/[A-Za-z]$/.test(symbol) ? GAP : ""}${body}`;
  return negative ? `-${out}` : out;
}

export function formatMoney(value: Dec, currency: CurrencySettings, { showSymbol = true } = {}): string {
  const dp = clampDecimals(currency.decimals);
  return amountText(value, currency, dp, dp, showSymbol);
}

/** Unit prices keep extra precision if the user typed it (e.g. 0.125 per unit). */
export function formatUnitPrice(value: Dec, currency: CurrencySettings, { showSymbol = true } = {}): string {
  const dp = clampDecimals(currency.decimals);
  return amountText(value, currency, dp, Math.max(dp, Math.min(6, value.decimalPlaces())), showSymbol);
}

export function formatPercent(value: Dec, format: NumberFormat): string {
  return `${formatNumber(value, format, { minDecimals: 0, maxDecimals: 3 })}%`;
}
