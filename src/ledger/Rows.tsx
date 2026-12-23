"use client";

import { ArrowDownUp, Check, ChevronDown, ChevronUp, Download, Ellipsis } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { plural, t } from "@/i18n";
import { formatDate } from "@/lib/dates";
import { docTypeLabel } from "@/lib/defaults";
import { type Entry, type SortKey, type Standing, counts, sortEntries } from "@/lib/ledger";
import { type Dec, formatMoney, ZERO } from "@/lib/money";
import { setDocumentStatus } from "@/lib/store";
import type { DocumentStatus } from "@/lib/types";
import { menuOf, useActions } from "@/editor/actions";
import { downloadPdf, sayWhy } from "@/parts/files";
import { sayWithUndo } from "@/parts/undo";
import { usePhone, useTight } from "@/parts/hooks";
import { Menu, MenuItem } from "@/parts/Menu";
import { Amount } from "@/parts/Rolling";
import { STANDING_ICONS, StandingMark } from "@/parts/Standing";
import { useLocale } from "@/use-locale";
import { settingsOf } from "./Overview";

/** Groups of the ledger, in the order in which they need attention. */
const GROUPS: Record<Standing, string> = {
  late: "Late",
  open: "Open",
  waiting: "Waiting for an answer",
  draft: "Drafts",
  accepted: "Accepted",
  expired: "No longer valid",
  paid: "Paid",
  cancelled: "Cancelled",
};
const MANY = 100;

const nameOf = ({ doc }: Entry): string => `${t(docTypeLabel(doc.type))} ${doc.number}`.trim();
/** An example opens as a copy, a document of the visitor opens itself. */
const addressOf = (entry: Entry, example: boolean): string => (example ? `/editor/?sample=${encodeURIComponent(entry.doc.id)}` : `/editor/?id=${encodeURIComponent(entry.doc.id)}`);

function changeStatus(entry: Entry, status: DocumentStatus, message: string): void {
  try {
    sayWithUndo(message, setDocumentStatus(entry.doc.id, status), { about: entry.doc.id });
  } catch (error) {
    sayWhy(error, "Could not save the document.");
  }
}

interface RowsProps {
  entries: readonly Entry[];
  today: string;
  /** Made-up documents to look at. They open as copies, and have no menu. */
  example?: boolean;
  /** What happens when an open invoice is marked as paid. Without it there is no button for that. */
  onPaid?: (entry: Entry) => void;
}

export function Rows({ entries, today, example = false, onPaid }: RowsProps) {
  const phone = usePhone();
  const lang = useLocale();
  const [sort, setSort] = useState<{ key: SortKey; reversed: boolean }>({ key: "standing", reversed: false });
  const [most, setMost] = useState(MANY);
  const box = useTight();
  const sorted = useMemo(() => sortEntries(entries, sort.key, sort.reversed), [entries, sort]);
  const shown = sorted.slice(0, most);
  const grouped = sort.key === "standing";
  const by = (key: SortKey) => setSort((now) => (now.key === key ? { key, reversed: !now.reversed } : { key, reversed: false }));

  const more = sorted.length > shown.length && (
    <button type="button" className="btn btn-small rows-more" onClick={() => setMost((now) => now + MANY)}>
      {t("Show {count} more", { count: Math.min(MANY, sorted.length - shown.length) })}
    </button>
  );
  const groups: { heading: string; entries: Entry[] }[] = [];
  for (const entry of shown) {
    const heading = grouped ? GROUPS[entry.standing] : "";
    const last = groups.at(-1);
    if (last?.heading === heading) last.entries.push(entry);
    else groups.push({ heading, entries: [entry] });
  }

  if (phone) {
    return (
      <div translate="no">
        {groups.map((group) => (
          <section key={group.heading} aria-label={group.heading ? t(group.heading) : undefined}>
            {group.heading && <h2 className="row-group">{t(group.heading)}</h2>}
            <ul className="row-list">
              {group.entries.map((entry) => (
                <li key={entry.doc.id} className={example ? "row-item is-plain" : "row-item"}>
                  <Link href={addressOf(entry, example)} className="row-link">
                    <strong data-user-content>{entry.doc.client.name.trim() || t("No client yet")}</strong>
                  </Link>
                  <span className="row-amount">
                    <Amount>{formatMoney(entry.standing === "late" || entry.standing === "open" ? entry.open : entry.total, entry.doc.currency)}</Amount>
                  </span>
                  <span className="row-number">{nameOf(entry)}</span>
                  <StandingMark entry={entry} today={today} lang={lang} />
                  <PaidButton entry={entry} onPaid={onPaid} />
                  {!example && <RowTools entry={entry} />}
                </li>
              ))}
            </ul>
          </section>
        ))}
        <Sums entries={entries} phone />
        {more}
      </div>
    );
  }

  const head = (key: SortKey, label: string, className?: string) => {
    const active = sort.key === key;
    const Icon = !active ? ArrowDownUp : sort.reversed ? ChevronUp : ChevronDown;
    return (
      <th scope="col" className={className} aria-sort={active ? (sort.reversed ? "descending" : "ascending") : undefined}>
        <button type="button" onClick={() => by(key)}>
          {label}
          <Icon size={14} strokeWidth={2.2} aria-hidden="true" />
        </button>
      </th>
    );
  };
  return (
    <div translate="no" className="rows-sheet" ref={box}>
      <table className="rows">
        <thead>
          <tr>
            {head("date", t("Date"))}
            {head("number", t("Number"))}
            {head("client", t("Client"))}
            {head("standing", t("Where it stands"))}
            {head("amount", t("Total"), "money")}
            <th scope="col" className="money col-paid">
              {t("Paid")}
            </th>
            <th scope="col" className="money">
              {t("Open")}
            </th>
            {!example && (
              <th scope="col" className="col-tools">
                <span className="visually-hidden">{t("Actions")}</span>
              </th>
            )}
          </tr>
        </thead>
        {groups.map((group) => (
          <tbody key={group.heading}>
            {group.heading && (
              <tr className="row-group">
                <th colSpan={example ? 7 : 8} scope="rowgroup">
                  {t(group.heading)}
                </th>
              </tr>
            )}
            {group.entries.map((entry) => (
              <Row key={entry.doc.id} entry={entry} today={today} lang={lang} example={example} onPaid={onPaid} />
            ))}
          </tbody>
        ))}
        <Sums entries={entries} example={example} />
      </table>
      {more}
    </div>
  );
}

