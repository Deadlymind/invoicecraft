"use client";

/* eslint-disable @next/next/no-img-element -- logo previews are local data URLs */
import {
  Building2,
  Coins,
  FileText,
  ImagePlus,
  Landmark,
  NotebookPen,
  Palette,
  Percent,
  Plus,
  Trash2,
  UserRound,
  Users,
  X,
} from "lucide-react";
import { t as tr } from "@/i18n";
import { useLocale } from "@/use-locale";
import { builtIn, editFields, inheritText, isBuiltIn } from "@/lib/builtins";
import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { CURRENCIES, NUMBER_FORMATS, currencySettingsFor, findCurrency } from "@/lib/currencies";
import { DATE_FORMATS, addDaysIso, formatDate } from "@/lib/dates";
import { ACCENT_PRESETS, DOC_TYPES, QUOTE_TERMS, STATUSES, TEMPLATES, docTypePrefix, nextDocumentNumber, typeLabels } from "@/lib/defaults";
import { newId } from "@/lib/ids";
import { processLogo } from "@/lib/image";
import { ZERO, formatMoney, parseDecimal, reformatAmount, type Totals } from "@/lib/money";
import { getDocuments, getProfile, useDocuments } from "@/lib/store";
import type {
  BusinessInfo,
  DateFormat,
  DocumentStatus,
  DocumentType,
  InvoiceDocument,
  NumberFormat,
  Party,
  PaymentInfo,
  TemplateId,
} from "@/lib/types";
import { cn } from "@/lib/utils";
import { DecimalField, DecimalInput, Field, Section, TextAreaField, TextField } from "./fields";
import type { Updater } from "./line-items";

/* ------------------------------------------------------------------ */
/* Document details                                                    */
/* ------------------------------------------------------------------ */

