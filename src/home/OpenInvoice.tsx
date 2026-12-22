"use client";

import { Download, Minus, PenLine, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { languages } from "@/app/language";
import { t } from "@/i18n";
import { fileName, save, toast } from "@/kit";
import { CURRENCIES, currencyName, currencyStyle } from "@/lib/currencies";
import { newId } from "@/lib/ids";
import { ZERO, computeTotals, formatMoney, formatPercent, parseDecimal, reformatAmount } from "@/lib/money";
import { documentPdf, warmUpPdf } from "@/lib/pdf-export";
import { getDocuments, saveDocument } from "@/lib/store";
import { nextDocumentNumber } from "@/lib/defaults";
import type { InvoiceDocument, LineItem } from "@/lib/types";
import { localizedDocument } from "@/lib/builtins";
import { buildDocView, documentFileName } from "@/lib/view-model";
import { loadWords, type Words } from "@/lib/words";
import { TypedNumber } from "@/paper/edit";
import { Rolling } from "@/parts/Rolling";

interface Props {
  doc: InvoiceDocument;
  words: Words;
  onChange: (doc: InvoiceDocument) => void;
  /** The line whose quantity is being changed by the page itself, once, to show what happens. */
  shown: string | null;
}

/**
 * The first screen: an invoice that lies open. It is the real thing, with the engine of the editor behind
 * it, set large enough to work on. Its subject line is the headline of the page.
 */
export function OpenInvoice({ doc, words, onChange, shown }: Props) {
  const router = useRouter();
  const [making, setMaking] = useState(false);
  const view = buildDocView(doc, words);
  const tax = doc.taxes[0];
  const format = doc.currency.numberFormat;
  const totals = computeTotals(doc);
  const language = doc.language || words.lang;

  const plain = (value: typeof ZERO) => formatMoney(value, doc.currency, { showSymbol: false });
  const setLine = (id: string, patch: Partial<LineItem>) => onChange({ ...doc, items: doc.items.map((item) => (item.id === id ? { ...item, ...patch } : item)) });
  /** Another currency or language brings its own way of writing amounts. What was typed keeps its value. */
  const restyle = (code: string, chosen: string) => {
    const currency = currencyStyle(code, chosen || words.lang);
    const items = doc.items.map((item) => ({ ...item, unitPrice: reformatAmount(item.unitPrice, format, currency.numberFormat), quantity: reformatAmount(item.quantity, format, currency.numberFormat) }));
    onChange({ ...doc, currency, language: chosen, items });
  };
  const speak = (chosen: string) => {
    restyle(doc.currency.code, chosen);
    loadWords(chosen).catch(() => toast.error(t("The language could not be loaded. Check your connection and try again.")));
  };
  const count = (item: LineItem, by: number) => {
    const next = (parseDecimal(item.quantity, format) ?? ZERO).plus(by);
    setLine(item.id, { quantity: (next.isNegative() ? ZERO : next).toFixed().replace(".", /-comma$/.test(format) ? "," : ".") });
  };

  const download = async () => {
    if (making) return;
    setMaking(true);
    try {
      save(await documentPdf(doc, words), fileName(documentFileName(doc, words), "pdf"));
    } catch {
      toast.error(t("The PDF could not be made."), { description: t("Check your connection and try again. The part that draws it has to be loaded once.") });
    } finally {
      setMaking(false);
    }
  };
  const openInEditor = () => {
    const mine = getDocuments();
    // Somebody who already has an invoice 42 gets the next number.
    const taken = mine.some((other) => other.type === doc.type && other.number === doc.number);
    try {
      const now = new Date().toISOString();
      const saved = saveDocument({ ...doc, id: newId(), number: taken ? nextDocumentNumber(doc.type, mine) : doc.number, status: "draft", createdAt: now });
      router.push(`/editor/?id=${saved.id}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("Could not save to browser storage."));
    }
  };

  return (
    <section className="open-invoice" aria-label={t("An invoice you can change")}>
      <div className="open-sheet" translate="no" lang={words.lang} dir={view.rtl ? "rtl" : "ltr"}>
        <header className="open-head">
          <div className="open-from">
            <strong>{view.business.name}</strong>
            <span>{view.business.lines.slice(1, 3).join(", ")}</span>
          </div>
          <div className="open-kind">
            <strong>{view.title}</strong>
            <bdi>{view.number}</bdi>
            <label className="open-select">
              <span className="visually-hidden">{t("Language of the invoice")}</span>
              <select value={language} onChange={(event) => speak(event.target.value)}>
                {Object.entries(languages).map(([code, name]) => (
                  <option key={code} value={code} lang={code}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </header>

        <dl className="open-facts">
          <div>
            <dt>{view.labels.billTo}</dt>
            <dd>
              <strong>{view.client.name}</strong>, {view.client.lines.slice(1, 3).join(", ")}
            </dd>
          </div>
          {view.meta.map((entry) => (
            <div key={entry.key}>
              <dt>{entry.label}</dt>
              <dd>{entry.value}</dd>
            </div>
          ))}
        </dl>

        <h1>{view.subject}</h1>

        <div className="open-table" role="table" aria-label={words.t("Line items")}>
          <div role="rowgroup">
            <div className="open-row open-row-head" role="row">
              <span role="columnheader">{view.copy.description}</span>
              <span role="columnheader">{view.copy.quantity}</span>
              <span role="columnheader">{view.copy.price}</span>
              <span role="columnheader">
                <span className="visually-hidden">{view.copy.amountIn}</span>
                <span aria-hidden="true">{view.copy.amount}</span>
              </span>
            </div>
          </div>
          <div role="rowgroup">
            {doc.items.map((item, index) => {
              const line = view.items[index];
              return (
                <div key={item.id} className="open-row" role="row" data-shown={shown === item.id || undefined}>
                  <span role="cell" className="open-what">
                    <strong>{line.description}</strong>
                    <small>{line.details}</small>
                  </span>
                  <span role="cell" className="open-quantity">
                    <button type="button" className="open-step" aria-label={t("One less: {line}", { line: line.description })} onClick={() => count(item, -1)}>
                      <Minus size={18} strokeWidth={2} aria-hidden="true" />
                    </button>
                    <TypedNumber className="open-number" field="quantity" value={item.quantity} shown={line.quantity} label={t("Quantity: {line}", { line: line.description })} format={format} onChange={(quantity) => setLine(item.id, { quantity })} />
                    <button type="button" className="open-step" aria-label={t("One more: {line}", { line: line.description })} onClick={() => count(item, 1)}>
                      <Plus size={18} strokeWidth={2} aria-hidden="true" />
                    </button>
                  </span>
                  <span role="cell" className="open-price">
                    <TypedNumber className="open-number" field="unitPrice" value={item.unitPrice} shown={line.plainPrice} label={t("Price: {line}", { line: line.description })} format={format} onChange={(unitPrice) => setLine(item.id, { unitPrice })} />
                  </span>
                  <span role="cell" className="open-amount">
                    <Rolling value={line.plainAmount} />
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="open-foot">
          <div className="open-notes">
            {view.code && (
              <figure className="open-code">
                <svg viewBox={`0 0 ${view.code.size} ${view.code.size}`} shapeRendering="crispEdges" role="img" aria-label={t("Payment code for banking apps")}>
                  <path d={view.code.path} fill="#000" />
                </svg>
                <figcaption>{view.copy.scan}</figcaption>
              </figure>
            )}
            <div className="open-pitch">
              <p>{words.t("Write invoices, quotations and proformas on the paper itself. Free, without an account, and nothing leaves your browser.")}</p>
              <div className="open-actions">
                <button type="button" className="btn btn-main" onClick={download} onPointerEnter={warmUpPdf} onFocus={warmUpPdf} aria-disabled={making}>
                  <Download size={19} strokeWidth={2} aria-hidden="true" />
                  {making ? t("Making the PDF") : t("Download this invoice")}
                </button>
                <button type="button" className="btn" onClick={openInEditor}>
                  <PenLine size={18} strokeWidth={2} aria-hidden="true" />
                  {t("Open it in the editor")}
                </button>
              </div>
            </div>
          </div>

          <dl className="open-sums">
            <div>
              <dt>{words.t("Subtotal")}</dt>
              <dd>
                <Rolling value={plain(totals.subtotal)} />
              </dd>
            </div>
            <div>
              <dt>
                <span aria-hidden="true">{localizedDocument(doc, words).taxes[0].name}</span>
                <TypedNumber className="open-number open-percent" field="tax" value={tax.rate} shown={formatPercent(parseDecimal(tax.rate) ?? ZERO, format).replace("%", "")} label={t("Tax in percent")} onChange={(rate) => onChange({ ...doc, taxes: [{ ...tax, rate }] })} />
                <span aria-hidden="true">%</span>
              </dt>
              <dd>
                <Rolling value={plain(totals.taxTotal)} />
              </dd>
            </div>
            <div className="open-total">
              <dt>
                <span>{view.labels.total}</span>
                <label className="open-select">
                  <span className="visually-hidden">{t("Currency of the invoice")}</span>
                  <select value={doc.currency.code} onChange={(event) => restyle(event.target.value, doc.language)}>
                    {CURRENCIES.map(({ code }) => (
                      <option key={code} value={code}>
                        {`${code} ${currencyName(code, words.lang)}`}
                      </option>
                    ))}
                  </select>
                </label>
              </dt>
              <dd>
                <Rolling value={view.total} />
              </dd>
            </div>
          </dl>
        </div>
      </div>
      <p className="visually-hidden" role="status">
        {t("Total: {amount}", { amount: view.total })}
      </p>
    </section>
  );
}
