"use client";

import { Download, Minus, PenLine, Plus } from "lucide-react";
import { useState } from "react";
import { languages } from "@/app/language";
import { t } from "@/i18n";
import { fileName, save, toast } from "@/kit";
import { CURRENCIES, currencyName, currencyStyle } from "@/lib/currencies";
import { ZERO, computeTotals, formatMoney, formatPercent, parseDecimal, reformatAmount } from "@/lib/money";
import { documentPdf, warmUpPdf } from "@/lib/pdf-export";
import type { InvoiceDocument, LineItem } from "@/lib/types";
import { localizedDocument } from "@/lib/builtins";
import { buildDocView, documentFileName } from "@/lib/view-model";
import { loadWords, type Words } from "@/lib/words";
import { TypedNumber } from "@/paper/edit";
import { Rolling } from "@/parts/Rolling";
import { ShortSelect } from "@/parts/ShortSelect";
import { useTake } from "./take";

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
  const take = useTake();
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

  return (
    <section className="open-invoice" aria-label={t("An invoice you can change")}>
      <div className="open-sheet" translate="no" lang={words.lang} dir={view.rtl ? "rtl" : "ltr"}>
        <header className="open-head">
          <div className="open-from">
            <strong>
              <bdi>{view.business.name}</bdi>
            </strong>
            <span>
              <bdi>{view.business.lines.slice(1, 3).join(", ")}</bdi>
            </span>
          </div>
          <strong className="open-kind">{view.title}</strong>
        </header>

        <dl className="open-facts">
          <div>
            <dt>{view.labels.billTo}</dt>
            <dd>
              <bdi>
                <strong>{view.client.name}</strong>, {view.client.lines.slice(1, 3).join(", ")}
              </bdi>
            </dd>
          </div>
          <div>
            <dt>{view.labels.number}</dt>
            <dd>
              <bdi>{view.number}</bdi>
            </dd>
          </div>
          {view.meta.map((entry) => (
            <div key={entry.key}>
              <dt>{entry.label}</dt>
              <dd>{entry.value}</dd>
            </div>
          ))}
          <div className="open-language">
            <dt>{words.t("Language")}</dt>
            <dd>
              <ShortSelect label={t("Language of the invoice")} shown={languages[language as keyof typeof languages] ?? language} value={language} onValue={speak}>
                {Object.entries(languages).map(([code, name]) => (
                  <option key={code} value={code} lang={code}>
                    {name}
                  </option>
                ))}
              </ShortSelect>
            </dd>
          </div>
        </dl>

        <h1>
          <bdi>{view.subject}</bdi>
        </h1>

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
                    <strong>
                      <bdi>{line.description}</bdi>
                    </strong>
                    <small>
                      <bdi>{line.details}</bdi>
                    </small>
                  </span>
                  <span role="cell" className="open-quantity fits">
                    <button type="button" className="open-step" aria-label={t("One less: {line}", { line: line.description })} onClick={() => count(item, -1)}>
                      <Minus size={18} strokeWidth={2} aria-hidden="true" />
                    </button>
                    <TypedNumber className="open-number" field="quantity" value={item.quantity} shown={line.quantity} label={t("Quantity: {line}", { line: line.description })} format={format} onChange={(quantity) => setLine(item.id, { quantity })} />
                    <button type="button" className="open-step" aria-label={t("One more: {line}", { line: line.description })} onClick={() => count(item, 1)}>
                      <Plus size={18} strokeWidth={2} aria-hidden="true" />
                    </button>
                  </span>
                  <span role="cell" className="open-price fits">
                    <TypedNumber className="open-number" field="unitPrice" value={item.unitPrice} shown={line.plainPrice} label={t("Price: {line}", { line: line.description })} format={format} onChange={(unitPrice) => setLine(item.id, { unitPrice })} />
                  </span>
                  <span role="cell" className="open-amount fits">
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
                {/* Said right next to it, so that nobody tries to pay the clockmaker. */}
                <figcaption>{words.t("Sample payment code")}</figcaption>
              </figure>
            )}
            <div className="open-pitch">
              <p>{words.t("Write invoices, quotations and proformas on the paper itself. Free, without an account, and nothing leaves your browser.")}</p>
              <div className="open-actions">
                <button type="button" className="btn btn-main" onClick={download} onPointerEnter={warmUpPdf} onFocus={warmUpPdf} aria-disabled={making}>
                  <Download size={19} strokeWidth={2} aria-hidden="true" />
                  {making ? t("Making the PDF") : t("Download this invoice")}
                </button>
                <button type="button" className="btn" onClick={() => take(doc)}>
                  <PenLine size={18} strokeWidth={2} aria-hidden="true" />
                  {t("Open it in the editor")}
                </button>
              </div>
            </div>
          </div>

          <dl className="open-sums">
            <div>
              <dt>{words.t("Subtotal")}</dt>
              <dd className="fits">
                <Rolling value={plain(totals.subtotal)} />
              </dd>
            </div>
            <div>
              <dt>
                <span aria-hidden="true">{localizedDocument(doc, words).taxes[0].name}</span>
                <TypedNumber className="open-number open-percent" field="tax" value={tax.rate} shown={formatPercent(parseDecimal(tax.rate) ?? ZERO, format).replace("%", "")} label={t("Tax in percent")} onChange={(rate) => onChange({ ...doc, taxes: [{ ...tax, rate }] })} />
                <span aria-hidden="true">%</span>
              </dt>
              <dd className="fits">
                <Rolling value={plain(totals.taxTotal)} />
              </dd>
            </div>
            <div className="open-total">
              <dt>
                <span>{view.labels.total}</span>
                <ShortSelect label={t("Currency of the invoice")} shown={doc.currency.code} value={doc.currency.code} onValue={(code) => restyle(code, doc.language)}>
                  {CURRENCIES.map(({ code }) => (
                    <option key={code} value={code}>
                      {`${code} ${currencyName(code, words.lang)}`}
                    </option>
                  ))}
                </ShortSelect>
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
