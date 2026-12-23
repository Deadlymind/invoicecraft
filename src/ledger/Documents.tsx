"use client";

import { Archive, ChevronDown, FilePlus2, FolderOpen, Search, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useDeferredValue, useMemo, useRef, useState } from "react";
import { isTable, leaveTables, readTables, TABLE_TYPES, usePastedCells } from "@/editor/tables";
import { plural, t } from "@/i18n";
import { toast, useCommands, useIntake } from "@/kit";
import { backupNote } from "@/lib/backup";
import { localizedDocument } from "@/lib/builtins";
import { formatDate } from "@/lib/dates";
import { DOC_TYPES } from "@/lib/defaults";
import { parseImport } from "@/lib/json-io";
import { type Entry, matchesSearch, readEntry, yearsOf } from "@/lib/ledger";
import { sampleYear } from "@/lib/sample";
import { importDocuments, remindOfBackupLater, savedProfile, saveProfile, StorageError, useBackupState, useDocuments, useHydrated } from "@/lib/store";
import type { DocumentType } from "@/lib/types";
import { SelectField } from "@/parts/Fields";
import { downloadBackup } from "@/parts/files";
import { useToday, useWords } from "@/parts/hooks";
import { Menu, MenuItem } from "@/parts/Menu";
import { sayWithUndo, useLastUndo } from "@/parts/undo";
import { useLocale } from "@/use-locale";
import { monthName } from "./Chart";
import { Overview, type Picked } from "./Overview";
import { markAsPaid, Rows } from "./Rows";
import "./ledger.css";

const VIEWS = {
  all: { label: "All", shows: () => true },
  late: { label: "Late", shows: ({ standing }: Entry) => standing === "late" },
  open: { label: "Open", shows: ({ standing }: Entry) => standing === "open" || standing === "waiting" },
  draft: { label: "Drafts", shows: ({ standing }: Entry) => standing === "draft" },
  paid: { label: "Paid", shows: ({ standing }: Entry) => standing === "paid" },
} as const;
type View = keyof typeof VIEWS;

/** Reads files from another InvoiceCraft, and says exactly what came of it. */
async function openBackups(files: File[]): Promise<void> {
  for (const file of files) {
    try {
      const { documents, skipped, profile } = parseImport(await file.text());
      const { added, updated, known, undo } = importDocuments(documents);
      const defaults = savedProfile() === null ? profile : null;
      const drop = defaults && saveProfile(defaults);
      const parts = [
        added ? plural(added, "{count} document added", "{count} documents added") : "",
        updated ? plural(updated, "{count} document updated", "{count} documents updated") : "",
        known ? plural(known, "{count} was here already", "{count} were here already") : "",
        skipped ? plural(skipped, "{count} could not be read", "{count} could not be read") : "",
        defaults ? t("Your defaults for new documents came along") : "",
      ].filter(Boolean);
      const text = t("Opened {file}", { file: file.name });
      const description = parts.join(". ");
      const back = () => {
        undo();
        drop?.();
      };
      if (added || updated || defaults) sayWithUndo(text, back, { description });
      else toast(text, { description });
    } catch (error) {
      toast.error(t("{file} could not be opened.", { file: file.name }), {
        description: error instanceof StorageError ? t(error.message) : t("It opens backups and documents that were exported from InvoiceCraft as JSON, and tables as CSV or TSV."),
      });
    }
  }
}

/** All documents as one ledger: the sums, the year, and every line of it. */
export function Documents() {
  // The documents are only known in the browser. Until then the sheet is empty.
  return useHydrated() ? <Ledger /> : <Blank />;
}

function Blank() {
  return (
    <div className="wrap ledger" aria-busy="true">
      <div className="ledger-head">
        <h1>My documents</h1>
      </div>
      <div className="ledger-sheet ledger-blank" />
    </div>
  );
}

