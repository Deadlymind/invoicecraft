"use client";

import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { locale, plural, t } from "@/i18n";
import { accepts, isWriting, toast } from "@/kit";
import { formatDate } from "@/lib/dates";
import { currencyFrom, withRows } from "@/lib/rows";
import { MOST_LINES, type TableRows, decodeTable, readTable } from "@/lib/table";
import type { InvoiceDocument } from "@/lib/types";
import { useLocale } from "@/use-locale";
import type { Edits } from "./useDocument";

/** Tables that become lines: files that are opened, dropped or sent by another app, and cells that are pasted. */

export const TABLE_TYPES = ".csv,.tsv,text/csv,text/tab-separated-values";
export const isTable = (file: File): boolean => accepts(TABLE_TYPES, file);

interface Table {
  /** The name of the file. Pasted cells have none. */
  name: string;
  text: string;
}

function refuse(name: string): void {
  toast.error(name ? t("There is no quantity or price in {file}.", { file: name }) : t("There is no quantity or price in these cells."), {
    description: t("A table needs headings in its first row, such as Description, Quantity and Price, and numbers below them."),
  });
}

/** Reads the files and says which of them hold nothing for an invoice. */
export async function readTables(files: readonly File[]): Promise<Table[]> {
  const tables: Table[] = [];
  for (const file of files) {
    try {
      const text = decodeTable(new Uint8Array(await file.arrayBuffer()), locale());
      if (readTable(text, "comma-dot")) tables.push({ name: file.name, text });
      else refuse(file.name);
    } catch {
      toast.error(t("{file} could not be opened.", { file: file.name }));
    }
  }
  return tables;
}

let waiting: Table[] = [];
/** Leaves tables for the editor, which is opened next with a new invoice. */
export const leaveTables = (tables: Table[]): void => {
  waiting = tables;
};

type Told = Pick<TableRows, "lines" | "sums" | "blank" | "over" | "odd" | "gross" | "taxAmounts"> & { name: string; currency: ReturnType<typeof currencyFrom> };

/** How many lines came, how many rows did not and why, and what somebody should look at. */
function say(tables: readonly Told[], taxed: boolean, undo: () => void): void {
  const sum = (key: "sums" | "blank" | "over" | "odd") => tables.reduce((all, table) => all + table[key], 0);
  const lines = tables.flatMap((table) => table.lines);
  const unpriced = lines.filter(({ price }) => price === null).length;
  const [sums, blank, over, odd] = [sum("sums"), sum("blank"), sum("over"), sum("odd")];
  const currency = tables.find((table) => table.currency)?.currency;
  const notes = [
    sums ? plural(sums, "{count} row with a sum or a tax was left out, because that is worked out here.", "{count} rows with sums or taxes were left out, because those are worked out here.") : "",
    blank ? plural(blank, "{count} row without a number was left out.", "{count} rows without a number were left out.") : "",
    over ? plural(over, "{count} row was left out, because {most} lines are the most at a time.", "{count} rows were left out, because {most} lines are the most at a time.", { most: MOST_LINES }) : "",
    unpriced ? plural(unpriced, "{count} line has no price yet.", "{count} lines have no price yet.") : "",
    odd ? plural(odd, "Please check {count} line: in the table its total is not quantity times price.", "Please check {count} lines: in the table their totals are not quantity times price.") : "",
    tables.some((table) => table.taxAmounts) ? t("Please check the tax: the table has it as amounts and not in percent.") : "",
    taxed && tables.some((table) => table.gross) ? t("Please check the prices: in the table they include tax.") : "",
    currency?.taken ? t("The amounts are in {currency} now, as in the table.", { currency: currency.code }) : "",
    currency && !currency.taken ? (currency.code ? t("Please check the prices: the table is in {currency}.", { currency: currency.code }) : t("Please check the prices: the table has more than one currency.")) : "",
  ];
  const [first] = tables;
  toast.success(
    tables.length === 1 && first.name
      ? plural(lines.length, "{count} line added from {file}", "{count} lines added from {file}", { file: first.name })
      : plural(lines.length, "{count} line added", "{count} lines added"),
    { description: notes.filter(Boolean).join(" ") || undefined, action: { label: t("Undo"), onClick: undo } },
  );
}

/** Cells of a spreadsheet that are pasted into a line, or anywhere on the page while nobody is writing. */
export function usePastedCells(take: (table: Table) => void): void {
  const now = useRef(take);
  useLayoutEffect(() => {
    now.current = take;
  });
  useEffect(() => {
    const pasted = (event: ClipboardEvent) => {
      const text = event.clipboardData?.getData("text/plain") ?? "";
      if (!text.trim() || document.querySelector("dialog[open]")) return;
      const tabbed = text.includes("\t");
      const writing = isWriting(event.target);
      if (writing && !(tabbed && (event.target as Element).closest("[data-line]"))) return;
      const rows = readTable(text, "comma-dot");
      const good = rows !== null && (tabbed || rows.told);
      // A spreadsheet copies a picture along with its cells, which is no logo. A copied file may come with its name.
      const files = [...(event.clipboardData?.files ?? [])];
      const cells = tabbed || (files.length > 0 && files.every((file) => file.name !== text.trim()));
      if (!good && (writing || !cells)) return;
      event.preventDefault();
      event.stopPropagation();
      if (good) now.current({ name: "", text });
      else refuse("");
    };
    // Before the kit, which would take the picture.
    window.addEventListener("paste", pasted, true);
    return () => window.removeEventListener("paste", pasted, true);
  }, []);
}

interface Options {
  doc: InvoiceDocument;
  update: Edits["update"];
  undo: () => void;
}

/** Takes tables into the document, each time as one change. Returns the way in for files. */
export function useTables({ doc, update, undo }: Options): (files: readonly File[]) => Promise<void> {
  const spoken = useLocale();
  const now = useRef({ doc, spoken, undo });
  useLayoutEffect(() => {
    now.current = { doc, spoken, undo };
  });

  const take = useCallback(
    (tables: readonly Table[]) => {
      const { doc, spoken } = now.current;
      const lang = doc.language || spoken;
      const day = (iso: string) => formatDate(iso, doc.options.dateFormat, lang);
      const read = tables.flatMap(({ name, text }) => {
        const rows = readTable(text, doc.currency.numberFormat, day);
        return rows ? [{ ...rows, name }] : [];
      });
      if (!read.length) return;
      let next = doc;
      const told = read.map((rows) => {
        const currency = currencyFrom(next, rows);
        next = withRows(next, rows, lang);
        return { ...rows, currency };
      });
      update((current) => read.reduce((after, rows) => withRows(after, rows, lang), current));
      say(told, next.taxes.length > 0, () => now.current.undo());
    },
    [update],
  );
  usePastedCells((table) => take([table]));

  useEffect(() => {
    const tables = waiting;
    waiting = [];
    if (tables.length) take(tables);
  }, [take]);

  return useCallback(async (files) => take(await readTables(files)), [take]);
}
