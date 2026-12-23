"use client";

import { ArrowDown, ArrowUp, Copy, ImagePlus, Plus, Trash2, X } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { t } from "@/i18n";
import { toast } from "@/kit";
import { builtIn, editFields } from "@/lib/builtins";
import { ibanMessage } from "@/lib/checks";
import { addDaysIso, parseIsoDate } from "@/lib/dates";
import { DOC_TYPES, docTypeLabel, typeLabels } from "@/lib/defaults";
import { switchType } from "@/lib/documents";
import { checkIban, isBic, looksLikeIban, spacedIban } from "@/lib/iban";
import { newId } from "@/lib/ids";
import { LOGO_TYPES, processLogo } from "@/lib/image";
import { totalsOf } from "@/lib/ledger";
import { formatMoney, formatPercent, parseDecimal, ZERO } from "@/lib/money";
import { type NoCode, paymentCode } from "@/lib/payment-code";
import { numbersInUse, saveProfileFromDocument, startingProfile, useDocuments } from "@/lib/store";
import { REASONS } from "@/lib/tax";
import type { DocumentType, InvoiceDocument, Party, TaxRate, TaxReason } from "@/lib/types";
import { AreaField, NumberField, Segments, SelectField, Switch, TextField } from "@/parts/Fields";
import { sayWhy } from "@/parts/files";
import { sayWithUndo } from "@/parts/undo";
import { useLocale } from "@/use-locale";
import type { Edits } from "./useDocument";

/** The fields behind each part of the paper. They open where the part was clicked. */

interface Props {
  /** With the texts of InvoiceCraft in the language of the document. */
  doc: InvoiceDocument;
  edits: Edits;
}

/* Number and dates ---------------------------------------------------- */

export function DetailsPanel({ doc, edits: { set, update } }: Props) {
  const labels = typeLabels(doc.type);
  const backwards = parseIsoDate(doc.dueDate) && doc.dueDate < doc.issueDate;
  return (
    <div className="fields">
      <div className="full">
        <Segments
          label="Document type"
          value={doc.type}
          onValue={(type: DocumentType) => update((now) => switchType(now, type, numbersInUse(), startingProfile()))}
          options={DOC_TYPES.map(({ value, label }) => ({ value, label: value === "proforma" ? "Proforma" : label }))}
        />
      </div>
      <TextField label={labels.number} value={doc.number} onValue={(number) => set({ number }, "number")} translate="no" />
      <TextField label="Reference / PO number" value={doc.reference} onValue={(reference) => set({ reference }, "reference")} placeholder="Optional" />
      <TextField label={doc.type === "quote" ? "Date" : "Issue date"} type="date" value={doc.issueDate} onValue={(issueDate) => set({ issueDate }, "issueDate")} />
      <TextField label={labels.dueDate} type="date" value={doc.dueDate} onValue={(dueDate) => set({ dueDate }, "dueDate")} problem={backwards ? "This is before the document’s own date." : null} />
      <div className="full quick" role="group" aria-label={t("Days until then")}>
        {[0, 7, 14, 30, 60].map((days) => (
          <button key={days} type="button" className="chip" aria-pressed={doc.dueDate === addDaysIso(doc.issueDate, days)} disabled={!parseIsoDate(doc.issueDate)} onClick={() => set({ dueDate: addDaysIso(doc.issueDate, days) })}>
            {days ? t("+{days} days", { days }) : t("Same day")}
          </button>
        ))}
      </div>
      <TextField full label="Custom title" value={doc.title} onValue={(title) => set({ title }, "title")} placeholder={t(docTypeLabel(doc.type))} hint="e.g. “Tax Invoice” or “Estimate”." />
    </div>
  );
}

/* Sender and client ---------------------------------------------------- */

function PartyFields({ value, name, onChange }: { value: Party; name: string; onChange: (patch: Partial<Party>, step: string) => void }) {
  const text = (field: keyof Party, label: string) => ({ label, value: value[field], onValue: (next: string) => onChange({ [field]: next }, field) });
  return (
    <>
      <TextField full {...text("name", "Name")} placeholder={name} />
      <AreaField {...text("address", "Address")} rows={3} placeholder={t("Street\nCity, postcode\nCountry")} />
      <TextField {...text("contactName", "Contact person")} />
      <TextField {...text("email", "Email")} type="email" dir="ltr" />
      <TextField {...text("phone", "Phone")} type="tel" dir="ltr" />
      <TextField {...text("website", "Website")} dir="ltr" />
      <TextField full {...text("taxId", "Tax / VAT / registration number")} placeholder={t("e.g. VAT GB123456789")} hint="Printed exactly as you type it, so put the word it needs in front." />
    </>
  );
}

