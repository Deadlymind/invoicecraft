"use client";

import { Bell, CalendarPlus, Copy, Download, FileCode2, FileJson, FileOutput, type LucideIcon, Printer, Repeat2, Save, Settings2, Share2, Table2, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo } from "react";
import { t } from "@/i18n";
import { type Command, toast } from "@/kit";
import { docTypeLabel } from "@/lib/defaults";
import type { Entry } from "@/lib/ledger";
import { type Copied, deleteDocument, duplicateDocument, repeatNextMonth } from "@/lib/store";
import type { InvoiceDocument } from "@/lib/types";
import { canShareFiles, downloadCalendar, downloadJson, downloadPdf, sayWhy, sharePdf } from "@/parts/files";
import { isRepeated } from "@/parts/once";
import { sayWithUndo } from "@/parts/undo";
import { useLocale } from "@/use-locale";
import { saveDefaults } from "./panels";

/** One thing that can be done with a document. The menu, the stub, the palette and the keyboard all use this list. */
export interface Action {
  id: "pdf" | "print" | "share" | "convert" | "repeat" | "duplicate" | "reminder" | "calendar" | "ubl" | "json" | "table" | "defaults" | "formats" | "delete";
  title: string;
  icon: LucideIcon;
  run: () => void;
  keys?: string;
  also?: string;
}

interface Options {
  doc: InvoiceDocument;
  /** An example does not become a document of the visitor just because somebody looks at its PDF. */
  example?: boolean;
  /** Keeps the newest state. False when that failed. */
  flush: (always?: boolean) => boolean;
  onReminder: () => void;
  onEInvoice: () => void;
  onFormats: () => void;
  /** Only the editor has lines to add to. */
  onTable?: () => void;
}
const nothing = () => undefined;

export function useActions({ doc, example = false, flush, onReminder, onEInvoice, onFormats, onTable = nothing }: Options): Record<Action["id"], Action> {
  const router = useRouter();
  const lang = useLocale();
  return useMemo(() => {
    /** Makes another document out of this one and goes there. */
    const go = (make: () => Copied | null, say: (number: string) => string, note: (made: Copied) => string | undefined = nothing) => () => {
      if (isRepeated(doc.id) || !flush(true)) return;
      try {
        const made = make();
        if (!made) return;
        const { id, number } = made.copy;
        const back = () => {
          if (!made.undo()) toast(t("{number} has been changed since then, so it stays.", { number }));
          // The page of a document that is gone is no place to stay.
          else if (new URLSearchParams(location.search).get("id") === id) router.back();
        };
        sayWithUndo(say(number), back, { description: note(made), about: id });
        router.push(`/editor/?id=${encodeURIComponent(id)}`);
      } catch (error) {
        sayWhy(error, "Could not duplicate the document.");
      }
    };
    /** A file is only worth something when the document it came from is still there. */
    const after = (run: () => void) => () => {
      flush(!example);
      run();
    };
    return {
      pdf: { id: "pdf", title: t("Download PDF"), icon: Download, keys: "mod+s", run: after(() => void downloadPdf(doc)) },
      print: { id: "print", title: t("Print"), icon: Printer, keys: "mod+p", run: after(() => window.print()) },
      share: { id: "share", title: t("Share the PDF"), icon: Share2, run: after(() => void sharePdf(doc)) },
      convert: { id: "convert", title: t("Convert to invoice"), icon: FileOutput, run: go(() => duplicateDocument(doc.id, "invoice"), (number) => t("Converted to invoice {number}", { number }), ({ accepted }) => (accepted ? t("The quotation is marked as accepted now.") : undefined)) },
      repeat: { id: "repeat", title: t("Repeat next month"), icon: Repeat2, also: t("recurring monthly rent subscription"), run: go(() => repeatNextMonth(doc.id, lang), (number) => t("Next month’s invoice is {number}", { number }), ({ moved }) => (moved ? t("The months in its texts have moved on as well. Please check them.") : undefined)) },
      duplicate: { id: "duplicate", title: t("Duplicate"), icon: Copy, also: t("copy"), run: go(() => duplicateDocument(doc.id), (number) => t("Duplicated as {number}", { number })) },
      reminder: { id: "reminder", title: t("Write a reminder"), icon: Bell, also: t("letter late overdue"), run: onReminder },
      calendar: { id: "calendar", title: t("Put the due date in your calendar"), icon: CalendarPlus, also: "ics", run: after(() => void downloadCalendar(doc)) },
      ubl: { id: "ubl", title: t("Download as an e-invoice"), icon: FileCode2, also: "UBL XML Peppol", run: onEInvoice },
      json: { id: "json", title: t("Export as JSON"), icon: FileJson, also: t("backup"), run: after(() => void downloadJson(doc)) },
      table: { id: "table", title: t("Add lines from a table"), icon: Table2, also: t("import csv excel spreadsheet"), run: onTable },
      defaults: { id: "defaults", title: t("Save as defaults for new documents"), icon: Save, run: () => saveDefaults(doc) },
      formats: { id: "formats", title: t("Currency, language and formats"), icon: Settings2, also: t("euro dollar decimals"), run: onFormats },
      delete: {
        id: "delete",
        title: t("Delete document"),
        icon: Trash2,
        run: () => {
          flush();
          try {
            const back = deleteDocument(doc.id);
            router.push("/app/");
            sayWithUndo(t("Deleted {document}", { document: `${t(docTypeLabel(doc.type))} ${doc.number}`.trim() }), back, { about: doc.id });
          } catch (error) {
            sayWhy(error, "Could not save the document.");
          }
        },
      },
    };
    // `lang` is here because the titles are written in it.
  }, [doc, example, flush, lang, onEInvoice, onFormats, onReminder, onTable, router]);
}