export function DocumentSection({ doc, update }: { doc: InvoiceDocument; update: Updater }) {
  const labels = typeLabels(doc.type);
  const set = (patch: Partial<InvoiceDocument>) => update((d) => ({ ...d, ...patch }));
  return (
    <Section id="details" icon={<FileText />} title="Document details" description="Type, numbering and dates.">
      <div className="grid gap-4">
        <div className="grid grid-cols-3 gap-1 rounded-lg bg-muted p-1" role="radiogroup" aria-label="Document type">
          {DOC_TYPES.map((t) => (
            <button
              key={t.value}
              type="button"
              role="radio"
              aria-checked={doc.type === t.value}
              onClick={() =>
                doc.type !== t.value &&
                update((d) => {
                  const type = t.value as DocumentType;
                  if (d.type === type) return d;
                  // A number still in the automatic style (INV-0003) follows the type; a number the user wrote stays.
                  const automatic = d.number.startsWith(docTypePrefix(d.type));
                  const number = automatic ? nextDocumentNumber(type, getDocuments().filter((x) => x.id !== d.id)) : d.number;
                  // Terms still at their default follow the type, as they do on create and convert.
                  const defaults = getProfile();
                  const next = { ...d, type, number };
                  if (d.type === "quote" && d.terms === QUOTE_TERMS && isBuiltIn(d, "terms")) return inheritText({ ...next, terms: defaults.terms }, d, defaults);
                  if (type === "quote" && d.terms === defaults.terms && isBuiltIn(d, "terms")) return inheritText({ ...next, terms: QUOTE_TERMS }, d);
                  return next;
                })
              }
              className={cn(
                "min-w-0 rounded-md px-2 py-1.5 text-xs font-medium wrap-anywhere transition-colors sm:text-sm",
                doc.type === t.value ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {t.value === "proforma" ? "Proforma" : t.label}
            </button>
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField label={labels.number} value={doc.number} onValueChange={(v) => set({ number: v })} placeholder="INV-0001" />
          <TextField label="Reference / PO number" value={doc.reference} onValueChange={(v) => set({ reference: v })} placeholder="Optional" />
          <TextField label={doc.type === "quote" ? "Date" : "Issue date"} type="date" value={doc.issueDate} onValueChange={(v) => set({ issueDate: v })} />
          <Field label={labels.dueDate}>
            <Input type="date" value={doc.dueDate} onChange={(e) => set({ dueDate: e.target.value })} aria-label={labels.dueDate} />
            <div className="flex flex-wrap gap-1">
              {[7, 14, 30, 60].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => set({ dueDate: addDaysIso(doc.issueDate, n) })}
                  className="rounded-md border px-1.5 py-0.5 text-[11px] text-muted-foreground hover:bg-accent hover:text-foreground"
                >
                  {`+${n} days`}
                </button>
              ))}
            </div>
          </Field>
          <TextField
            label="Custom title"
            value={doc.title}
            onValueChange={(v) => set({ title: v })}
            placeholder={DOC_TYPES.find((t) => t.value === doc.type)?.label}
            hint="e.g. “Tax Invoice” or “Estimate”."
          />
          <Field label="Status" hint="For your own tracking — not printed.">
            <Select value={doc.status} onValueChange={(v) => set({ status: v as DocumentStatus })}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {STATUSES.map((s) => (
                  <SelectItem key={s.value} value={s.value}>
                    {s.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </div>
      </div>
    </Section>
  );
}

/* ------------------------------------------------------------------ */
/* Parties                                                             */
/* ------------------------------------------------------------------ */

function PartyFields<T extends Party>({ value, onChange, namePlaceholder }: { value: T; onChange: (p: Partial<Party>) => void; namePlaceholder: string }) {
  const set = onChange;
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <TextField label="Name" value={value.name} onValueChange={(v) => set({ name: v })} placeholder={namePlaceholder} fieldClassName="sm:col-span-2" />
      <TextField label="Contact person" value={value.contactName} onValueChange={(v) => set({ contactName: v })} />
      <TextField label="Email" type="email" value={value.email} onValueChange={(v) => set({ email: v })} />
      <TextField label="Phone" type="tel" value={value.phone} onValueChange={(v) => set({ phone: v })} />
      <TextField label="Website" value={value.website} onValueChange={(v) => set({ website: v })} />
      <TextAreaField
        label="Address"
        value={value.address}
        onValueChange={(v) => set({ address: v })}
        rows={3}
        fieldClassName="sm:col-span-2"
        placeholder={"Street\nCity, postcode\nCountry"}
      />
      <TextField
        label="Tax / VAT / registration number"
        value={value.taxId}
        onValueChange={(v) => set({ taxId: v })}
        fieldClassName="sm:col-span-2"
        placeholder="e.g. VAT GB123456789"
        hint="Printed exactly as typed — include the label you need."
      />
    </div>
  );
}

export function BusinessSection({ doc, update }: { doc: InvoiceDocument; update: Updater }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const setBusiness = (patch: Partial<BusinessInfo>) => update((d) => ({ ...d, business: editFields(d.business, patch) }));

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      const logo = await processLogo(file);
      update((d) => ({ ...d, business: { ...d.business, logo }, options: { ...d.options, showLogo: true } }));
    } catch (err) {
      toast.error(tr(err instanceof Error ? err.message : "Could not load the image."));
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  return (
    <Section id="business" icon={<Building2 />} title="Your business" description="Shown in the header of every document.">
      <div className="mb-4 flex items-center gap-4">
        <div
          className="flex h-16 w-28 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-lg border border-dashed bg-muted/40 hover:bg-muted"
          onClick={() => fileRef.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            void onFile(e.dataTransfer.files?.[0]);
          }}
          role="button"
          tabIndex={0}
          aria-label="Upload logo"
          onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && fileRef.current?.click()}
        >
          {doc.business.logo ? (
            <img src={doc.business.logo} alt="Business logo" className="max-h-14 max-w-24 object-contain" />
          ) : (
            <ImagePlus className="size-5 text-muted-foreground" />
          )}
        </div>
        <div className="flex flex-1 flex-col gap-2">
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" variant="outline" onClick={() => fileRef.current?.click()} disabled={busy}>
              <ImagePlus /> {doc.business.logo ? "Replace logo" : "Upload logo"}
            </Button>
            {doc.business.logo && (
              <Button type="button" size="sm" variant="ghost" onClick={() => setBusiness({ logo: "" })}>
                <X /> Remove
              </Button>
            )}
          </div>
          <p className="text-xs text-muted-foreground">PNG, JPG, SVG or WebP up to 5 MB. Stored only in this browser.</p>
        </div>
        <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/svg+xml,image/webp" className="hidden" onChange={(e) => void onFile(e.target.files?.[0])} />
      </div>
      <PartyFields value={doc.business} onChange={setBusiness} namePlaceholder="Your company or full name" />
    </Section>
  );
}

export function ClientSection({ doc, update }: { doc: InvoiceDocument; update: Updater }) {
  const documents = useDocuments();
  const pastClients = useMemo(() => {
    const seen = new Map<string, Party>();
    for (const d of documents) {
      const key = d.client.name.trim().toLowerCase();
      if (key && !seen.has(key) && d.id !== doc.id) seen.set(key, d.client);
    }
    return [...seen.values()].slice(0, 30);
  }, [documents, doc.id]);
  const labels = typeLabels(doc.type);

  return (
    <Section
      id="client"
      icon={<UserRound />}
      title={labels.billTo}
      description="Your customer’s details."
      actions={
        pastClients.length > 0 ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button type="button" size="sm" variant="outline">
                <Users /> Saved clients
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="max-h-80 w-64 overflow-y-auto">
              <DropdownMenuLabel>From your documents</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {pastClients.map((c) => (
                <DropdownMenuItem key={c.name} onSelect={() => update((d) => ({ ...d, client: { ...c } }))}>
                  <span translate="no" className="truncate">{c.name}</span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null
      }
    >
      <PartyFields value={doc.client} onChange={(patch) => update((d) => ({ ...d, client: editFields(d.client, patch) }))} namePlaceholder="Client company or name" />
    </Section>
  );
}

/* ------------------------------------------------------------------ */
/* Taxes, discounts & totals                                           */
/* ------------------------------------------------------------------ */

export function TotalsSection({ doc, totals, update }: { doc: InvoiceDocument; totals: Totals; update: Updater }) {
  const cur = doc.currency;
  const labels = typeLabels(doc.type);
  const addTax = () =>
    update((d) => {
      const tax = builtIn({ id: newId(), name: "Tax", rate: "" }, "name");
      // A brand-new rate applies to every line by default; untick lines that are exempt.
      return { ...d, taxes: [...d.taxes, tax], items: d.items.map((it) => ({ ...it, taxIds: [...it.taxIds, tax.id] })) };
    });
  const removeTax = (id: string) =>
    update((d) => ({ ...d, taxes: d.taxes.filter((t) => t.id !== id), items: d.items.map((it) => ({ ...it, taxIds: it.taxIds.filter((x) => x !== id) })) }));
  const setTax = (id: string, patch: { name?: string; rate?: string }) =>
    update((d) => ({ ...d, taxes: d.taxes.map((t) => (t.id === id ? editFields(t, patch) : t)) }));

  const rows: { label: string; value: string; strong?: boolean; custom?: boolean }[] = [
    { label: "Subtotal", value: formatMoney(totals.subtotal, cur) },
  ];
  if (!totals.documentDiscount.isZero()) rows.push({ label: "Discount", value: totals.documentDiscount.isNegative() ? formatMoney(totals.documentDiscount.negated(), cur) : `−${formatMoney(totals.documentDiscount, cur)}` });
  for (const t of totals.taxes) rows.push({ custom: true, label: `${t.name || tr("Tax")} (${t.rate.toString()}%)`, value: formatMoney(t.amount, cur) });
  if (!totals.shipping.isZero()) rows.push({ label: "Shipping & fees", value: formatMoney(totals.shipping, cur) });
  rows.push({ label: labels.total, value: formatMoney(totals.total, cur), strong: true });
  if (doc.type !== "quote" && !totals.amountPaid.isZero()) {
    rows.push({ label: "Paid", value: `−${formatMoney(totals.amountPaid, cur)}` });
    rows.push({ label: labels.balance, value: formatMoney(totals.balanceDue, cur), strong: true });
  }

  return (
    <Section id="totals" icon={<Percent />} title="Taxes, discounts & totals" description="Define any number of tax rates, then choose which apply on each line.">
      <div className="grid gap-5">
        <div className="grid gap-2">
          <Label className="text-xs font-medium text-muted-foreground">Tax rates</Label>
          {doc.taxes.map((t) => (
            <div key={t.id} className="flex items-center gap-2">
              <Input aria-label="Tax name" value={t.name} onChange={(e) => setTax(t.id, { name: e.target.value })} placeholder="VAT, GST, Sales tax…" className="flex-1" />
              <div className="relative w-28">
                <DecimalInput aria-label="Tax rate" value={t.rate} onValueChange={(v) => setTax(t.id, { rate: v })} placeholder="0" className="pr-7" />
                <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-sm text-muted-foreground">%</span>
              </div>
              <Button type="button" variant="ghost" size="icon" translate="no" aria-label={tr("Remove {tax}", { tax: t.name || tr("tax") })} onClick={() => removeTax(t.id)}>
                <Trash2 />
              </Button>
            </div>
          ))}
          <Button type="button" variant="outline" size="sm" className="w-fit" onClick={addTax}>
            <Plus /> Add tax rate
          </Button>
          <p className="text-xs text-muted-foreground">
            InvoiceCraft does not determine which taxes apply to you. Check local rules or ask an accountant.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Document discount">
            <div className="flex gap-1">
              <DecimalInput
                aria-label="Discount value"
                value={doc.discount.value}
                onValueChange={(v) => update((d) => ({ ...d, discount: { ...d.discount, value: v } }))}
                placeholder="0"
              />
              <Select value={doc.discount.type} onValueChange={(v) => update((d) => ({ ...d, discount: { ...d.discount, type: v as "percent" | "fixed" } }))}>
                <SelectTrigger className="w-20" aria-label="Discount type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="percent">%</SelectItem>
                  <SelectItem value="fixed"><bdi translate="no">{cur.code}</bdi></SelectItem>
                </SelectContent>
              </Select>
            </div>
          </Field>
          <DecimalField label={<span translate="no">{tr("Shipping & fees")} ({cur.code})</span>} value={doc.shipping} onValueChange={(v) => update((d) => ({ ...d, shipping: v }))} placeholder="0" hint="Not taxed." />
          {doc.type !== "quote" && (
            <DecimalField label={<span translate="no">{tr("Amount paid")} ({cur.code})</span>} value={doc.amountPaid} onValueChange={(v) => update((d) => ({ ...d, amountPaid: v }))} placeholder="0" hint="Deposits or part payments." />
          )}
        </div>

        <div className="rounded-lg bg-muted/50 p-3 text-sm">
          {rows.map((r, i) => (
            <div key={i} className={cn("flex justify-between gap-4 py-1", r.strong && "mt-1 border-t pt-2 font-semibold")}>
              <span translate={r.custom ? "no" : undefined} className={r.strong ? "" : "text-muted-foreground"}>{r.label}</span>
              <span translate="no" dir="ltr" className="tabular-nums">{r.value}</span>
            </div>
          ))}
        </div>
      </div>
    </Section>
  );
}

/* ------------------------------------------------------------------ */
/* Payment, notes                                                      */
/* ------------------------------------------------------------------ */

export function PaymentSection({ doc, update }: { doc: InvoiceDocument; update: Updater }) {
  const set = (patch: Partial<PaymentInfo>) => update((d) => ({ ...d, payment: editFields(d.payment, patch) }));
  const p = doc.payment;
  return (
    <Section id="payment" icon={<Landmark />} title="Payment information" description="Leave blank anything you don’t want printed.">
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField label="Bank name" value={p.bankName} onValueChange={(v) => set({ bankName: v })} />
        <TextField label="Account holder" value={p.accountHolder} onValueChange={(v) => set({ accountHolder: v })} />
        <TextField label="Account number / IBAN" value={p.accountNumber} onValueChange={(v) => set({ accountNumber: v })} fieldClassName="sm:col-span-2" />
        <TextField label="SWIFT / BIC" value={p.swift} onValueChange={(v) => set({ swift: v })} />
        <TextField label="Routing / sort code" value={p.routing} onValueChange={(v) => set({ routing: v })} />
        <TextField label="Payment link" value={p.paymentLink} onValueChange={(v) => set({ paymentLink: v })} placeholder="https://…" fieldClassName="sm:col-span-2" />
        <TextAreaField label="Payment instructions" value={p.instructions} onValueChange={(v) => set({ instructions: v })} rows={2} fieldClassName="sm:col-span-2" placeholder="e.g. Please include the invoice number as the payment reference." />
      </div>
    </Section>
  );
}

export function NotesSection({ doc, update }: { doc: InvoiceDocument; update: Updater }) {
  return (
    <Section id="notes" icon={<NotebookPen />} title="Notes & terms">
      <div className="grid gap-3">
        <TextAreaField label="Notes" value={doc.notes} onValueChange={(v) => update((d) => editFields(d, { notes: v }))} rows={3} placeholder="A thank-you message or extra information for your client." />
        <TextAreaField label="Terms & conditions" value={doc.terms} onValueChange={(v) => update((d) => editFields(d, { terms: v }))} rows={3} placeholder="Payment terms, late fees, warranty, validity…" />
      </div>
    </Section>
  );
}

/* ------------------------------------------------------------------ */
/* Currency & formatting                                               */
/* ------------------------------------------------------------------ */

/** Sets the currency settings; when the number format changes, typed amounts are rewritten so they keep their value. */
function withCurrency(d: InvoiceDocument, currency: InvoiceDocument["currency"]): InvoiceDocument {
  const from = d.currency.numberFormat;
  const to = currency.numberFormat;
  if (from === to) return { ...d, currency };
  const r = (s: string) => reformatAmount(s, from, to);
  return {
    ...d,
    currency,
    items: d.items.map((it) => ({ ...it, quantity: r(it.quantity), unitPrice: r(it.unitPrice) })),
    discount: d.discount.type === "fixed" ? { ...d.discount, value: r(d.discount.value) } : d.discount,
    shipping: r(d.shipping),
    amountPaid: r(d.amountPaid),
  };
}

export function FormatSection({ doc, update }: { doc: InvoiceDocument; update: Updater }) {
  const cur = doc.currency;
  const setCur = (patch: Partial<InvoiceDocument["currency"]>) => update((d) => withCurrency(d, { ...d.currency, ...patch }));
  const known = findCurrency(cur.code);
  const lang = useLocale();
  return (
    <Section id="format" icon={<Coins />} title="Currency & formatting" description="Precision applies to every amount and to rounding.">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Currency" className="sm:col-span-2">
          <Select value={known ? cur.code : "__custom"} onValueChange={(v) => (v === "__custom" ? setCur({ code: "XXX", symbol: "" }) : update((d) => withCurrency(d, currencySettingsFor(v))))}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="max-h-80">
              {CURRENCIES.map((c) => (
                <SelectItem key={c.code} value={c.code}>
                  <span className="w-10 font-medium">{c.code}</span>
                  <span className="text-muted-foreground">{c.name}</span>
                </SelectItem>
              ))}
              <SelectItem value="__custom">Custom currency…</SelectItem>
            </SelectContent>
          </Select>
        </Field>
        <TextField label="Currency code" value={cur.code} onValueChange={(v) => setCur({ code: v.toUpperCase().slice(0, 6) })} />
        <TextField label="Symbol" value={cur.symbol} onValueChange={(v) => setCur({ symbol: v.slice(0, 6) })} placeholder={cur.code} />
        <Field label="Decimal places">
          <Select value={String(cur.decimals)} onValueChange={(v) => setCur({ decimals: Number(v) })}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[0, 1, 2, 3, 4].map((n) => (
                <SelectItem key={n} value={String(n)}>
                  {n} {n === 0 ? "(whole units)" : `(${(0).toFixed(n)})`}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field label="Symbol position">
          <Select value={cur.symbolPosition} onValueChange={(v) => setCur({ symbolPosition: v as "before" | "after" })}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="before"><span translate="no">{tr("Before amount")} <bdi dir="ltr">({cur.symbol || cur.code}100)</bdi></span></SelectItem>
              <SelectItem value="after"><span translate="no">{tr("After amount")} <bdi dir="ltr">(100 {cur.symbol || cur.code})</bdi></span></SelectItem>
            </SelectContent>
          </Select>
        </Field>
        <Field label="Number format">
          <Select value={cur.numberFormat} onValueChange={(v) => setCur({ numberFormat: v as NumberFormat })}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {NUMBER_FORMATS.map((f) => (
                <SelectItem key={f.value} value={f.value}>
                  {f.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field label="Date format">
          <Select value={doc.options.dateFormat} onValueChange={(v) => update((d) => ({ ...d, options: { ...d.options, dateFormat: v as DateFormat } }))}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {DATE_FORMATS.map((f) => (
                <SelectItem key={f.value} value={f.value}>
                  {formatDate("2026-12-17", f.value, lang)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <div className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2 sm:col-span-2">
          <Label htmlFor="opt-unit" className="text-sm font-normal">
            Show unit column when units are entered
          </Label>
          <Switch id="opt-unit" checked={doc.options.showUnitColumn} onCheckedChange={(v) => update((d) => ({ ...d, options: { ...d.options, showUnitColumn: v } }))} />
        </div>
        <div className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2 sm:col-span-2">
          <Label htmlFor="opt-logo" className="text-sm font-normal">
            Show logo on document
          </Label>
          <Switch id="opt-logo" checked={doc.options.showLogo} onCheckedChange={(v) => update((d) => ({ ...d, options: { ...d.options, showLogo: v } }))} />
        </div>
        <p className="text-xs text-muted-foreground sm:col-span-2">
          Example: <bdi dir="ltr" translate="no">{formatMoney(parseDecimal("1234567.891") ?? ZERO, cur)}</bdi>
        </p>
      </div>
    </Section>
  );
}

/* ------------------------------------------------------------------ */
/* Design controls (template + accent)                                 */
/* ------------------------------------------------------------------ */

export function DesignSection({ doc, update }: { doc: InvoiceDocument; update: Updater }) {
  return (
    <Section id="design" icon={<Palette />} title="Design" description="Pick a template and an accent colour.">
      <div className="grid gap-4">
        <TemplatePicker value={doc.template} onChange={(t) => update((d) => ({ ...d, template: t }))} />
        <AccentPicker value={doc.accentColor} onChange={(c) => update((d) => ({ ...d, accentColor: c }))} />
      </div>
    </Section>
  );
}

export function TemplatePicker({ value, onChange }: { value: TemplateId; onChange: (t: TemplateId) => void }) {
  return (
    <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Template">
      {TEMPLATES.map((t) => (
        <button
          key={t.value}
          type="button"
          role="radio"
          aria-checked={value === t.value}
          onClick={() => onChange(t.value)}
          className={cn(
            "group min-w-0 rounded-lg border p-2 text-start wrap-anywhere transition-colors hover:border-primary/50",
            value === t.value && "border-primary ring-2 ring-primary/20",
          )}
        >
          <TemplateThumb id={t.value} />
          <div className="mt-2 text-xs font-medium">{t.label}</div>
          <div className="hidden text-[11px] leading-snug text-muted-foreground sm:block">{t.description}</div>
        </button>
      ))}
    </div>
  );
}

function TemplateThumb({ id }: { id: TemplateId }) {
  const bar = "h-1 rounded-full bg-muted-foreground/25";
  return (
    <div className="aspect-[210/150] overflow-hidden rounded-md border bg-white p-1.5 dark:bg-neutral-100">
      {id === "modern" && (
        <div className="space-y-1">
          <div className="-mx-1.5 -mt-1.5 mb-1 h-1 bg-primary" />
          <div className="flex justify-between">
            <div className={cn(bar, "w-6")} />
            <div className="h-1.5 w-7 rounded-sm bg-primary/80" />
          </div>
          <div className="flex gap-0.5">
            <div className="h-3 flex-1 rounded-sm bg-primary/10" />
            <div className="h-3 flex-1 rounded-sm bg-primary/10" />
            <div className="h-3 flex-1 rounded-sm bg-primary" />
          </div>
          <div className="h-1.5 rounded-sm bg-primary" />
          <div className={bar} />
          <div className={bar} />
        </div>
      )}
      {id === "classic" && (
        <div className="space-y-1">
          <div className={cn(bar, "mx-auto w-10")} />
          <div className="border-t-2 border-b border-primary pb-px" />
          <div className="mx-auto h-1.5 w-8 rounded-sm bg-primary/70" />
          <div className="flex justify-between">
            <div className={cn(bar, "w-8")} />
            <div className={cn(bar, "w-6")} />
          </div>
          <div className="border-y border-neutral-700 py-px" />
          <div className={bar} />
        </div>
      )}
      {id === "minimal" && (
        <div className="space-y-1">
          <div className="h-2 w-8 rounded-sm bg-neutral-700" />
          <div className="h-0.5 w-3 bg-primary" />
          <div className="flex gap-1 pt-0.5">
            <div className={cn(bar, "flex-1")} />
            <div className={cn(bar, "flex-1")} />
            <div className={cn(bar, "flex-1")} />
          </div>
          <div className="border-b border-neutral-700" />
          <div className={bar} />
          <div className="ml-auto h-1.5 w-6 rounded-sm bg-primary/80" />
        </div>
      )}
    </div>
  );
}

export function AccentPicker({ value, onChange, compact }: { value: string; onChange: (c: string) => void; compact?: boolean }) {
  const [hex, setHex] = useState(value);
  const [prev, setPrev] = useState(value);
  if (prev !== value) {
    setPrev(value);
    setHex(value);
  }
  return (
    <div className="grid gap-2">
      {!compact && <Label className="text-xs font-medium text-muted-foreground">Accent colour</Label>}
      <div className="flex flex-wrap items-center gap-1.5">
        {ACCENT_PRESETS.map((c) => (
          <button
            key={c}
            type="button"
            aria-label={`Accent ${c}`}
            onClick={() => onChange(c)}
            className={cn("size-6 rounded-full border border-black/10 transition-transform hover:scale-110", value.toLowerCase() === c && "ring-2 ring-offset-2 ring-offset-background")}
            style={{ backgroundColor: c, ["--tw-ring-color" as string]: c }}
          />
        ))}
        <label className="relative flex size-6 cursor-pointer items-center justify-center overflow-hidden rounded-full border bg-[conic-gradient(red,yellow,lime,cyan,blue,magenta,red)]" title="Custom colour">
          <input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 cursor-pointer opacity-0" aria-label="Custom accent colour" />
        </label>
        <Input
          aria-label="Accent hex"
          value={hex}
          onChange={(e) => {
            setHex(e.target.value);
            const v = e.target.value.trim();
            if (/^#[0-9a-f]{6}$/i.test(v)) onChange(v.toLowerCase());
          }}
          className="h-7 w-24 font-mono text-xs"
        />
      </div>
    </div>
  );
}