function PaidButton({ entry, onPaid }: { entry: Entry; onPaid: RowsProps["onPaid"] }) {
  if (!onPaid || (entry.standing !== "late" && entry.standing !== "open")) return null;
  return (
    // The next line moves up at once, so the second click of a double-click would pay that one as well.
    <button type="button" className="row-paid" onClick={(event) => event.detail < 2 && onPaid(entry)}>
      <Check size={15} strokeWidth={2.4} aria-hidden="true" />
      {t("Mark as paid")}
      <span className="visually-hidden">{entry.doc.number}</span>
    </button>
  );
}

function Row({ entry, today, lang, example, onPaid }: { entry: Entry; today: string; lang: string; example: boolean; onPaid: RowsProps["onPaid"] }) {
  const { doc, standing } = entry;
  const money = (value: Dec) => <Amount>{formatMoney(value, doc.currency)}</Amount>;
  const about = doc.subject.trim() || doc.items.find((item) => item.description.trim())?.description || "";
  const added = counts(entry);
  return (
    <tr className={`row is-${standing}`} data-number={doc.number}>
      <td className="col-date">{doc.issueDate ? formatDate(doc.issueDate, "D MMM YYYY", lang) : ""}</td>
      <td className="col-number">
        <Link href={addressOf(entry, example)} className="row-link" aria-label={`${nameOf(entry)}, ${doc.client.name.trim() || t("No client yet")}`}>
          {doc.number || t("No number yet")}
        </Link>
        {doc.type !== "invoice" && <small>{t(docTypeLabel(doc.type))}</small>}
      </td>
      <td className="col-client" data-user-content>
        {doc.client.name.trim() || <span className="quiet">{t("No client yet")}</span>}
        {about && <small>{about}</small>}
      </td>
      <td className="col-standing">
        <StandingMark entry={entry} today={today} lang={lang} />
        <PaidButton entry={entry} onPaid={onPaid} />
      </td>
      <td className={`money ${added ? "" : "quiet"}`}>{money(entry.total)}</td>
      <td className="money col-paid">{added && !entry.paid.isZero() && money(entry.paid)}</td>
      <td className="money">{added && !entry.open.isZero() && money(entry.open)}</td>
      {!example && (
        <td className="col-tools">
          <RowTools entry={entry} />
        </td>
      )}
    </tr>
  );
}