/** What fits the document as it stands, most useful first. */
export function nextSteps(doc: InvoiceDocument, { standing }: Entry, actions: Record<Action["id"], Action>): Action[] {
  const { convert, reminder, repeat, calendar, ubl, duplicate } = actions;
  if (standing === "cancelled") return [duplicate];
  if (doc.type === "quote") return [convert, duplicate];
  if (doc.type === "proforma") return standing === "paid" ? [convert] : [convert, calendar];
  if (standing === "late") return [reminder, repeat, ubl];
  if (standing === "paid") return [repeat, ubl];
  return [calendar, repeat, ubl];
}

/** The order of the menu. A gap stands for a line between groups. */
export function menuOf(doc: InvoiceDocument, { standing }: Entry, actions: Record<Action["id"], Action>): (Action | null)[] {
  const { print, share, convert, repeat, duplicate, reminder, calendar, ubl, json, table, defaults, formats } = actions;
  const invoice = doc.type === "invoice";
  /** Money that should have come in, or that nobody has named a day for. */
  const missing = invoice && (standing === "late" || (standing === "open" && !doc.dueDate));
  /** Nothing is expected any more, so there is nothing to remember or to remind of. */
  const over = standing === "paid" || standing === "cancelled";
  return [
    print,
    ...(canShareFiles() ? [share] : []),
    ...(doc.type === "quote" ? [] : [ubl]),
    ...(over ? [] : [calendar]),
    json,
    null,
    ...(invoice ? [] : [convert]),
    duplicate,
    ...(invoice ? [repeat] : []),
    ...(missing ? [reminder] : []),
    null,
    table,
    formats,
    defaults,
    null,
    actions.delete,
  ];
}

export const asCommands = (actions: Record<Action["id"], Action>, menu: (Action | null)[]): Command[] =>
  [actions.pdf, ...menu.filter((action) => action !== null)].map(({ id, title, keys, also, run }) => ({ id, title, group: t("Document"), keys, also, run }));