function Ledger() {
  const router = useRouter();
  const lang = useLocale();
  const words = useWords("");
  const today = useToday();
  const documents = useDocuments();
  const backup = useBackupState();
  const example = documents.length === 0;
  const entries = useMemo(() => (example ? sampleYear(today, words.lang).map((doc) => localizedDocument(doc, words)) : documents).map((doc) => readEntry(doc, today)), [documents, example, today, words]);

  const [view, setView] = useState<View>("all");
  const [type, setType] = useState<DocumentType | "">("");
  const [search, setSearch] = useState("");
  const [picked, setPicked] = useState<Picked>({});
  const [wantedYear, setYear] = useState("");
  // The last document of a year can be deleted while that year is chosen.
  const year = useMemo(() => (yearsOf(entries).includes(wantedYear) ? wantedYear : ""), [entries, wantedYear]);
  const list = useRef<HTMLElement>(null);
  const wanted = useDeferredValue(search);

  const found = useMemo(
    () =>
      entries.filter(
        (entry) =>
          (!type || entry.doc.type === type) &&
          entry.month.startsWith(picked.month ?? year) &&
          (picked.client === undefined || entry.doc.client.name.trim() === picked.client) &&
          matchesSearch(entry, wanted),
      ),
    [entries, type, picked, year, wanted],
  );
  const shown = useMemo(() => found.filter(VIEWS[view].shows), [found, view]);
  /** What the choices above the list have left of it, in words. */
  const part = [picked.month ? monthName(picked.month, lang, "long") : year, picked.client === "" ? t("No client") : picked.client].filter(Boolean).join(" · ");
  const filtered = view !== "all" || type !== "" || search.trim() !== "" || part !== "";
  const everything = () => {
    setView("all");
    setType("");
    setSearch("");
    setPicked({});
    setYear("");
  };

  const start = (kind: DocumentType) => router.push(`/editor/?new=${kind}`);
  const open = async (files: File[]) => {
    await openBackups(files.filter((file) => !isTable(file)));
    const tables = await readTables(files.filter(isTable));
    if (!tables.length) return;
    leaveTables(tables);
    start("invoice");
  };
  const { pick, field } = useIntake({ accept: `.json,application/json,${TABLE_TYPES}`, multiple: true, onFiles: open, dropText: t("Drop a backup or a table here") });
  usePastedCells((table) => {
    leaveTables([table]);
    start("invoice");
  });
  const undo = useLastUndo();
  useCommands([
    { id: "new-invoice", title: t("New invoice"), group: t("My documents"), run: () => start("invoice") },
    { id: "new-quote", title: t("New quotation"), group: t("My documents"), also: t("offer estimate"), run: () => start("quote") },
    { id: "new-proforma", title: t("New proforma invoice"), group: t("My documents"), run: () => start("proforma") },
    { id: "table", title: t("New invoice from a table"), group: t("My documents"), also: t("import csv excel spreadsheet"), run: pick },
    { id: "open-backup", title: t("Open a backup"), group: t("My documents"), keys: "mod+o", also: t("import json restore"), run: pick },
    { id: "backup", title: t("Download a backup"), group: t("My documents"), keys: "mod+s", also: t("export all json save"), run: () => void downloadBackup(), when: !example },
    // In the search field these keys take back what was typed there.
    { id: "undo", title: t("Undo"), group: t("My documents"), keys: "mod+z", run: () => undo?.(), when: undo !== undefined, whileWriting: false },
  ]);

  // The clock is read once, when the page opens. A reminder that appears while somebody works helps nobody.
  const [opened] = useState(() => new Date());
  const reminder = backupNote(documents, backup, opened);

  return (
    <div className="wrap ledger">
      <div className="ledger-head">
        <h1>My documents</h1>
        <div className="ledger-tools">
          <Menu className="btn" button={<><Archive size={18} strokeWidth={1.9} aria-hidden="true" /><span>Backup</span></>}>
            <MenuItem icon={Archive} disabled={example} onSelect={() => void downloadBackup()}>
              {t("Download a backup")}
            </MenuItem>
            <MenuItem icon={FolderOpen} onSelect={pick}>
              {t("Open a backup")}
            </MenuItem>
          </Menu>
          <div className="split">
            <Link href="/editor/?new=invoice" className="btn btn-main">
              <FilePlus2 size={19} strokeWidth={1.9} aria-hidden="true" />
              New invoice
            </Link>
            <Menu label={t("Other new documents")} className="btn btn-main" button={<ChevronDown size={18} strokeWidth={2.2} aria-hidden="true" />}>
              <MenuItem onSelect={() => start("quote")}>{t("New quotation")}</MenuItem>
              <MenuItem onSelect={() => start("proforma")}>{t("New proforma invoice")}</MenuItem>
              <MenuItem onSelect={pick}>{t("New invoice from a table")}</MenuItem>
            </Menu>
          </div>
        </div>
      </div>

      {example && (
        <div className="strip">
          <p>This is the year of a made-up clock workshop, so that you can see what yours will look like. It goes away with your first document.</p>
          <button type="button" className="text-button" onClick={pick}>
            Open a backup
          </button>
        </div>
      )}
      {reminder && (
        <div className="strip" role="status">
          <p>
            {reminder.at
              ? plural(reminder.changed, "{count} document has changed since your last backup on {date}.", "{count} documents have changed since your last backup on {date}.", { date: formatDate(reminder.at.slice(0, 10), "D MMM YYYY", lang) })
              : plural(reminder.changed, "{count} document is only in this browser. A backup keeps it safe.", "{count} documents are only in this browser. A backup keeps them safe.")}
          </p>
          <button type="button" className="text-button" onClick={() => void downloadBackup()}>
            Download a backup
          </button>
          <button type="button" className="text-button" onClick={remindOfBackupLater}>
            Remind me in a week
          </button>
        </div>
      )}

      <div className="ledger-sheet">
        <Overview
          entries={entries}
          today={today}
          year={year}
          onYear={(next) => {
            setYear(next);
            setPicked({});
          }}
          picked={picked}
          onPick={(next) => {
            setPicked(next);
            if (next.month || next.client !== undefined) list.current?.scrollIntoView({ block: "nearest" });
          }}
        />
        <section ref={list} className="ledger-list" aria-label={t("All documents")}>
          <div className="filters">
            <div className="search">
              <Search size={18} strokeWidth={1.9} aria-hidden="true" />
              <input type="search" className="control" aria-label="Search documents" placeholder="Search number or client…" data-search-field="" value={search} onChange={(event) => setSearch(event.target.value)} />
            </div>
            <div className="views" role="group" aria-label={t("Show")}>
              {(Object.keys(VIEWS) as View[]).map((key) => {
                const count = found.filter(VIEWS[key].shows).length;
                return (
                  <button key={key} type="button" aria-pressed={view === key} onClick={() => setView(key)}>
                    <span>{VIEWS[key].label}</span> <span translate="no">{count}</span>
                  </button>
                );
              })}
            </div>
            <SelectField label="Type" value={type} onValue={setType} options={[{ value: "", label: "All types" }, ...DOC_TYPES.map(({ value, plural: many }) => ({ value, label: many }))]} />
          </div>
          {part && (
            <p className="picked" translate="no">
              <span>{part}</span>
              <button
                type="button"
                className="icon-button"
                aria-label={t("Show all documents again")}
                onClick={() => {
                  setPicked({});
                  setYear("");
                }}
              >
                <X size={17} strokeWidth={2} aria-hidden="true" />
              </button>
            </p>
          )}
          <p className="visually-hidden" role="status">
            {plural(shown.length, "{count} document", "{count} documents")}
          </p>
          {shown.length ? (
            <Rows entries={shown} today={today} example={example} onPaid={example ? undefined : markAsPaid} />
          ) : (
            <div className="nothing">
              <p>No documents match your filters.</p>
              {filtered && (
                <button type="button" className="btn btn-small" onClick={everything}>
                  Show all documents
                </button>
              )}
            </div>
          )}
        </section>
      </div>
      {field}
    </div>
  );
}
