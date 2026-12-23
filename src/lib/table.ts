import { currencyBeside, findCurrency } from "./currencies";
import { toLatin } from "./digits";
import { type Meaning, type Role, isUnit, meaningOf, namesSum } from "./headings";
import { type Dec, ZERO, exactly, roundTo } from "./money";
import type { NumberFormat } from "./types";

/**
 * Reads a table that is to become the lines of an invoice: a CSV file, cells copied from a spreadsheet, or what
 * another app sends. The headings say what a column holds. Where there are none, the numbers do.
 */

export interface TableLine {
  description: string;
  details: string;
  quantity: Dec;
  unit: string;
  /** Null when the table does not say it. */
  price: Dec | null;
  /** In percent. */
  discount: Dec | null;
  /** In percent. Null when the table does not say it. */
  tax: Dec | null;
}

export interface TableRows {
  lines: TableLine[];
  /** Rows that were left out: sums and taxes, rows without a number, and those beyond the most that are taken. */
  sums: number;
  blank: number;
  over: number;
  /** Lines whose total is not their quantity times their price. */
  odd: number;
  /** The amounts include tax. */
  gross: boolean;
  /** The tax is written as amounts, not as percent, and was not taken. */
  taxAmounts: boolean;
  /** What the table calls the tax. */
  taxName: string;
  /** The currencies that the table names, by their codes. Without any, what stands beside its amounts, such as "€". */
  currencies: string[];
  /** Whether the headings said what is what. Otherwise the numbers had to. */
  told: boolean;
}

/** So many lines fit into a document that can still be worked on. */
export const MOST_LINES = 500;

type Mark = "." | ",";
const MARKS = ["\t", ";", ",", "|"] as const;

