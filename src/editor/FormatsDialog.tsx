"use client";

import { languages } from "@/app/language";
import { t } from "@/i18n";
import { toast } from "@/kit";
import { CURRENCIES, NUMBER_FORMATS, currencyName, currencySettingsFor, currencyStyle, findCurrency } from "@/lib/currencies";
import { DATE_FORMATS, formatDate } from "@/lib/dates";
import { withCurrency, withLanguage } from "@/lib/documents";
import { formatMoney, parseDecimal, ZERO } from "@/lib/money";
import type { DateFormat, InvoiceDocument, NumberFormat, SymbolPosition } from "@/lib/types";
import { loadWords } from "@/lib/words";
import { Dialog } from "@/parts/Dialog";
import { SelectField, Switch, TextField } from "@/parts/Fields";
import { useLocale } from "@/use-locale";
import type { Edits } from "./useDocument";

const CUSTOM = "custom";
/** Amounts are printed from left to right. In a list of a page that runs the other way these two signs keep them so. */
const asPrinted = (amount: string) => `\u2066${amount}\u2069`;

/** How amounts, dates and words are written on this document. */
export function FormatsDialog({ doc, edits: { update, setOptions }, onClose }: { doc: InvoiceDocument; edits: Edits; onClose: () => void }) {
  const lang = useLocale();
  const { currency, options } = doc;
  const spoken = doc.language || lang;
  const setCurrency = (patch: Partial<typeof currency>, step?: string) => update((now) => withCurrency(now, { ...now.currency, ...patch }), step);
  const example = (settings: typeof currency) => formatMoney(parseDecimal("1234567.891") ?? ZERO, settings);
  const usual = findCurrency(currency.code) ? currencySettingsFor(currency.code).symbol : currency.symbol;
  return (
    <Dialog
      title="Currency, language and formats"
      onClose={onClose}
      footer={
        <button type="button" className="btn btn-main" onClick={onClose}>
          Done
        </button>
      }
    >
      <p className="formats-example">
        <span>Example:</span>{" "}
        <bdi dir="ltr" translate="no">
          {example(currency)}
        </bdi>
        <bdi translate="no">{formatDate(doc.issueDate, options.dateFormat, spoken)}</bdi>
      </p>
      <div className="fields">
        <SelectField
          asWritten
          label="Currency"
          value={findCurrency(currency.code) ? currency.code : CUSTOM}
          onValue={(code) => (code === CUSTOM ? setCurrency({ code: "XXX", symbol: "" }) : update((now) => withCurrency(now, currencyStyle(code, now.language || lang))))}
          options={[...CURRENCIES.map(({ code }) => ({ value: code, label: `${code} ${currencyName(code, lang)}` })), { value: CUSTOM, label: t("Custom currency…") }]}
        />
        <SelectField
          asWritten
          label="Language of the document"
          value={doc.language}
          onValue={(language) => {
            update((now) => withLanguage(now, language, lang));
            if (language) loadWords(language).catch(() => toast.error(t("The language could not be loaded. Check your connection and try again.")));
          }}
          options={[{ value: "", label: t("Same as the app") }, ...Object.entries(languages).map(([value, label]) => ({ value, label }))]}
        />
        <SelectField asWritten label="Number format" value={currency.numberFormat} onValue={(numberFormat: NumberFormat) => setCurrency({ numberFormat })} options={NUMBER_FORMATS.map(({ value, label }) => ({ value, label: asPrinted(label) }))} />
        <SelectField asWritten label="Date format" value={options.dateFormat} onValue={(dateFormat: DateFormat) => setOptions({ dateFormat })} options={DATE_FORMATS.map(({ value }) => ({ value, label: formatDate("2026-12-17", value, spoken) }))} />
        <TextField label="Currency code" translate="no" value={currency.code} onValue={(code) => setCurrency({ code: code.toUpperCase().slice(0, 6) }, "currency-code")} />
        <TextField
          label="Symbol"
          translate="no"
          value={currency.symbol}
          placeholder={currency.code}
          onValue={(symbol) => setCurrency({ symbol: symbol.slice(0, 6) }, "currency-symbol")}
          hint={currency.symbol !== usual ? t("Usually {symbol}", { symbol: usual }) : null}
        />
        <SelectField
          asWritten
          label="Symbol position"
          value={currency.symbolPosition}
          onValue={(symbolPosition: SymbolPosition) => setCurrency({ symbolPosition })}
          options={(["before", "after"] as const).map((value) => ({ value, label: asPrinted(formatMoney(parseDecimal("100") ?? ZERO, { ...currency, symbolPosition: value })) }))}
        />
        <SelectField
          asWritten
          label="Decimal places"
          value={String(currency.decimals)}
          onValue={(decimals) => setCurrency({ decimals: Number(decimals) })}
          options={[0, 1, 2, 3, 4].map((decimals) => ({ value: String(decimals), label: asPrinted(`${decimals} (${formatMoney(ZERO, { ...currency, decimals }, { showSymbol: false })})`) }))}
        />
        <div className="full plain-group">
          <Switch label="Show unit column when units are entered" checked={options.showUnitColumn} onValue={(showUnitColumn) => setOptions({ showUnitColumn })} />
          <Switch label="Show logo on document" checked={options.showLogo} onValue={(showLogo) => setOptions({ showLogo })} />
          <Switch label="Payment code for banking apps" checked={options.showPaymentCode} onValue={(showPaymentCode) => setOptions({ showPaymentCode })} />
          <Switch label="Print the stamp with the status" checked={options.showStamp} onValue={(showStamp) => setOptions({ showStamp })} />
        </div>
      </div>
    </Dialog>
  );
}
