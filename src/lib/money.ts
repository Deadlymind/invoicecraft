import Decimal from "decimal.js";
import { toLatin } from "./digits";
import type { CurrencySettings, DocumentStatus, InvoiceDocument, NumberFormat } from "./types";

/**
 * All money math runs on arbitrary-precision decimals (never JS floats).
 * Amounts are rounded half-up to the currency precision at well-defined points:
 *   line gross, line discount, document discount, each tax amount, shipping, paid.
 * Totals are sums of already-rounded figures, so the printed numbers always add up.
 */
const D = Decimal.clone({ precision: 40, rounding: Decimal.ROUND_HALF_UP });
export type Dec = InstanceType<typeof D>;

export const ZERO = new D(0);
/** A number that is written with a point and no other marks. */
export const exactly = (text: string): Dec => new D(text);

/** What people write around a number goes, and what other keyboards write becomes what is read here. */
function bare(input: string): string {
  return (
    toLatin(input)
      .replace(/\u060c/g, ",") // Arabic comma
      .replace(/[\u2212\u2013]/g, "-")
      .trim()
      // A currency sign or code around the amount, or a percent sign after it, comes along when pasting.
      .replace(/^[A-Z]{3}\s*(?=[-+\d.,])|(?<=\d)\s*[A-Z]{3}$/g, "")
      .replace(/[\p{Sc}%\u066a]/gu, "")
      .trim()
      .replace(/^([-+])\s+/, "$1")
  );
}