function cellsOf(text: string, mark: string, quotes = true): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const next = () => {
    // Apps write an apostrophe before a text that a spreadsheet could take for a formula.
    row.push(cell.trim().replace(/^'(?=[=+\-@])/, ""));
    cell = "";
  };
  for (let i = 0; i < text.length; i += 1) {
    const letter = text[i];
    if (quoted) {
      if (letter !== '"') cell += letter;
      else if (text[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else quoted = false;
    } else if (quotes && letter === '"' && !cell.trim()) {
      quoted = true;
      cell = "";
    } else if (letter === mark) next();
    else if (letter === "\n" || letter === "\r") {
      if (letter === "\r" && text[i + 1] === "\n") i += 1;
      next();
      rows.push(row);
      row = [];
    } else cell += letter;
  }
  // A quote that never ends was no quote but inches.
  if (quoted) return cellsOf(text, mark, false);
  next();
  rows.push(row);
  return rows.filter((cells) => cells.some(Boolean));
}

/** What stands between the cells: the mark that cuts most of the first rows into the same number of them. */
function markOf(text: string): string {
  const start = text.slice(0, 20_000);
  const piece = start.length < text.length ? start.slice(0, start.lastIndexOf("\n") + 1) || start : start;
  let best = { mark: ",", score: 0 };
  for (const mark of MARKS) {
    const widths = new Map<number, number>();
    for (const { length } of cellsOf(piece, mark)) if (length > 1) widths.set(length, (widths.get(length) ?? 0) + 1);
    const score = Math.max(0, ...widths.values());
    if (score > best.score) best = { mark, score };
  }
  return best.mark;
}

interface Amount {
  digits: string;
  negative: boolean;
  /** The letters behind the number, such as "h" or "%". */
  after: string;
}

/** The only number of a cell, with a sign, a currency or a unit around it. A date holds more than one. */
function amountIn(cell: string, letters = 14): Amount | null {
  const text = toLatin(cell).replace(/[\u2212\u2013]/g, "-").trim();
  const found = /^(\D*?)([.,]?\d(?:[\d.,'\u2019\s\u066b\u066c]*\d)?)(\D*)$/.exec(text);
  if (!found) return null;
  const [, before, digits, after] = found;
  // "INV-42" is a name, and a sentence with a number in it is no amount either.
  if (/\p{L}-$/u.test(before) || (before + after).replace(/\P{L}/gu, "").length > letters) return null;
  // "40,-" has no cents, and "40-" is how some programs write minus 40.
  return { digits, negative: before.includes("-") || (before.includes("(") && after.includes(")")) || /^\s*-/.test(after), after: after.trim() };
}

/** Which mark stands before the decimals, as far as this number tells. "1.234" does not. */
function markIn({ digits }: Amount): Mark | null {
  const marks = digits.replace(/[^.,]/g, "");
  if (!marks || /[\u066b\u066c]/.test(digits)) return null;
  const last = marks[marks.length - 1] as Mark;
  if (new Set(marks).size > 1) return last;
  if (marks.length > 1) return last === "." ? "," : ".";
  return /^[1-9]\d{0,2}[.,]\d{3}$/.test(digits) ? null : last;
}

function read({ digits, negative }: Amount, mark: Mark): Dec | null {
  if (/[\s'\u2019]/.test(digits) && !/^\d{1,3}([\s'\u2019]\d{3})+([.,\u066b]\d+)?$/.test(digits)) return null;
  let text = digits.replace(/[\s'\u2019]/g, "");
  if (/[\u066b\u066c]/.test(text)) {
    text = text.replace(/[.,\u066c]/g, ",").replace(/\u066b/g, ".");
    mark = ".";
  }
  const [whole, part = "", ...more] = text.split(mark);
  const groups = whole.split(mark === "." ? "," : ".");
  const regular = groups.length === 1 || (/^\d{1,3}$/.test(groups[0]) && groups[groups.length - 1].length === 3 && groups.slice(1, -1).every((group) => /^\d{2,3}$/.test(group)));
  if (more.length || !regular || !/^\d*$/.test(part)) return null;
  const value = exactly(`${groups.join("") || "0"}.${part || "0"}`);
  return negative ? value.negated() : value;
}

/** "1:30", "01:30:00", "1 h 30 min" and "45 min" in hours. */
function hoursIn(cell: string): Dec | null {
  const text = toLatin(cell).trim();
  const clock = /^(\d+)\s*(?::|h\w*\.?\s*|std\.?\s*)([0-5]?\d)\s*(?:m\w*\.?)?(?::([0-5]\d))?$/i.exec(text);
  const minutes = clock ? null : /^(\d+)\s*m(?:in\w*)?\.?$/i.exec(text);
  if (!clock && !minutes) return null;
  const seconds = clock ? Number(clock[1]) * 3600 + Number(clock[2]) * 60 + Number(clock[3] ?? 0) : Number(minutes?.[1]) * 60;
  return exactly(String(seconds)).dividedBy(3600).toDecimalPlaces(4);
}

/** The price that gives the total again, with no more decimals than that takes. */
export function priceFrom(total: Dec, quantity: Dec): Dec {
  const exact = total.dividedBy(quantity);
  const places = Math.max(2, total.decimalPlaces());
  for (let decimals = 2; decimals < 10; decimals += 1) {
    const price = exact.toDecimalPlaces(decimals);
    if (roundTo(price.times(quantity), places).equals(total)) return price;
  }
  return exact.toDecimalPlaces(10);
}

type Columns = Partial<Record<Role | "taxAmount", number>>;
interface Plan {
  columns: Columns;
  /** Columns that name a line, the best one first. Where the first is empty, the next one does. */
  names: number[];
  gross: boolean;
  /** How sure the heading of the quantity is. */
  sure: number;
}

/** The columns of a row of headings, or null when it is none. */
function planOf(headings: readonly string[]): Plan | null {
  const best: Partial<Record<Role | "taxAmount", Meaning & { at: number }>> = {};
  const names: (Meaning & { at: number })[] = [];
  const weight = ({ sure, gross }: Meaning) => sure - (gross ? 0.5 : 0);
  headings.forEach((heading, at) => {
    const meaning = meaningOf(heading);
    if (!meaning) return;
    if (meaning.role === "title" || meaning.role === "text") names.push({ ...meaning, at });
    const now = best[meaning.role];
    if (!now || weight(meaning) > weight(now) || (weight(meaning) === weight(now) && meaning.order < now.order)) best[meaning.role] = { ...meaning, at };
  });
  // "Item, Amount, Price, Total": with a total beside it, the amount is a quantity.
  const amount = headings.findIndex((heading) => /^amount$/i.test(heading.trim()));
  const total = headings.findIndex((heading) => /\btotal\b/i.test(heading));
  if (amount >= 0 && total >= 0 && best.price && !best.quantity && !best.time) {
    best.quantity = { role: "quantity", sure: 3, order: 0, gross: false, at: amount };
    if (best.total?.at === amount) best.total = { role: "total", sure: 2, order: 0, gross: Boolean(meaningOf(headings[total])?.gross), at: total };
  }
  // Of a number of things and a number of hours, the one that is said more clearly counts: "Hours" before "Event count".
  const sure = Math.max(best.quantity?.sure ?? 0, best.time?.sure ?? 0);
  if (best.quantity && best.time) delete best[best.time.sure > best.quantity.sure ? "quantity" : "time"];
  const columns = Object.fromEntries(Object.entries(best).map(([role, { at }]) => [role, at])) as Columns;
  names.sort((a, b) => (a.role === b.role ? weight(b) - weight(a) || a.order - b.order : a.role === "title" ? -1 : 1));
  const amounts = best.price ?? best.total;
  return { columns, names: names.map(({ at }) => at), gross: Boolean(amounts?.gross), sure };
}

const counted = ({ columns }: Plan): boolean => columns.price !== undefined || columns.total !== undefined || columns.quantity !== undefined || columns.time !== undefined;

/** The most frequent answer of all cells that give one. */
function decided(cells: readonly string[], otherwise: Mark): Mark {
  const votes = { ".": 0, ",": 0 };
  for (const cell of cells) {
    const amount = amountIn(cell);
    const mark = amount && markIn(amount);
    if (mark) votes[mark] += 1;
  }
  return votes["."] === votes[","] ? otherwise : votes["."] > votes[","] ? "." : ",";
}

/**
 * Finds the numbers of a table whose headings say nothing. Quantity times price is the total, and otherwise the
 * quantity stands before the price. Under unknown headings only columns that look like money count.
 */
function guess(rows: readonly string[][], headed: boolean, otherwise: Mark): Columns {
  const width = Math.max(...rows.map(({ length }) => length));
  const mark = decided(rows.flat(), otherwise);
  const numbers = Array.from({ length: width }, (_, at) => rows.map((row) => { const amount = amountIn(row[at] ?? "", 5); return amount && read(amount, mark); }));
  let columns = numbers.flatMap((values, at) => {
    const filled = rows.filter((row) => row[at]).length;
    return filled > 0 && values.filter((value) => value !== null).length >= filled * 0.8 ? [at] : [];
  });
  // 1, 2, 3 down the side only counts the rows.
  if (columns.length > 2 && rows.length > 1 && numbers[columns[0]].every((value, i) => value?.equals(i + 1))) columns = columns.slice(1);
  const fits = (a: number, b: number, c: number) => {
    const full = rows.flatMap((_, i) => { const [x, y, z] = [numbers[a][i], numbers[b][i], numbers[c][i]]; return x && y && z ? [[x, y, z]] : []; });
    return full.length > 0 && full.some(([, , z]) => !z.isZero()) && full.every(([x, y, z]) => roundTo(x.times(y), 2).equals(roundTo(z, 2)));
  };
  for (const [i, a] of columns.entries()) for (const [j, b] of columns.entries()) for (const c of columns.slice(j + 1)) if (j > i && fits(a, b, c)) return { quantity: a, price: b, total: c };
  if (headed) {
    const money = columns.filter((at) => rows.some((row) => /\p{Sc}|\d[.,]\d{2}(?!\d)/u.test(toLatin(row[at] ?? ""))));
    return money.length ? { price: money[0] } : {};
  }
  return columns.length > 1 ? { quantity: columns[0], price: columns[1] } : columns.length ? { price: columns[0] } : {};
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Reads the rows of a table. Null when there is no quantity, price or total in it. `format` is the way the
 * document writes numbers, for the few that could be read in two ways. `day` writes a date for the reader.
 */
export function readTable(source: string, format: NumberFormat, day: (iso: string) => string = (iso) => iso): TableRows | null {
  let text = source.replace(/^\ufeff/, "");
  // Excel is told in this way what stands between the cells.
  const told = /^sep=(.)\r?\n/i.exec(text);
  if (told) text = text.slice(told[0].length);
  const between = told?.[1] ?? markOf(text);
  const rows = cellsOf(text, between);
  if (!rows.length) return null;
  const own: Mark = format === "dot-comma" || format === "space-comma" ? "," : ".";
  // A file with commas between its cells writes 1.5, and one with semicolons 1,5.
  const usual: Mark = between === "," ? "." : between === ";" ? "," : own;

  // A name of the table may stand above the headings.
  const heads = rows.slice(0, 10).map(planOf);
  const first = heads.findIndex((plan) => plan !== null && counted(plan) && Object.keys(plan.columns).length > 1);
  let plan = first >= 0 ? heads[first] : null;
  let data = rows.slice(first + 1);
  let headings = first >= 0 ? rows[first] : [];
  if (!plan) {
    const headed = rows.length > 1 && rows[0].every((cell) => amountIn(cell) === null) && rows.slice(1).some((row) => row.some((cell) => amountIn(cell) !== null));
    headings = headed ? rows[0] : [];
    data = headed ? rows.slice(1) : rows;
    const said = headed ? heads[0] : null;
    plan = { columns: { ...said?.columns, ...guess(data, headed, usual) }, names: said?.names ?? [], gross: false, sure: 3 };
  }
  const { columns } = plan;
  // Hours that nobody put a price on are fine to bill. A number that only might be a quantity is not.
  if (!counted(plan) || (columns.price === undefined && columns.total === undefined && plan.sure < 3)) return null;

  const cell = (row: readonly string[], role: Role | "taxAmount"): string => (columns[role] === undefined ? "" : (row[columns[role]] ?? ""));
  const roles = ["quantity", "time", "price", "total", "tax", "discount"] as const;
  const mark = decided(data.flatMap((row) => roles.map((role) => cell(row, role))), usual);
  const number = (text: string): Dec | null => {
    const amount = amountIn(text);
    return amount && read(amount, mark);
  };
  const lettered = (at: number) => data.some((row) => /\p{L}/u.test(row[at] ?? ""));
  let names = plan.names.filter(lettered);
  if (!names.length) {
    // Without a heading for it, the column with the longest texts names the lines.
    const taken = new Set(Object.values(columns));
    const length = (at: number) => data.reduce((sum, row) => sum + (/\p{L}/u.test(row[at] ?? "") ? row[at].length : 0), 0);
    names = Array.from({ length: Math.max(0, ...data.map((row) => row.length)) }, (_, at) => at)
      .filter((at) => !taken.has(at) && length(at) > 0)
      .sort((a, b) => length(b) - length(a))
      .slice(0, 1);
  }
  const details = names.length > 1 ? plan.names.find((at) => at !== names[0] && meaningOf(headings[at] ?? "")?.role === "text") : undefined;
  const timed = columns.time !== undefined;
  const hourly = timed ? headings[columns.time as number].replace(/[([{].*?[)\]}]/g, "").trim() : "";
  const unitOfAll = !isUnit(hourly) ? "" : /^(hours?|hrs|days)$/i.test(hourly) ? hourly.toLowerCase() : hourly;

  // "Item, Amount, Price": what is a whole number and less than the price is how many, not how much.
  if (columns.price !== undefined && columns.total !== undefined && columns.quantity === undefined && !timed) {
    const both = data.flatMap((row) => { const [price, total] = [number(cell(row, "price")), number(cell(row, "total"))]; return price && total ? [{ price, total }] : []; });
    if (both.length && both.every(({ price, total }) => total.isInteger() && total.abs().lessThan(price.abs()))) {
      columns.quantity = columns.total;
      delete columns.total;
    }
  }

  const sorted = { lines: [] as Draft[], sums: 0, blank: 0, over: 0 };
  let running = ZERO;
  for (const row of data) {
    const description = names.map((at) => row[at] ?? "").find(Boolean) ?? "";
    const counts = timed ? cell(row, "time") : cell(row, "quantity");
    const clock = timed ? hoursIn(counts) : null;
    let quantity = clock ?? number(counts);
    let price = number(cell(row, "price").replace(/\s*\/\s*\p{L}+\.?$/u, ""));
    const total = number(cell(row, "total"));
    if (namesSum(description, price !== null && quantity !== null) || (!description && !quantity && !price && total && !running.isZero() && total.equals(running))) {
      sorted.sums += 1;
      continue;
    }
    if (!quantity && !price && !total) {
      sorted.blank += 1;
      continue;
    }
    if (total) running = running.plus(total);
    if (sorted.lines.length >= MOST_LINES) {
      sorted.over += 1;
      continue;
    }
    const percent = columns.discount !== undefined && (/%/.test(headings[columns.discount] ?? "") || /%/.test(cell(row, "discount"))) ? number(cell(row, "discount")) : null;
    const kept = percent ? exactly("100").minus(percent).dividedBy(100) : exactly("1");
    if (!price && total) {
      // What the client pays is the total. The price follows from it.
      if (!quantity || quantity.isZero()) quantity = exactly("1");
      price = priceFrom(kept.isZero() ? total : total.dividedBy(kept), quantity);
    } else if (price && !quantity) {
      const times = total && !price.isZero() ? total.dividedBy(price.times(kept.isZero() ? 1 : kept)) : exactly("1");
      quantity = times.decimalPlaces() <= 4 ? times : exactly("1");
      if (times.decimalPlaces() > 4) price = total;
    }
    const when = cell(row, "date");
    const unit = cell(row, "unit") || unitOfAll || (!clock && /^\p{L}[\p{L}.]*$/u.test(amountIn(counts)?.after ?? "") ? (amountIn(counts)?.after ?? "") : "");
    sorted.lines.push({
      description,
      details: (details === undefined ? "" : (row[details] ?? "")) || (when && when !== description ? (DAY.test(when) ? day(when) : when) : ""),
      quantity: quantity ?? exactly("1"),
      unit,
      price,
      discount: percent && !percent.isZero() ? percent : null,
      tax: columns.tax === undefined ? null : number(cell(row, "tax")),
      net: price ? (quantity ?? exactly("1")).times(price).times(kept) : null,
      total,
      extra: number(cell(row, "taxAmount")),
    });
  }
  if (!sorted.lines.length) return null;

  const { taxAmounts, lines, odd } = taxesOf(sorted.lines, columns.tax === undefined ? "" : (headings[columns.tax] ?? ""), columns.tax !== undefined && data.some((row) => /%/.test(cell(row, "tax"))));
  const codes = new Set([...(columns.currency === undefined ? [] : data.map((row) => cell(row, "currency"))), ...headings.flatMap((heading) => heading.match(/\b[A-Z]{3}\b/g) ?? [])].filter((code) => findCurrency(code)));
  const pieces = (text: string) => text.split(/[\d\s.,'\u2019()[\]+\-\u2212/:]+/);
  // Under a heading, "Ft" is a length.
  const signs = [...headings.flatMap(pieces).filter((piece) => /\p{Sc}/u.test(piece)), ...data.flatMap((row) => [...pieces(cell(row, "price")), ...pieces(cell(row, "total"))])].filter((piece) => currencyBeside(piece));
  return {
    lines,
    sums: sorted.sums,
    blank: sorted.blank,
    over: sorted.over,
    odd,
    gross: plan.gross,
    taxAmounts: taxAmounts || (columns.tax === undefined && columns.taxAmount !== undefined && data.some((row) => number(cell(row, "taxAmount"))?.isZero() === false)),
    taxName: columns.tax === undefined ? "" : (headings[columns.tax] ?? "").replace(/[([{].*?[)\]}]|%/g, " ").replace(/\b(rate|percent|in)\b/gi, " ").replace(/\s+/g, " ").trim(),
    currencies: [...(codes.size ? codes : new Set(signs))],
    told: first >= 0,
  };
}

/** A line with what the table says about its amount. */
interface Draft extends TableLine {
  net: Dec | null;
  total: Dec | null;
  /** The tax as an amount, from a column that says so. */
  extra: Dec | null;
}

/** Brings the taxes to percent. A column of taxes without a percent sign may just as well hold amounts, and those are left out. */
function taxesOf(lines: readonly Draft[], heading: string, signed: boolean): { taxAmounts: boolean; lines: TableLine[]; odd: number } {
  const taxed = lines.flatMap(({ tax, net }) => (tax && !tax.isZero() ? [{ tax, net }] : []));
  const said = signed || /%/.test(heading) || /\b(rate|percent)\b|satz$|taux|al[ií]quota|税率|thuế suất/i.test(heading);
  const share = ({ tax, net }: (typeof taxed)[number]) => (net && !net.isZero() ? tax.dividedBy(net).times(100) : null);
  // 3.80 on 20.00 and 9.50 on 50.00 are both 19 percent, so these are amounts.
  const asAmounts = !said && (taxed.some(({ tax }) => tax.greaterThan(35)) || (new Set(taxed.map(({ tax }) => tax.toFixed())).size > 1 || taxed.some(({ tax }) => !tax.isInteger()) ? taxed.length > 0 && taxed.every((one) => { const percent = share(one); return percent !== null && percent.lessThan(35) && percent.minus(roundTo(percent, 0)).abs().lessThan("0.1") && !percent.equals(one.tax); }) : false));
  const fractions = !signed && taxed.length > 0 && taxed.every(({ tax }) => tax.lessThan(1));
  const percentOf = (tax: Dec | null) => (asAmounts || tax === null ? null : fractions ? tax.times(100) : tax);
  // A total may stand there without the tax or with it. When it is neither, somebody should look.
  const odd = lines.filter(({ net, total, tax, extra }) => {
    if (!net || !total) return false;
    const taxes = [ZERO, extra, asAmounts ? tax : null, net.times(percentOf(tax) ?? ZERO).dividedBy(100)];
    return !taxes.some((one) => one && net.plus(one).minus(total).abs().lessThan(total.isInteger() ? "0.5" : "0.011"));
  }).length;
  return { taxAmounts: asAmounts, odd, lines: lines.map(({ net: _net, total: _total, extra: _extra, ...line }) => ({ ...line, tax: percentOf(line.tax) })) };
}

/** What Excel writes when it saves a table as "CSV" on a computer in one of these languages. */
const LETTERS: Record<string, string> = { ar: "windows-1256", ur: "windows-1256", ru: "windows-1251", uk: "windows-1251", pl: "windows-1250", tr: "windows-1254", vi: "windows-1258", ja: "shift_jis", ko: "euc-kr", zh: "gb18030" };

/** The text of a file. Most are UTF-8. The others come from spreadsheets that still use the letters of their system. */
export function decodeTable(bytes: Uint8Array, lang: string): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder(LETTERS[lang] ?? "windows-1252").decode(bytes);
  }
}