/** Closes the money columns below the last line, once for every currency. */
function Sums({ entries, phone = false, example = false }: { entries: readonly Entry[]; phone?: boolean; example?: boolean }) {
  const added = entries.filter(counts);
  const codes = [...new Set(added.map((entry) => entry.doc.currency.code))].sort();
  const sums = codes.map((code) => {
    const mine = added.filter((entry) => entry.doc.currency.code === code);
    const add = (key: "total" | "paid" | "open") => formatMoney(mine.reduce((sum, entry) => sum.plus(entry[key]), ZERO), settingsOf(mine, code));
    return { code, label: codes.length > 1 ? plural(mine.length, "{count} invoice in {currency}", "{count} invoices in {currency}", { currency: code }) : plural(mine.length, "{count} invoice", "{count} invoices"), total: add("total"), paid: add("paid"), open: add("open") };
  });
  const rest = entries.length - added.length;
  const note = rest > 0 ? t("Drafts, cancelled invoices, quotations and proformas are not added up.") : "";
  if (phone) {
    return (
      <div className="row-sums">
        {sums.map((sum) => (
          <p key={sum.code}>
            <span>{sum.label}</span>
            <b>
              <Amount>{sum.total}</Amount>
            </b>
          </p>
        ))}
        {note && <p className="hint">{note}</p>}
      </div>
    );
  }
  return (
    <tfoot>
      {sums.map((sum) => (
        <tr key={sum.code} className="row-sum">
          <th scope="row" colSpan={4}>
            {sum.label}
          </th>
          <td className="money">
            <Amount>{sum.total}</Amount>
          </td>
          <td className="money col-paid">
            <Amount>{sum.paid}</Amount>
          </td>
          <td className="money">
            <Amount>{sum.open}</Amount>
          </td>
          {!example && <td className="col-tools" />}
        </tr>
      ))}
      {note && (
        <tr>
          <td colSpan={example ? 7 : 8} className="hint">
            {note}
          </td>
        </tr>
      )}
    </tfoot>
  );
}

function RowTools({ entry }: { entry: Entry }) {
  const { doc } = entry;
  const name = nameOf(entry);
  return (
    <span className="row-tools">
      <button type="button" className="icon-button" aria-label={t("Download {document} as a PDF", { document: name })} title={t("Download PDF")} onClick={() => void downloadPdf(doc)}>
        <Download size={18} strokeWidth={1.9} aria-hidden="true" />
      </button>
      <Menu label={t("More actions for {document}", { document: name })} className="icon-button" button={<Ellipsis size={19} strokeWidth={2} aria-hidden="true" />}>
        <RowMenu entry={entry} />
      </Menu>
    </span>
  );
}

export const paidMessage = (entry: Entry): string => t("{document} is paid", { document: nameOf(entry) });
export const markAsPaid = (entry: Entry): void => changeStatus(entry, "paid", paidMessage(entry));

const always = () => true;

/** Only rendered while the menu is open. */
function RowMenu({ entry }: { entry: Entry }) {
  const router = useRouter();
  const { doc, standing } = entry;
  const address = `/editor/?id=${encodeURIComponent(doc.id)}`;
  const visit = (open: string) => () => router.push(`${address}&open=${open}`);
  const actions = useActions({ doc, flush: always, onReminder: visit("reminder"), onEInvoice: visit("e-invoice"), onFormats: visit("formats") });
  const steps: { status: DocumentStatus; standing: Standing; label: string; message: string }[] = [];
  const name = nameOf(entry);
  if (doc.status === "draft") steps.push({ status: "sent", standing: doc.type === "invoice" ? "open" : "waiting", label: t("Mark as sent"), message: t("{document} is marked as sent", { document: name }) });
  if (doc.type === "invoice" && standing !== "paid" && standing !== "cancelled") steps.push({ status: "paid", standing: "paid", label: t("Mark as paid"), message: paidMessage(entry) });
  if (doc.type !== "invoice" && (standing === "waiting" || standing === "expired")) steps.push({ status: "accepted", standing: "accepted", label: t("Mark as accepted"), message: t("{document} is accepted", { document: name }) });
  if (doc.status !== "draft") steps.push({ status: "draft", standing: "draft", label: t("Back to draft"), message: t("{document} is a draft again", { document: name }) });
  if (doc.status !== "cancelled" && doc.status !== "draft" && standing !== "paid") steps.push({ status: "cancelled", standing: "cancelled", label: t("Mark as cancelled"), message: t("{document} is cancelled", { document: name }) });
  return (
    <>
      {steps.map((step) => (
        <MenuItem key={step.status} icon={STANDING_ICONS[step.standing]} onSelect={() => changeStatus(entry, step.status, step.message)}>
          {step.label}
        </MenuItem>
      ))}
      <hr />
      {menuOf(doc, entry, actions)
        .filter((action) => action === null || !["print", "table", "formats", "defaults"].includes(action.id))
        .filter((action, i, all) => action !== null || all[i + 1])
        .map((action, i) =>
          action ? (
            <MenuItem key={action.id} icon={action.icon} danger={action.id === "delete"} onSelect={action.run}>
              {action.title}
            </MenuItem>
          ) : (
            <hr key={`line-${i}`} />
          ),
        )}
    </>
  );
}