/** The ways to write a number that leave no doubt: 1234,5 and 1 234,50 and 1’234.50, 1.234,50, 1,234.50 and 12,34,567.00. */
const REGULAR = [
  /^[-+]?(\d+[.,]?\d*|[.,]\d+)$/,
  /^[-+]?\d{1,3}([\s'\u2019]\d{3})+([.,]\d*)?$/,
  /^[-+]?\d{1,3}(\.\d{3})+(,\d*)?$/,
  /^[-+]?\d{1,3}(,\d{3})+(\.\d*)?$/,
  /^[-+]?\d{1,2}(,\d{2})+,\d{3}(\.\d*)?$/,
];

export interface ReadNumber {
  value: Dec;
  /** False when a mark stands where none belongs, as in "1,234,56". It still counts, as 123456, but somebody should look. */
  clear: boolean;
}

/**
 * Reads what people type or paste: "1,234.5", "1.234,5", "12,5", "  7 ", "1’234.50", "€ 40", "19 %".
 * Null means it cannot be read as a number.
 */
export function readDecimal(input: string | number | null | undefined, format?: NumberFormat): ReadNumber | null {
  if (input === null || input === undefined) return null;
  let text = bare(String(input));
  if (text === "") return null;
  // An Arabic keyboard has marks of its own, and they say which one is which.
  if (/[\u066b\u066c]/.test(text)) {
    text = text.replace(/[.,\u066c]/g, ",").replace(/\u066b/g, ".");
    format = "comma-dot";
  }
  let s = text.replace(/[\s'\u2019]/g, "");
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
  return { value: new D(s), clear: REGULAR.some((writing) => writing.test(text)) };
}

export const parseDecimal = (input: string | number | null | undefined, format?: NumberFormat): Dec | null => readDecimal(input, format)?.value ?? null;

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

/** A number the way somebody would type it into a document of this format. */
export const typedDecimal = (value: Dec, format: NumberFormat): string => value.toFixed().replace(".", decimalMark(format));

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

/** Nothing at all is fine: an empty field counts as zero. Letters are not, and neither are marks that leave a doubt. */
export function isValidDecimal(input: string, format?: NumberFormat): boolean {
  return input.trim() === "" || readDecimal(input, format)?.clear === true;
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
  /** What it was charged on: the shares of all lines with this tax. */
  base: Dec;
  amount: Dec;
}

/** Lines that are taxed alike. */
export interface Share {
  taxIds: string[];
  net: Dec;
  /** After the document discount. All shares together are the taxable amount, to the cent. */
  base: Dec;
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
  shares: Share[];
  taxes: TaxLine[];
  taxTotal: Dec;
  shipping: Dec;
  total: Dec;
  amountPaid: Dec;
  balanceDue: Dec;
}

const sum = (values: readonly Dec[]): Dec => values.reduce((a, b) => a.plus(b), ZERO);

/**
 * Spreads the document discount over the shares. Each is rounded, so together they can be a cent off. That cent goes
 * where no tax is charged on it, or to the largest share whose tax stays the same.
 */
function discounted(shares: Share[], taxable: Dec, factor: Dec, cent: Dec, fits: (shares: Share[]) => boolean): Share[] {
  let next = shares.map((share) => ({ ...share, base: roundTo(share.net.times(factor), cent.decimalPlaces()) }));
  const order = shares.map((_, i) => i).sort((a, b) => Number(shares[a].taxIds.length > 0) - Number(shares[b].taxIds.length > 0) || shares[b].net.abs().comparedTo(shares[a].net.abs()));
  for (let i = 0; i < shares.length; i += 1) {
    const rest = taxable.minus(sum(next.map(({ base }) => base)));
    if (rest.isZero()) break;
    const step = rest.isNegative() ? cent.negated() : cent;
    const tries = order.map((at) => next.map((share, j) => (j === at ? { ...share, base: share.base.plus(step) } : share)));
    next = tries.find(fits) ?? tries[0];
  }
  return next;
}

function clampPercent(p: Dec): Dec {
  if (p.isNegative()) return ZERO;
  if (p.greaterThan(100)) return new D(100);
  return p;
}

export function computeTotals(
  doc: Pick<InvoiceDocument, "items" | "taxes" | "discount" | "shipping" | "amountPaid" | "currency"> & { status?: DocumentStatus },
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

  // Two rates are printed with what they were charged on, and those amounts have to add up, too.
  const alike = new Map<string, Share>();
  doc.items.forEach((item, i) => {
    const taxIds = doc.taxes.filter(({ id }) => item.taxIds.includes(id)).map(({ id }) => id);
    const key = JSON.stringify(taxIds);
    alike.set(key, { taxIds, net: (alike.get(key)?.net ?? ZERO).plus(lines[i].net), base: ZERO });
  });
  const baseOf = (id: string, among: readonly Share[]) => sum(among.filter(({ taxIds }) => taxIds.includes(id)).map(({ base }) => base));
  const fits = (among: readonly Share[]) => taxes.every(({ id, rate, amount }) => roundTo(baseOf(id, among).times(rate).dividedBy(100), dp).equals(amount));
  const shares = discounted([...alike.values()], taxableAmount, discountFactor, new D(10).pow(-dp), fits);
  const usedTaxes = taxes.filter((t) => !t.base.isZero()).map((tax) => ({ ...tax, base: baseOf(tax.id, shares) }));
  const taxTotal = sum(usedTaxes.map((t) => t.amount));
  const shipping = roundTo(num(doc.shipping, nf), dp);
  const total = taxableAmount.plus(taxTotal).plus(shipping);
  const typed = roundTo(num(doc.amountPaid, nf), dp);
  // "Paid" means that all of it came in, unless more did. A credit note is settled once it has been paid out.
  const short = total.isNegative() ? typed.greaterThan(total) : typed.lessThan(total);
  const amountPaid = doc.status === "paid" && short ? total : typed;

  return {
    lines,
    grossTotal,
    lineDiscountTotal,
    subtotal,
    documentDiscount,
    taxableAmount,
    shares,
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

/** Nobody types more digits behind the mark than this. */
const MOST_DECIMALS = 10;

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
  return amountText(value, currency, dp, Math.max(dp, Math.min(MOST_DECIMALS, value.decimalPlaces())), showSymbol);
}

/** Quantities and percentages are shown the way they count, so nobody wonders why the line comes to something else. */
export const formatQuantity = (value: Dec, format: NumberFormat): string => formatNumber(value, format, { maxDecimals: MOST_DECIMALS });

/** Most languages write 23%, some 23 %, and Turkish %23. */
const PERCENT: Readonly<Record<string, string>> = { de: `#${GAP}%`, es: `#${GAP}%`, fr: `#${GAP}%`, ru: `#${GAP}%`, tr: "%#" };
export const formatPercent = (value: Dec, format: NumberFormat, lang = "en"): string => (PERCENT[lang] ?? "#%").replace("#", formatQuantity(value, format));