function LogoField({ doc, edits: { update, setBusiness } }: Props) {
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const take = async (picked: File | undefined) => {
    if (!picked) return;
    setBusy(true);
    try {
      const logo = await processLogo(picked);
      update((now) => ({ ...now, business: { ...now.business, logo }, options: { ...now.options, showLogo: true } }));
    } catch (error) {
      toast.error(t(error instanceof Error ? error.message : "Could not load the image."));
    } finally {
      setBusy(false);
    }
  };
  const { logo } = doc.business;
  return (
    <div className="full logo-field">
      {logo && (
        // eslint-disable-next-line @next/next/no-img-element -- a small picture from the browser's own storage
        <img src={logo} alt={t("Business logo")} />
      )}
      <button type="button" className="btn btn-small" disabled={busy} onClick={() => file.current?.click()}>
        <ImagePlus size={18} strokeWidth={1.9} aria-hidden="true" />
        {logo ? "Replace logo" : "Upload logo"}
      </button>
      {logo && (
        <button type="button" className="btn btn-small" onClick={() => setBusiness({ logo: "" })}>
          <X size={18} strokeWidth={1.9} aria-hidden="true" />
          Remove
        </button>
      )}
      <input
        ref={file}
        type="file"
        hidden
        accept={LOGO_TYPES}
        onChange={(event) => {
          void take(event.target.files?.[0]);
          event.target.value = "";
        }}
      />
      {!logo && <span className="hint">PNG, JPG, SVG or WebP up to 5 MB. Stored only in this browser.</span>}
    </div>
  );
}

export function saveDefaults(doc: InvoiceDocument): void {
  try {
    sayWithUndo(t("Saved as defaults"), saveProfileFromDocument(doc), { about: "defaults", description: t("New documents will start with these business, payment, tax, currency and design settings.") });
  } catch (error) {
    sayWhy(error, "Could not save defaults.");
  }
}

export function BusinessPanel({ doc, edits, onDefaults }: Props & { onDefaults: () => void }) {
  return (
    <div className="fields">
      <LogoField doc={doc} edits={edits} />
      <PartyFields value={doc.business} name={t("Your company or full name")} onChange={(patch, step) => edits.setBusiness(patch, `business-${step}`)} />
      <div className="full">
        <button type="button" className="text-button" onClick={onDefaults}>
          Save as defaults for new documents
        </button>
      </div>
    </div>
  );
}

