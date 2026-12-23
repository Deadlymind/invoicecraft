"use client";

import { type CSSProperties, useState } from "react";
import { plural, t } from "@/i18n";
import { type ClientFigures, type Figures, type MonthFigures, scaleFor } from "@/lib/ledger";
import { type Dec, formatMoney } from "@/lib/money";
import type { CurrencySettings } from "@/lib/types";
import { breadth, widest } from "@/paper/measure";
import { Amount } from "@/parts/Rolling";
import { useLocale } from "@/use-locale";
import type { Picked } from "./Overview";

interface Props {
  months: MonthFigures[];
  clients: ClientFigures[];
  currency: CurrencySettings;
  picked: Picked;
  onPick?: (picked: Picked) => void;
}

const PARTS = ["paid", "open", "late"] as const;
const NAMES = { paid: "Paid", open: "Open", late: "Late" } as const;

export function monthName(month: string, lang: string, style: "short" | "long" = "short"): string {
  const date = new Date(`${month}-01T00:00:00Z`);
  return new Intl.DateTimeFormat(lang, style === "long" ? { month: "long", year: "numeric", timeZone: "UTC" } : { month: "short", timeZone: "UTC" }).format(date);
}

function Legend() {
  return (
    <ul className="legend">
      {PARTS.map((part) => (
        <li key={part}>
          <i className={`ink is-${part}`} aria-hidden="true" />
          <span>{t(NAMES[part])}</span>
        </li>
      ))}
    </ul>
  );
}

const share = (value: Dec, top: number): string => `${Math.max(0, Math.min(100, (value.toNumber() / top) * 100))}%`;

/** The stacked parts of one bar. What is zero leaves no gap behind. */
function Stack({ figures, top }: { figures: Figures; top: number }) {
  return (
    <span className="stack" aria-hidden="true">
      {PARTS.map((part) => figures[part].greaterThan(0) && <span key={part} className={`ink is-${part}`} style={{ "--share": share(figures[part], top) } as CSSProperties} />)}
    </span>
  );
}

const inWords = (name: string, figures: Figures, currency: CurrencySettings): string =>
  t("{name}: {invoiced} invoiced, {paid} paid, {open} open, {late} late", {
    name,
    invoiced: formatMoney(figures.invoiced, currency),
    paid: formatMoney(figures.paid, currency),
    open: formatMoney(figures.open, currency),
    late: formatMoney(figures.late, currency),
  });

/** Twelve bars. Pointing at one shows its sums, and pressing it shows its documents below. */
export function Months({ months, currency, picked, onPick }: Props) {
  const lang = useLocale();
  const [at, setAt] = useState<number | null>(null);
  const scale = scaleFor(Math.max(...months.map((month) => month.invoiced.toNumber())));
  const top = scale[scale.length - 1];
  // "2K" up to thousands of billions, and beyond that "2E16", which still fits beside the chart.
  const tick = new Intl.NumberFormat(lang, { notation: top < 1e15 ? "compact" : "scientific", maximumFractionDigits: 1 });
  const labels = scale.map((value) => tick.format(value));
  const names = months.map(({ month }) => monthName(month, lang));
  const shown = at === null ? null : months[at];
  return (
    <figure translate="no" aria-label={t("Invoiced by month")} style={{ "--ticks": Math.max(...labels.map(breadth)).toFixed(2) } as CSSProperties}>
      <Legend />
      <div className="plot" onPointerLeave={() => setAt(null)}>
        {scale.map((value, i) => (
          <span key={value} className="tick" style={{ bottom: `${(value / top) * 100}%` }} aria-hidden="true">
            <span>{labels[i]}</span>
          </span>
        ))}
        <div className="bars">
          {months.map((month, i) => {
            const empty = month.invoices === 0;
            const chosen = picked.month === month.month;
            return (
              <button
                key={month.month}
                type="button"
                className="bar"
                data-month={month.month}
                aria-label={inWords(monthName(month.month, lang, "long"), month, currency)}
                aria-pressed={onPick ? chosen : undefined}
                disabled={empty}
                onPointerEnter={() => setAt(i)}
                onFocus={() => setAt(i)}
                onBlur={() => setAt(null)}
                onClick={() => (onPick ? onPick(chosen ? {} : { month: month.month }) : setAt(i))}
              >
                <Stack figures={month} top={top} />
              </button>
            );
          })}
        </div>
        {shown && at !== null && shown.invoices > 0 && (
          <div className={`chart-tip ${at > months.length / 2 ? "is-end" : ""}`} style={{ "--at": (at + 0.5) / months.length } as CSSProperties} aria-hidden="true">
            <strong>{monthName(shown.month, lang, "long")}</strong>
            {PARTS.filter((part) => shown[part].greaterThan(0)).map((part) => (
              <span key={part}>
                <i className={`ink is-${part}`} />
                {t(NAMES[part])}
                <b>
                  <Amount>{formatMoney(shown[part], currency)}</Amount>
                </b>
              </span>
            ))}
            <span className="tip-total">
              {plural(shown.invoices, "{count} invoice", "{count} invoices")}
              <b>
                <Amount>{formatMoney(shown.invoiced, currency)}</Amount>
              </b>
            </span>
          </div>
        )}
      </div>
      <div className="month-names" aria-hidden="true" style={{ "--widest": widest(names).toFixed(2) } as CSSProperties}>
        {months.map(({ month }, i) => (
          <span key={month}>
            {names[i]}
            {(i === 0 || month.endsWith("-01")) && <small>{month.slice(0, 4)}</small>}
          </span>
        ))}
      </div>
    </figure>
  );
}

