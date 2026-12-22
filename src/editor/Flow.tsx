"use client";

import { Ellipsis, Minus, Pencil, Plus } from "lucide-react";
import { type KeyboardEvent, type ReactNode, use } from "react";
import { t } from "@/i18n";
import { ZERO, parseDecimal } from "@/lib/money";
import type { LineItem } from "@/lib/types";
import type { DocView } from "@/lib/view-model";
import { Region, TypedNumber, TypedText } from "@/paper/edit";
import { isLongLine } from "@/paper/measure";
import { ToolsContext } from "@/paper/tools";
import { Rolling } from "@/parts/Rolling";

const Pen = () => <Pencil className="flow-pen" size={17} strokeWidth={1.9} aria-hidden="true" />;

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <div className="flow-label">{label}</div>
      <div className="flow-value">{children}</div>
      <Pen />
    </div>
  );
}

const Missing = ({ children }: { children: string }) => <span className="flow-missing">{children}</span>;

/** A name with the start of its address. The sheet has all of it. */
function Who({ party, missing }: { party: DocView["client"]; missing: string }) {
  return (
    <>
      {party.name ? (
        <strong>
          <bdi>{party.name}</bdi>
        </strong>
      ) : (
        <Missing>{missing}</Missing>
      )}
      {party.lines.length > 0 && (
        <small>
          <bdi>{party.lines.slice(0, 3).join(", ")}</bdi>
        </small>
      )}
    </>
  );
}

/**
 * The document on a phone. A sheet of A4 is unreadable there, so its parts run below each other in large type
 * and open the same fields. The sheet itself is one tap away.
 */
export function Flow({ view }: { view: DocView }) {
  const tools = use(ToolsContext);
  if (!tools) return null;
  const { doc } = tools;
  return (
    <div className="flow" translate="no" lang={view.lang} dir={view.rtl ? "rtl" : "ltr"}>
      <Region part="details" label={t("Edit number and dates")}>
        <div className="flow-head">
          <strong className="flow-title">{view.title}</strong>
          <bdi>{view.number || <Missing>{t("No number yet")}</Missing>}</bdi>
        </div>
        <dl className="flow-dates">
          {view.meta.map((entry) => (
            <div key={entry.key}>
              <dt>{entry.label}</dt>
              <dd>{entry.value}</dd>
            </div>
          ))}
        </dl>
        <Pen />
      </Region>
      <Region part="business" label={t("Edit your details")}>
        <Row label={view.copy.from}>
          {/* eslint-disable-next-line @next/next/no-img-element -- a small picture from the browser's own storage */}
          {view.logo && <img src={view.logo} alt="" className="flow-logo" />}
          <Who party={view.business} missing={t("Your name or company")} />
        </Row>
      </Region>
      <Region part="client" label={t("Edit the client")}>
        <Row label={view.labels.billTo}>
          <Who party={view.client} missing={t("Who is it for?")} />
        </Row>
      </Region>

      <TypedText single field="subject" label={t("Subject")} placeholder={t("What is it about?")} onChange={(subject) => tools.set({ subject }, "subject")} style={{ fontFamily: "var(--display)", fontWeight: 700, fontSize: "1.45rem", lineHeight: 1.2, margin: "18px 0 10px" }}>
        {doc.subject}
      </TypedText>

      <div className="flow-lines">
        {doc.items.map((item, index) => (
          <FlowLine key={item.id} item={item} index={index} view={view} />
        ))}
        <button type="button" className="btn btn-small flow-add" onClick={() => tools.addLine()}>
          <Plus size={18} strokeWidth={2} aria-hidden="true" />
          {t("Add a line")}
        </button>
      </div>

      <Region part="totals" label={t("Edit tax, discount and what has been paid")}>
        <dl className="flow-sums">
          {view.summary.map((row) => (
            <div key={row.key} className={`flow-${row.kind}`}>
              <dt>{row.label}</dt>
              <dd className="fits">
                <Rolling value={row.kind === "total" || row.kind === "balance" ? row.value : row.plain} />
              </dd>
            </div>
          ))}
        </dl>
        <Pen />
      </Region>

      {(doc.type !== "quote" || view.payment.length > 0) && (
        <Region part="payment" label={t("Edit payment details")}>
          <Row label={view.copy.payment}>
            {view.payment.length || view.paymentLink ? (
              <>
                {view.payment.map((entry) => (
                  <span key={entry.label} className="flow-pay">
                    <bdi>{entry.value}</bdi>
                  </span>
                ))}
                {view.paymentLink && <span className="flow-pay">{view.paymentLink}</span>}
                {view.code && <small>{t("With a payment code for banking apps")}</small>}
              </>
            ) : (
              <Missing>{t("Add your bank details")}</Missing>
            )}
          </Row>
        </Region>
      )}
      <div className="flow-text">
        <div className="flow-label">{view.copy.notes}</div>
        <TypedText field="notes" label={t("Notes")} placeholder={t("Add a note")} onChange={(notes) => tools.set({ notes }, "notes")}>
          {doc.notes}
        </TypedText>
      </div>
      <div className="flow-text">
        <div className="flow-label">{view.copy.terms}</div>
        <TypedText field="terms" label={t("Terms & conditions")} placeholder={t("Add terms")} onChange={(terms) => tools.set({ terms }, "terms")}>
          {doc.terms}
        </TypedText>
      </div>
    </div>
  );
}

