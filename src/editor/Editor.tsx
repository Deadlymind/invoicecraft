"use client";

import { ArrowLeft, Download, Ellipsis, Redo2, Undo2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { t } from "@/i18n";
import { SendMenu, toast, useCommands, useIntake } from "@/kit";
import { localizedDocument } from "@/lib/builtins";
import { type Finding, type Part, reviewDocument } from "@/lib/checks";
import { docTypeLabel, typeLabels } from "@/lib/defaults";
import { LOGO_TYPES, processLogo } from "@/lib/image";
import { readEntry } from "@/lib/ledger";
import { warmUpPdf } from "@/lib/pdf-export";
import { useDocuments } from "@/lib/store";
import type { InvoiceDocument } from "@/lib/types";
import { buildDocView, documentFileName } from "@/lib/view-model";
import { Paper } from "@/paper/Paper";
import { PAGE } from "@/paper/tokens";
import { type PaperTools, ToolsContext } from "@/paper/tools";
import { Segments } from "@/parts/Fields";
import { pdfFile } from "@/parts/files";
import { usePhone, useTallerThan, useToday, useWords } from "@/parts/hooks";
import { Menu, MenuItem } from "@/parts/Menu";
import { Panel } from "@/parts/Panel";
import { Rolling } from "@/parts/Rolling";
import { useLocale } from "@/use-locale";
import { asCommands, menuOf, nextSteps, useActions } from "./actions";
import { EInvoiceDialog } from "./EInvoiceDialog";
import { Flow } from "./Flow";
import { FormatsDialog } from "./FormatsDialog";
import { Look } from "./Look";
import { BusinessPanel, ClientPanel, DetailsPanel, LinePanel, PaymentPanel, TotalsPanel } from "./panels";
import { ReminderDialog } from "./ReminderDialog";
import { Findings, Formats, NextSteps, Standing, Stub } from "./Stub";
import { isTable, TABLE_TYPES, useTables } from "./tables";
import { type SaveState, useDocument } from "./useDocument";
import "./editor.css";

interface Open {
  /** Every opening is a new one, also of the same part. */
  id: number;
  part: Part;
  anchor: HTMLElement;
  /** For the panel of one line. */
  line?: string;
}
export type Extra = "formats" | "reminder" | "e-invoice";

const TITLES: Record<Part, string> = {
  details: "Number and dates",
  business: "Your business",
  client: "Client",
  items: "This line",
  totals: "Taxes, discounts & totals",
  payment: "Payment information",
  notes: "Notes & terms",
};
const SAVED: Record<SaveState, string> = { untouched: "Not saved yet", saving: "Saving…", saved: "Saved in this browser", failed: "Not saved" };

interface Props {
  initial: InvoiceDocument;
  /** Whether it is in the list of documents already. */
  stored: boolean;
  /** An example that becomes the visitor's own with the first change. */
  example: boolean;
  /** Something to open right away, asked for by the page before this one. */
  start?: Extra;
}

export function Editor({ initial, stored, example, start }: Props) {
  const lang = useLocale();
  const phone = usePhone();
  const today = useToday();
  const { doc, state, flush, undo, redo, canUndo, canRedo, ...edits } = useDocument(initial, stored);
  const documents = useDocuments();
  const words = useWords(doc.language);
  const view = useMemo(() => buildDocView(doc, words), [doc, words]);
  const printed = useMemo(() => localizedDocument(doc, words), [doc, words]);
  const entry = useMemo(() => readEntry(doc, today), [doc, today]);
  // Written in the language of the app, so it is made again when that changes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const findings = useMemo(() => reviewDocument(doc, documents, { t }), [doc, documents, lang]);

  const [open, setOpen] = useState<Open | null>(null);
  const [extra, setExtra] = useState<Extra | null>(start ?? null);
  const [side, setSide] = useState<"edit" | "paper">("edit");
  const page = useRef<HTMLDivElement>(null);
  const [sheet, long] = useTallerThan(PAGE.height / PAGE.width);
  const wanted = useRef<string | null>(null);
  /** The part whose fields were open when the pointer went down. */
  const pressed = useRef("");
  const openings = useRef(0);

  // The cursor goes to a new line as soon as it is on the paper.
  useEffect(() => {
    if (!wanted.current) return;
    const field = page.current?.querySelector<HTMLElement>(`[data-line="${CSS.escape(wanted.current)}"] [data-field="description"]`);
    if (!field) return;
    wanted.current = null;
    field.focus();
  });
  const addLine = (after?: string) => {
    wanted.current = edits.addLine(after);
  };

  const keyOf = ({ part, line }: Pick<Open, "part" | "line">) => `${part} ${line ?? ""}`;
  const show = (next: Omit<Open, "id">) => {
    // Pressing the part whose fields are open closes them. The click that ends the press must not open them again.
    const again = pressed.current === keyOf(next);
    pressed.current = "";
    if (again) return;
    // The browser closes a panel by itself and only tells afterwards. A key that is pressed in between
    // must get a new panel, never the one that has just been hidden.
    openings.current += 1;
    setOpen({ ...next, id: openings.current });
  };
  const close = (was: Open) => setOpen((now) => (now === was ? null : now));
  /** Goes to a part of the paper and opens its fields, or puts the cursor there. */
  const goTo = (part: Part, index?: number) => {
    setSide("edit");
    window.requestAnimationFrame(() => {
      const line = index === undefined ? undefined : doc.items[index]?.id;
      const target = page.current?.querySelector<HTMLElement>(part === "items" ? (line ? `[data-line="${CSS.escape(line)}"] [data-field="description"]` : '[data-field="description"], .paper-add, .flow-add') : `[data-part="${part}"]`);
      if (!target) return;
      target.scrollIntoView({ block: "center", behavior: "instant" });
      if (part === "items") target.focus();
      else {
        pressed.current = "";
        target.click();
      }
    });
  };

  const tools: PaperTools = {
    doc: printed,
    active: open?.part ?? null,
    open: (part, anchor) => show({ part, anchor }),
    openLine: (line, anchor) => show({ part: "items", anchor, line }),
    set: edits.set,
    setLine: edits.setLine,
    addLine,
    moveLine: edits.moveLine,
  };

  const takeTables = useTables({ doc, update: edits.update, undo });
  const { pick, field } = useIntake({
    accept: `${LOGO_TYPES},${TABLE_TYPES}`,
    dropText: t("Drop your logo or a table here"),
    onFiles: async ([file]) => {
      if (isTable(file)) return takeTables([file]);
      try {
        const logo = await processLogo(file);
        edits.update((now) => ({ ...now, business: { ...now.business, logo }, options: { ...now.options, showLogo: true } }));
        toast.success(t("Your logo is on the paper."), { action: { label: t("Undo"), onClick: undo } });
      } catch (error) {
        toast.error(t(error instanceof Error ? error.message : "Could not load the image."));
      }
    },
  });

  const [callbacks] = useState(() => ({ reminder: () => setExtra("reminder"), eInvoice: () => setExtra("e-invoice"), formats: () => setExtra("formats") }));
  const actions = useActions({ doc, example, flush, onReminder: callbacks.reminder, onEInvoice: callbacks.eInvoice, onFormats: callbacks.formats, onTable: pick });
  const menu = menuOf(doc, entry, actions).filter((action) => action?.id !== "delete" || state !== "untouched");
  const next = nextSteps(doc, entry, actions);
  useCommands([
    { id: "undo", title: t("Undo"), group: t("Document"), keys: "mod+z", run: undo, when: canUndo },
    { id: "redo", title: t("Redo"), group: t("Document"), keys: ["mod+shift+z", "mod+y"], run: redo, when: canRedo },
    { id: "add-line", title: t("Add a line"), group: t("Document"), keys: "mod+enter", run: () => addLine() },
    ...asCommands(actions, menu),
    // The lines of the paper handle these by themselves.
    { id: "next-line", title: t("Next line, or a new one after the last"), group: t("On the paper"), keys: "enter", when: !phone },
    { id: "move-line", title: t("Move the line up or down"), group: t("On the paper"), keys: ["alt+up", "alt+down"], when: !phone },
    { id: "count", title: t("Count a number up or down"), group: t("On the paper"), keys: ["up", "down"], when: !phone },
    { id: "count-tens", title: t("Count in tens"), group: t("On the paper"), keys: ["shift+up", "shift+down"], when: !phone },
  ]);

  const name = `${t(docTypeLabel(doc.type))} ${doc.number}`.trim();
  useEffect(() => {
    // The browser proposes the title of the page as the name of a printed PDF.
    const before = document.title;
    const rename = () => {
      document.title = documentFileName(doc, words);
    };
    const back = () => {
      document.title = before;
    };
    window.addEventListener("beforeprint", rename);
    window.addEventListener("afterprint", back);
    return () => {
      window.removeEventListener("beforeprint", rename);
      window.removeEventListener("afterprint", back);
    };
  }, [doc, words]);

  const undoButtons = (
    <>
      <button type="button" className="icon-button" aria-label="Undo" title="Undo" disabled={!canUndo} onClick={undo}>
        <Undo2 className="turns" size={20} strokeWidth={1.9} aria-hidden="true" />
      </button>
      <button type="button" className="icon-button" aria-label="Redo" title="Redo" disabled={!canRedo} onClick={redo}>
        <Redo2 className="turns" size={20} strokeWidth={1.9} aria-hidden="true" />
      </button>
    </>
  );
  const moreButton = (
    <Menu label="More actions" className="icon-button" button={<Ellipsis size={21} strokeWidth={2} aria-hidden="true" />}>
      {menu.map((action, i) =>
        action ? (
          <MenuItem key={action.id} icon={action.icon} danger={action.id === "delete"} onSelect={action.run}>
            {action.title}
          </MenuItem>
        ) : (
          <hr key={`line-${i}`} />
        ),
      )}
    </Menu>
  );
  const sum = (
    <>
      <span>{t(typeLabels(doc.type)[view.showBalance ? "balance" : "total"])}</span>
      <Rolling value={view.showBalance ? view.balanceDue : view.total} />
    </>
  );
  const download = (
    <button type="button" className="btn btn-main" onClick={actions.pdf.run} onPointerEnter={warmUpPdf} onFocus={warmUpPdf}>
      <Download size={19} strokeWidth={2} aria-hidden="true" />
      Download PDF
    </button>
  );

  return (
    <div
      ref={page}
      className="editor"
      onPointerDownCapture={() => {
        pressed.current = open ? keyOf(open) : "";
      }}
      onKeyDownCapture={() => {
        pressed.current = "";
      }}
    >
      <div className="editor-bar">
        <div className="wrap">
          <Link href="/app/" className="icon-button" aria-label="My documents" title="My documents">
            <ArrowLeft className="turns" size={21} strokeWidth={1.9} aria-hidden="true" />
          </Link>
          <div className="editor-name">
            <h1 translate="no">
              {doc.number ? (
                <>
                  {/* A phone has room for the number only. What it is stands right below in large letters. */}
                  <span className={phone ? "visually-hidden" : "editor-kind"}>{`${t(docTypeLabel(doc.type))} `}</span>
                  <span>{doc.number}</span>
                </>
              ) : (
                name
              )}
            </h1>
            {/* Saving happens all the time, so only a failure is read out. */}
            <p className={`editor-state is-${state}`} aria-live={state === "failed" ? "assertive" : "off"}>
              {SAVED[state]}
            </p>
          </div>
          {!phone && (
            <div className="editor-total" translate="no">
              {sum}
            </div>
          )}
          <div className="editor-tools">
            {undoButtons}
            {!phone && <SendMenu like={{ name: "invoice.pdf", type: "application/pdf" }} make={async () => [await pdfFile(doc)]} className="btn btn-small" />}
            {moreButton}
            {!phone && download}
          </div>
        </div>
      </div>

      {example && state === "untouched" && (
        <div className="wrap">
          <div className="strip">
            <p>This is an example. Change anything on it, and it becomes your own.</p>
            <Link className="text-button" href="/editor/?new=invoice">
              Start with an empty invoice
            </Link>
          </div>
        </div>
      )}

      <ToolsContext value={tools}>
        {phone ? (
          <div className="wrap editor-phone">
            <Segments
              label="What you see"
              value={side}
              onValue={setSide}
              options={[
                { value: "edit", label: "Edit" },
                { value: "paper", label: "Paper" },
              ]}
            />
            {side === "edit" ? (
              <>
                <Flow view={view} />
                <Standing doc={doc} entry={entry} edits={edits} today={today} />
                <section className="stub-block" aria-label={t("Before it goes out")}>
                  <Findings findings={findings} onFinding={({ part, line }: Finding) => goTo(part, line)} />
                </section>
                <section className="stub-block" aria-label={t("What comes next")}>
                  <NextSteps next={next} />
                </section>
                <section className="stub-block" aria-label={t("Money, dates and language")}>
                  <Formats doc={doc} onFormats={callbacks.formats} />
                </section>
              </>
            ) : (
              <ToolsContext value={null}>
                <section className="stub-block" aria-label={t("Design")}>
                  <Look doc={doc} view={view} edits={edits} />
                </section>
                <Paper view={view} />
              </ToolsContext>
            )}
          </div>
        ) : (
          <div className="wrap desk">
            <div className="book">
              <div className="book-paper" ref={sheet}>
                <Paper view={view} />
              </div>
              <ToolsContext value={null}>
                <Stub doc={doc} view={view} entry={entry} edits={edits} today={today} findings={findings} next={next} onFinding={({ part, line }) => goTo(part, line)} onFormats={callbacks.formats} />
              </ToolsContext>
            </div>
            {long && <p className="desk-note">This is longer than one page. The PDF goes on with a second one and repeats the head of the table there.</p>}
          </div>
        )}
      </ToolsContext>

      {phone && (
        <div className="phone-bar">
          <div className="phone-total" translate="no">
            {sum}
          </div>
          {download}
        </div>
      )}
      <p className="visually-hidden" role="status">
        {t("Total: {amount}", { amount: view.total })}
      </p>
      {field}

      {open && (
        <Panel key={open.id} title={TITLES[open.part]} anchor={open.anchor} onClose={() => close(open)}>
          {open.part === "details" && <DetailsPanel doc={printed} edits={edits} />}
          {open.part === "business" && <BusinessPanel doc={printed} edits={edits} onDefaults={actions.defaults.run} />}
          {open.part === "client" && <ClientPanel doc={printed} edits={edits} />}
          {open.part === "items" && open.line && <LinePanel doc={printed} edits={edits} id={open.line} onClose={() => close(open)} />}
          {open.part === "totals" && <TotalsPanel doc={printed} edits={edits} />}
          {open.part === "payment" && <PaymentPanel doc={printed} edits={edits} />}
        </Panel>
      )}
      {extra === "formats" && <FormatsDialog doc={doc} edits={edits} onClose={() => setExtra(null)} />}
      {extra === "e-invoice" && <EInvoiceDialog doc={doc} onOpen={goTo} onClose={() => setExtra(null)} />}
      {extra === "reminder" && (
        <ReminderDialog
          doc={doc}
          words={words}
          today={today}
          onSent={() => edits.update((now) => (now.reminders.includes(today) ? now : { ...now, reminders: [...now.reminders, today] }))}
          onClose={() => setExtra(null)}
        />
      )}
      {createPortal(
        <div id="print-portal" translate="no" dir={view.rtl ? "rtl" : "ltr"} lang={view.lang}>
          <div id="print-area">
            <Paper view={view} />
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
