"use client";

import { Check, CircleAlert } from "lucide-react";
import { type ReactNode, useId } from "react";
import { t } from "@/i18n";
import type { Finding } from "@/lib/checks";
import { currencyName } from "@/lib/currencies";
import { formatDate } from "@/lib/dates";
import { STATUSES, statusesFor } from "@/lib/defaults";
import { withStatus } from "@/lib/documents";
import type { Entry } from "@/lib/ledger";
import type { DocumentStatus, InvoiceDocument } from "@/lib/types";
import { type DocView, STAMP_TONES, statusLabel } from "@/lib/view-model";
import { Stamp } from "@/paper/blocks";
import { SelectField, TextField } from "@/parts/Fields";
import { standingText } from "@/parts/Standing";
import { useLocale } from "@/use-locale";
import type { Action } from "./actions";
import { Look } from "./Look";
import type { Edits } from "./useDocument";

interface Props {
  doc: InvoiceDocument;
  view: DocView;
  entry: Entry;
  edits: Edits;
  today: string;
  findings: Finding[];
  /** What usually comes next for a document like this one. */
  next: Action[];
  onFinding: (finding: Finding) => void;
  onFormats: () => void;
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section className="stub-block" aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      {children}
    </section>
  );
}

/**
 * The part of an invoice book that stays in the book when the invoice is torn off. It holds what the client
 * does not see: where the document stands, what is still missing, how it looks and what comes next.
 */
export function Stub({ doc, view, entry, edits, today, findings, next, onFinding, onFormats }: Props) {
  return (
    <aside className="stub" aria-label="Your part of the document">
      <Standing doc={doc} entry={entry} edits={edits} today={today} />
      <Block title={findings.length ? "Before it goes out" : "Ready to go out"}>
        <Findings findings={findings} onFinding={onFinding} />
      </Block>
      <Block title="Design">
        <Look doc={doc} view={view} edits={edits} />
      </Block>
      <Block title="Money, dates and language">
        <Formats doc={doc} onFormats={onFormats} />
      </Block>
      {next.length > 0 && (
        <Block title="What comes next">
          <NextSteps next={next} />
        </Block>
      )}
    </aside>
  );
}

/** Where the document stands, as a stamp. Changing it changes nothing on the paper unless the stamp is printed. */
export function Standing({ doc, entry, edits, today }: Pick<Props, "doc" | "entry" | "edits" | "today">) {
  const lang = useLocale();
  const { status } = doc;
  // The rest of the words would only repeat the status.
  const note = ["late", "open", "waiting", "expired"].includes(entry.standing) ? standingText(entry, today, lang) : "";
  return (
    <section className="stub-block stub-standing" aria-label={t("Status")}>
      <div className="stub-stamp" aria-hidden="true" translate="no">
        <Stamp stamp={{ word: t(statusLabel(status)), date: status === "paid" && doc.paidOn ? formatDate(doc.paidOn, "D MMM YYYY", lang) : "", tone: STAMP_TONES[status] }} accent="#7b2d7e" />
      </div>
      <div className="stub-status">
        <SelectField
          label="Status"
          value={status}
          onValue={(next: DocumentStatus) => edits.update((now) => withStatus(now, next, today))}
          options={STATUSES.filter(({ value }) => value === status || statusesFor(doc.type).includes(value))}
          hint={note ? <strong className={entry.standing === "late" ? "is-late" : undefined}>{note}</strong> : null}
        />
        {status === "paid" && <TextField label="Paid on" type="date" value={doc.paidOn} max={today} onValue={(paidOn) => edits.set({ paidOn }, "paidOn")} />}
      </div>
    </section>
  );
}

export function Findings({ findings, onFinding }: Pick<Props, "findings" | "onFinding">) {
  if (!findings.length) {
    return (
      <p className="stub-fine">
        <Check size={18} strokeWidth={2.2} aria-hidden="true" />
        InvoiceCraft has found nothing missing. The amounts and the tax are for you to check.
      </p>
    );
  }
  return (
    <ul className="findings" translate="no">
      {findings.map((finding) => (
        <li key={finding.id}>
          <button type="button" onClick={() => onFinding(finding)}>
            <CircleAlert size={18} strokeWidth={1.9} aria-hidden="true" />
            <span>{finding.text}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

export function Formats({ doc, onFormats }: Pick<Props, "doc" | "onFormats">) {
  const lang = useLocale();
  const spoken = doc.language || lang;
  let language = spoken;
  try {
    language = new Intl.DisplayNames(lang, { type: "language" }).of(spoken) ?? spoken;
  } catch {
    // The code says enough.
  }
  return (
    <>
      <p className="stub-formats" translate="no">
        {[currencyName(doc.currency.code, lang), formatDate(doc.issueDate, doc.options.dateFormat, spoken), language].filter(Boolean).map((text) => (
          <span key={text}>
            <bdi>{text}</bdi>
          </span>
        ))}
      </p>
      <button type="button" className="text-button" onClick={onFormats}>
        Change currency or language
      </button>
    </>
  );
}

export function NextSteps({ next }: Pick<Props, "next">) {
  return (
    <ul className="next-steps">
      {next.map(({ id, title, icon: Icon, run }) => (
        <li key={id}>
          <button type="button" onClick={run}>
            <Icon size={18} strokeWidth={1.9} aria-hidden="true" />
            <span>{title}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