const MOST = 7;

/** Who the money comes from, largest first. */
export function Clients({ clients, currency, picked, onPick }: Props) {
  const shown = clients.slice(0, MOST);
  const rest = clients.slice(MOST);
  const top = Math.max(...clients.map((client) => client.invoiced.toNumber()), 0.01);
  return (
    <figure className="clients" translate="no" aria-label={t("Invoiced by client")}>
      <Legend />
      <ul>
        {shown.map((client) => {
          const name = client.name || t("No client");
          const chosen = picked.client === client.name;
          const inside = (
            <>
              <span className="client-name">{name}</span>
              <Stack figures={client} top={top} />
              <span className="client-sum">
                <Amount>{formatMoney(client.invoiced, currency)}</Amount>
              </span>
            </>
          );
          return (
            <li key={client.name}>
              {onPick ? (
                <button type="button" className="client" aria-label={inWords(name, client, currency)} aria-pressed={chosen} onClick={() => onPick(chosen ? {} : { client: client.name })}>
                  {inside}
                </button>
              ) : (
                <div className="client">{inside}</div>
              )}
            </li>
          );
        })}
      </ul>
      {rest.length > 0 && (
        <p className="hint">
          {plural(rest.length, "And {count} more client with {amount}", "And {count} more clients with {amount}", { amount: formatMoney(rest.reduce((sum, client) => sum.plus(client.invoiced), rest[0].invoiced.times(0)), currency) })}
        </p>
      )}
    </figure>
  );
}

/** The same figures to read, for everybody who prefers numbers or cannot see the bars. */
export function YearTable({ months, currency }: Props) {
  const lang = useLocale();
  const plain = (value: Dec) => !value.isZero() && <Amount>{formatMoney(value, currency, { showSymbol: false })}</Amount>;
  return (
    <div className="year-table" translate="no" tabIndex={0} role="region" aria-label={t("Invoiced by month")}>
      <table>
        <thead>
          <tr>
            <th scope="col">{t("Month")}</th>
            <th scope="col">{t("Paid")}</th>
            <th scope="col">{t("Open")}</th>
            <th scope="col">{t("Late")}</th>
            <th scope="col">{t("Invoiced in {currency}", { currency: currency.code })}</th>
          </tr>
        </thead>
        <tbody>
          {months.map((month) => (
            <tr key={month.month}>
              <th scope="row">{monthName(month.month, lang, "long")}</th>
              <td>{plain(month.paid)}</td>
              <td>{plain(month.open)}</td>
              <td>{plain(month.late)}</td>
              <td>{plain(month.invoiced)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