function FlowLine({ item, index, view }: { item: LineItem; index: number; view: DocView }) {
  const tools = use(ToolsContext);
  const shown = view.items[index];
  if (!tools || !shown) return null;
  const format = tools.doc.currency.numberFormat;
  const place = { line: index + 1 };
  const set = (patch: Partial<LineItem>, field: string) => tools.setLine(item.id, patch, `line-${item.id}-${field}`);
  const count = (by: number) => {
    const next = (parseDecimal(item.quantity, format) ?? ZERO).plus(by);
    const text = (next.isNegative() ? ZERO : next).toFixed();
    set({ quantity: /-comma$/.test(format) ? text.replace(".", ",") : text }, "quantity");
  };
  const toNumbers = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    event.currentTarget.closest(".flow-line")?.querySelector<HTMLInputElement>('[data-field="quantity"]')?.focus();
  };
  return (
    <div className={isLongLine(shown.plainPrice, shown.plainAmount) ? "flow-line is-long" : "flow-line"} data-line={item.id}>
      <div className="flow-words">
        <TypedText single field="description" label={t("Description of line {line}", place)} placeholder={t("What did you do?")} onKeyDown={toNumbers} onChange={(description) => set({ description }, "description")} style={{ fontWeight: 600 }}>
          {item.description}
        </TypedText>
        <TypedText field="details" label={t("Details of line {line}", place)} placeholder={t("Details")} onChange={(details) => set({ details }, "details")} style={{ fontSize: "0.94rem", color: "var(--muted)" }}>
          {item.details}
        </TypedText>
      </div>
      <button type="button" className="icon-button flow-more" aria-label={t("Tax, discount and order of line {line}", place)} onClick={(event) => tools.openLine(item.id, event.currentTarget)}>
        <Ellipsis size={20} strokeWidth={2} aria-hidden="true" />
      </button>
      <div className="flow-count">
        <button type="button" aria-label={t("One less in line {line}", place)} onClick={() => count(-1)}>
          <Minus size={18} strokeWidth={2} aria-hidden="true" />
        </button>
        <TypedNumber className="flow-number" field="quantity" format={format} value={item.quantity} shown={item.quantity.trim() ? shown.quantity : ""} placeholder="0" label={t("Quantity of line {line}", place)} onChange={(quantity) => set({ quantity }, "quantity")} />
        <button type="button" aria-label={t("One more in line {line}", place)} onClick={() => count(1)}>
          <Plus size={18} strokeWidth={2} aria-hidden="true" />
        </button>
      </div>
      <div className="flow-price fits">
        <TypedNumber className="flow-number" field="unitPrice" format={format} value={item.unitPrice} shown={item.unitPrice.trim() ? shown.plainPrice : ""} placeholder="0" label={t("Price of line {line}", place)} onChange={(unitPrice) => set({ unitPrice }, "unitPrice")} />
      </div>
      <div className="flow-amount fits">
        <Rolling value={shown.plainAmount} />
        {shown.discount && <small>−{shown.discount}</small>}
      </div>
    </div>
  );
}