export function ClientPanel({ doc, edits: { setClient, update } }: Props) {
  const documents = useDocuments();
  const known = useMemo(() => {
    const seen = new Map<string, Party>();
    for (const other of documents) {
      const name = other.client.name.trim();
      if (name && other.id !== doc.id && !seen.has(name.toLowerCase())) seen.set(name.toLowerCase(), other.client);
    }
    return [...seen.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [documents, doc.id]);
  const chosen = known.findIndex((client) => client.name === doc.client.name);
  return (
    <div className="fields">
      {known.length > 0 && (
        <SelectField
          full
          asWritten
          label="Saved clients"
          value={String(chosen)}
          onValue={(index) => {
            const client = known[Number(index)];
            if (client) update((now) => ({ ...now, client: { ...client } }));
          }}
          options={[{ value: "-1", label: t("Choose a client") }, ...known.map((client, i) => ({ value: String(i), label: client.name }))]}
        />
      )}
      <PartyFields value={doc.client} name={t("Client company or name")} onChange={(patch, step) => setClient(patch, `client-${step}`)} />
    </div>
  );
}

/* One line -------------------------------------------------------------- */

export function LinePanel({ doc, edits, id, onClose }: Props & { id: string; onClose: () => void }) {
  const lang = useLocale();
  const index = doc.items.findIndex((item) => item.id === id);
  const item = doc.items[index];
  if (!item) return <p>This line was removed.</p>;
  const line = totalsOf(doc).lines[index];
  const act = (run: () => void) => () => {
    run();
    onClose();
  };
  return (
    <div className="fields">
      <TextField label="Unit" value={item.unit} onValue={(unit) => edits.setLine(id, { unit }, `line-${id}-unit`)} placeholder={t("hrs, pcs…")} />
      <NumberField
        label="Discount %"
        value={item.discount}
        onValue={(discount) => edits.setLine(id, { discount }, `line-${id}-discount`)}
        hint={line.discountAmount.isZero() ? null : t("{amount} discount", { amount: formatMoney(line.discountAmount.negated(), doc.currency) })}
      />
      {doc.taxes.length > 0 && (
        <fieldset className="full plain-group">
          <legend>Apply taxes to this line</legend>
          {doc.taxes.map((tax) => (
            <Switch
              key={tax.id}
              label={`${tax.name || t("Tax")} ${formatPercent(parseDecimal(tax.rate) ?? ZERO, doc.currency.numberFormat, lang)}`}
              checked={item.taxIds.includes(tax.id)}
              onValue={(on) => edits.setLine(id, { taxIds: on ? [...item.taxIds, tax.id] : item.taxIds.filter((other) => other !== tax.id) })}
            />
          ))}
        </fieldset>
      )}
      <div className="full line-actions">
        <button type="button" className="btn btn-small" disabled={index === 0} onClick={() => edits.moveLine(id, -1)}>
          <ArrowUp size={18} strokeWidth={1.9} aria-hidden="true" />
          Move up
        </button>
        <button type="button" className="btn btn-small" disabled={index === doc.items.length - 1} onClick={() => edits.moveLine(id, 1)}>
          <ArrowDown size={18} strokeWidth={1.9} aria-hidden="true" />
          Move down
        </button>
        <button type="button" className="btn btn-small" onClick={act(() => edits.copyLine(id))}>
          <Copy size={18} strokeWidth={1.9} aria-hidden="true" />
          Duplicate
        </button>
        <button type="button" className="btn btn-small" onClick={act(() => edits.removeLine(id))}>
          <Trash2 size={18} strokeWidth={1.9} aria-hidden="true" />
          Remove
        </button>
      </div>
    </div>
  );
}

/* Tax, discount, fees and what has been paid ---------------------------- */

export function TotalsPanel({ doc, edits: { update, set } }: Props) {
  const { currency } = doc;
  const setTax = (id: string, patch: Partial<TaxRate>, step: string) => update((now) => ({ ...now, taxes: now.taxes.map((tax) => (tax.id === id ? editFields(tax, patch) : tax)) }), `tax-${id}-${step}`);
  const addTax = (part: Partial<TaxRate> = {}) =>
    update((now) => {
      const tax = builtIn<TaxRate>({ id: newId(), name: "Tax", rate: "", ...part }, "name");
      // A new rate applies to every line. Lines without it are switched off one by one.
      return { ...now, taxes: [...now.taxes, tax], items: now.items.map((item) => ({ ...item, taxIds: [...item.taxIds, tax.id] })) };
    });
  const isZero = (rate: string) => rate.trim() !== "" && (parseDecimal(rate)?.isZero() ?? false);
  const removeTax = (id: string) => update((now) => ({ ...now, taxes: now.taxes.filter((tax) => tax.id !== id), items: now.items.map((item) => ({ ...item, taxIds: item.taxIds.filter((other) => other !== id) })) }));
  const totals = totalsOf(doc);
  return (
    <div className="fields">
      <div className="full taxes">
        {doc.taxes.map((tax) => (
          <div key={tax.id} className="tax-row">
            <TextField label="Tax name" value={tax.name} onValue={(name) => setTax(tax.id, { name }, "name")} placeholder={t("VAT, GST, Sales tax…")} />
            <NumberField label="Tax rate" value={tax.rate} onValue={(rate) => setTax(tax.id, { rate }, "rate")} />
            <button type="button" className="icon-button" aria-label={t("Remove {tax}", { tax: tax.name || t("tax") })} onClick={() => removeTax(tax.id)}>
              <Trash2 size={18} strokeWidth={1.9} aria-hidden="true" />
            </button>
            {isZero(tax.rate) && (
              <SelectField
                full
                label="Why no tax is charged"
                value={tax.reason ?? ""}
                onValue={(reason: TaxReason | "") => setTax(tax.id, { reason: reason || undefined }, "reason")}
                options={[{ value: "", label: "Not said on the document" }, ...REASONS.map(({ value, label }) => ({ value, label }))]}
                hint="The reason stands below the sums and in the e-invoice."
              />
            )}
          </div>
        ))}
        <div className="line-actions">
          <button type="button" className="btn btn-small" onClick={() => addTax()}>
            <Plus size={18} strokeWidth={2} aria-hidden="true" />
            Add tax rate
          </button>
          {!doc.taxes.length && (
            <button type="button" className="btn btn-small" onClick={() => addTax({ rate: "0", reason: "reverse" })}>
              No tax, and say why
            </button>
          )}
        </div>
      </div>
      <NumberField label="Document discount" format={doc.discount.type === "fixed" ? currency.numberFormat : undefined} value={doc.discount.value} onValue={(value) => update((now) => ({ ...now, discount: { ...now.discount, value } }), "discount")} />
      <SelectField
        label="Discount type"
        value={doc.discount.type}
        onValue={(type) => update((now) => ({ ...now, discount: { ...now.discount, type } }))}
        options={[
          { value: "percent", label: t("Percent") },
          { value: "fixed", label: t("Amount in {currency}", { currency: currency.code }) },
        ]}
      />
      <NumberField label="Shipping & fees" format={currency.numberFormat} value={doc.shipping} onValue={(shipping) => set({ shipping }, "shipping")} hint="Not taxed." />
      {doc.type !== "quote" && (
        <NumberField
          label="Amount paid"
          format={currency.numberFormat}
          value={doc.amountPaid}
          onValue={(amountPaid) => set({ amountPaid }, "amountPaid")}
          hint="Deposits or part payments."
          problem={totals.total.greaterThan(0) && totals.balanceDue.isNegative() ? "This is more than the total." : null}
        />
      )}
      <p className="full hint">InvoiceCraft does not determine which taxes apply to you. Check local rules or ask an accountant.</p>
    </div>
  );
}

/* Bank details ---------------------------------------------------------- */

/** Why the payment code is not on the paper, and what would put it there. Nothing when it is not wanted. */
function codeNote(reason: NoCode): string | null {
  switch (reason) {
    case "off":
    case "quote":
    case "cancelled":
      return null;
    case "currency":
      return t("The payment code only works with euros.");
    case "no-account":
      return t("Enter an IBAN, and a payment code for banking apps appears on the paper.");
    case "not-iban":
      return t("The payment code needs an IBAN.");
    case "iban-country":
    case "iban-length":
    case "iban-checksum":
      // What is wrong with it stands at the field already.
      return t("The payment code appears as soon as the account number is right.");
    case "outside-sepa":
      return t("The payment code only works with accounts in the SEPA area.");
    case "needs-bic":
      return t("For an account in this country the payment code also needs the BIC.");
    case "bic":
      return t("The payment code appears as soon as the BIC is right.");
    case "no-name":
      return t("The payment code needs the name of the account holder.");
    case "nothing-due":
      return t("The payment code appears as soon as there is something to pay.");
    default:
      return t("The amount is too large for a payment code.");
  }
}

export function PaymentPanel({ doc, edits: { setPayment, setOptions } }: Props) {
  const { payment } = doc;
  const code = paymentCode(doc);
  const note = code.ok ? null : codeNote(code.reason);
  const iban = looksLikeIban(payment.accountNumber) ? checkIban(payment.accountNumber) : null;
  const text = (field: keyof typeof payment, label: string) => ({ label, value: payment[field], onValue: (next: string) => setPayment({ [field]: next }, `payment-${field}`) });
  return (
    <div className="fields">
      <TextField
        full
        {...text("accountNumber", "Account number / IBAN")}
        dir="ltr"
        spellCheck={false}
        problem={iban && !iban.ok ? ibanMessage(iban, t) : null}
        hint={iban?.ok ? t("This IBAN adds up.") : null}
        onBlur={() => iban?.ok && payment.accountNumber !== spacedIban(payment.accountNumber) && setPayment({ accountNumber: spacedIban(payment.accountNumber) }, "payment-accountNumber")}
      />
      <TextField full {...text("accountHolder", "Account holder")} />
      <TextField full {...text("bankName", "Bank name")} />
      <TextField {...text("swift", "SWIFT / BIC")} dir="ltr" spellCheck={false} problem={payment.swift.trim() && !isBic(payment.swift) ? t("A BIC has 8 or 11 letters and digits. Please compare it with your bank statement.") : null} />
      <TextField {...text("routing", "Routing / sort code")} dir="ltr" />
      <div className="full plain-group">
        <Switch label="Payment code for banking apps" checked={doc.options.showPaymentCode} onValue={(showPaymentCode) => setOptions({ showPaymentCode })} />
        {note && <p className="hint">{note}</p>}
      </div>
      <TextField full {...text("paymentLink", "Payment link")} type="url" dir="ltr" placeholder="https://…" />
      <AreaField {...text("instructions", "Payment instructions")} rows={2} placeholder={t("e.g. Please include the invoice number as the payment reference.")} />
    </div>
  );
}
