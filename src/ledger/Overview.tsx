"use client";

import { type CSSProperties, useMemo, useState } from "react";
import { t } from "@/i18n";
import { currencySettingsFor } from "@/lib/currencies";
import { monthOf } from "@/lib/dates";
import { type Entry, counts, currenciesOf, monthsUpTo, summarise, yearsOf } from "@/lib/ledger";
import { formatMoney, ZERO } from "@/lib/money";
import type { CurrencySettings } from "@/lib/types";
import { Segments, SelectField } from "@/parts/Fields";
import { Rolling } from "@/parts/Rolling";
import { Clients, Months, YearTable } from "./Chart";
import "./ledger.css";

/** What was picked in the chart, to look at its documents. */
export interface Picked {
  month?: string;
  client?: string;
}

interface Props {
  entries: readonly Entry[];
  today: string;
  picked?: Picked;
  onPick?: (picked: Picked) => void;
}

const RECENT = "recent";

/** What was invoiced, what came in and what is still out: as a sum that adds up, and month by month. */
export function Overview({ entries, today, picked = {}, onPick }: Props) {
  const [period, setPeriod] = useState(RECENT);
  const [wanted, setCurrency] = useState("");
  const [face, setFace] = useState<"months" | "clients" | "table">("months");
  const currencies = useMemo(() => currenciesOf(entries), [entries]);
  const code = currencies.includes(wanted) ? wanted : (currencies[0] ?? "EUR");
  const years = useMemo(() => yearsOf(entries), [entries]);
  const chosen = years.includes(period) ? period : RECENT;
  const months = useMemo(() => monthsUpTo(chosen === RECENT ? monthOf(today) : `${chosen}-12`), [chosen, today]);
  const summary = useMemo(() => summarise(entries, code, months), [entries, code, months]);
  const currency = useMemo(() => settingsOf(entries, code), [entries, code]);
  // Money that is still out from before these months must not be forgotten.
  const older = useMemo(() => entries.filter((entry) => counts(entry) && entry.doc.currency.code === code && entry.month < months[0]).reduce((sum, entry) => sum.plus(entry.open), ZERO), [entries, code, months]);
  const money = (value: typeof ZERO) => formatMoney(value, currency);
  const chart = { months: summary.months, clients: summary.clients, currency, picked, onPick };

  return (
    <div className="overview">
      <div className="sums">
        <div className="sums-choices">
          <SelectField
            asWritten
            label="Period"
            value={chosen}
            onValue={setPeriod}
            options={[{ value: RECENT, label: t("Last 12 months") }, ...years.map((year) => ({ value: year, label: year }))]}
          />
          {currencies.length > 1 && <SelectField asWritten label="Currency" value={code} onValue={setCurrency} options={currencies.map((value) => ({ value, label: value }))} />}
        </div>
        <dl className="sum-column">
          {(["paid", "open", "late"] as const).map((key) => (
            <div key={key}>
              <dt>
                <i className={`ink is-${key}`} aria-hidden="true" />
                <span>{key === "paid" ? "Paid" : key === "open" ? "Open" : "Late"}</span>
              </dt>
              <dd>
                <Rolling value={money(summary[key])} />
              </dd>
            </div>
          ))}
          <div className="sum-total">
            <dt>Invoiced</dt>
            <dd style={{ "--letters": money(summary.invoiced).length } as CSSProperties}>
              <Rolling value={money(summary.invoiced)} />
            </dd>
          </div>
        </dl>
        {!older.isZero() && (
          <p className="hint" translate="no">
            {t("Another {amount} is still open from before.", { amount: money(older) })}
          </p>
        )}
      </div>
      <div className="chart">
        <Segments
          label="Show the figures"
          value={face}
          onValue={setFace}
          options={[
            { value: "months", label: "By month" },
            { value: "clients", label: "By client" },
            { value: "table", label: "As a table" },
          ]}
        />
        {summary.invoices === 0 ? (
          <p className="chart-empty">
            <strong>Nothing was invoiced in this time.</strong>
            <span>A document counts as soon as it is an invoice and marked as sent or paid.</span>
          </p>
        ) : face === "months" ? (
          <Months {...chart} />
        ) : face === "clients" ? (
          <Clients {...chart} />
        ) : (
          <YearTable {...chart} />
        )}
      </div>
    </div>
  );
}

/** Amounts are written the way they are on the newest document in that currency. */
export function settingsOf(entries: readonly Entry[], code: string): CurrencySettings {
  const newest = entries.reduce<Entry | null>((last, entry) => (entry.doc.currency.code === code && (!last || entry.doc.updatedAt > last.doc.updatedAt) ? entry : last), null);
  return newest?.doc.currency ?? currencySettingsFor(code);
}
