import { builtIn, isBuiltIn } from "./builtins";
import { currencyStyle } from "./currencies";
import { newLineItem } from "./defaults";
import { withCurrency } from "./documents";
import { newId } from "./ids";
import { type Dec, parseDecimal, typedDecimal } from "./money";
import type { TableRows } from "./table";
import type { InvoiceDocument, LineItem } from "./types";

/** Rows of a table become lines of a document. */

const isBlank = ({ description, details, unit, unitPrice, discount }: LineItem): boolean => ![description, details, unit, unitPrice, discount].some((text) => text.trim());

/** The lines that stay. Empty ones make room, and so do those of the example as long as there are no others. */
function linesKept({ items }: InvoiceDocument): LineItem[] {
  const written = items.filter((item) => !isBlank(item));
  return written.every((item) => isBuiltIn(item, "description")) ? [] : written;
}

/**
 * What to do about the currency a table names. A document without a price of its own takes it over. An empty code
 * stands for a table with several. Null when there is nothing to do.
 */
export function currencyFrom(doc: InvoiceDocument, { currencies }: TableRows): { code: string; taken: boolean } | null {
  if (!currencies.length || (currencies.length === 1 && currencies[0] === doc.currency.code)) return null;
  if (currencies.length > 1) return { code: "", taken: false };
  return { code: currencies[0], taken: linesKept(doc).every((item) => !item.unitPrice.trim()) };
}

/** `lang` is the language of the document. It decides how amounts are written in another currency. */
export function withRows(doc: InvoiceDocument, table: TableRows, lang: string): InvoiceDocument {
  const kept = linesKept(doc);
  const currency = currencyFrom(doc, table);
  const plain = { ...doc, items: kept };
  const base = currency?.taken ? withCurrency(plain, currencyStyle(currency.code, lang)) : plain;
  const format = base.currency.numberFormat;
  const taxes = [...base.taxes];
  /** Taxed like the line before, when the table does not say it. */
  const usual = (kept[kept.length - 1] ?? doc.items[0])?.taxIds ?? taxes.map((tax) => tax.id);
  const taxIdsFor = (percent: Dec | null): string[] => {
    if (percent === null) return [...usual];
    let tax = taxes.find((one) => parseDecimal(one.rate)?.equals(percent));
    if (!tax && percent.isZero()) return [];
    if (!tax) {
      const name = table.taxName || taxes[0]?.name;
      tax = name ? { id: newId(), name, rate: percent.toFixed() } : builtIn({ id: newId(), name: "Tax", rate: percent.toFixed() }, "name");
      taxes.push(tax);
    }
    return [tax.id];
  };
  const items = table.lines.map((line) => ({
    ...newLineItem(taxIdsFor(line.tax)),
    description: line.description,
    details: line.details,
    quantity: typedDecimal(line.quantity, format),
    unit: line.unit,
    unitPrice: line.price ? typedDecimal(line.price, format) : "",
    discount: line.discount?.toFixed() ?? "",
  }));
  return { ...base, taxes, items: [...kept, ...items] };
}
