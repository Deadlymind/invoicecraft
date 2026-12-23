import { locale } from "@/i18n";
import { builtIn, inheritText } from "./builtins";
import { currencyForLanguage, currencySettingsFor, currencyStyle } from "./currencies";
import { addDaysIso, parseIsoDate, todayIso } from "./dates";
import { newId } from "./ids";
import { nextNumber } from "./numbering";
import { REASONS } from "./tax";
import type {
  BusinessInfo,
  CurrencySettings,
  DateFormat,
  DocumentOptions,
  DocumentStatus,
  DocumentType,
  InvoiceDocument,
  LineItem,
  NumberFormat,
  Party,
  PaymentInfo,
  Profile,
  TaxRate,
  TemplateId,
} from "./types";

export const DOC_TYPES: { value: DocumentType; label: string; plural: string; prefix: string }[] = [
  { value: "invoice", label: "Invoice", plural: "Invoices", prefix: "INV-" },
  { value: "quote", label: "Quotation", plural: "Quotations", prefix: "QUO-" },
  { value: "proforma", label: "Proforma Invoice", plural: "Proforma invoices", prefix: "PRO-" },
];

export const STATUSES: { value: DocumentStatus; label: string }[] = [
  { value: "draft", label: "Draft" },
  { value: "sent", label: "Sent" },
  { value: "accepted", label: "Accepted" },
  { value: "paid", label: "Paid" },
  { value: "cancelled", label: "Cancelled" },
];

/** The statuses that make sense: a quotation is accepted, an invoice is paid. */
export const statusesFor = (type: DocumentType): DocumentStatus[] => ["draft", "sent", type === "quote" ? "accepted" : "paid", "cancelled"];

export const TEMPLATES: { value: TemplateId; label: string }[] = [
  { value: "ledger", label: "Ledger" },
  { value: "modern", label: "Modern" },
  { value: "classic", label: "Classic" },
  { value: "minimal", label: "Minimal" },
];
const TEMPLATE_IDS = TEMPLATES.map((template) => template.value);

export const PLUM = "#7b2d7e";
export const ACCENT_PRESETS = [
  PLUM, "#4f46e5", "#2563eb", "#0891b2", "#0d9488", "#16a34a", "#ca8a04",
  "#ea580c", "#dc2626", "#db2777", "#7c3aed", "#334155", "#111827",
];

export function docTypeLabel(type: DocumentType): string {
  return DOC_TYPES.find((t) => t.value === type)?.label ?? "Invoice";
}

export function docTypePrefix(type: DocumentType): string {
  return DOC_TYPES.find((t) => t.value === type)?.prefix ?? "INV-";
}

/** Labels that change with the document type. */
export function typeLabels(type: DocumentType) {
  switch (type) {
    case "quote":
      return { dueDate: "Valid until", billTo: "Prepared for", number: "Quote no.", total: "Total", balance: "Total" };
    case "proforma":
      return { dueDate: "Due date", billTo: "Bill to", number: "Proforma no.", total: "Total", balance: "Amount due" };
    default:
      return { dueDate: "Due date", billTo: "Bill to", number: "Invoice no.", total: "Total", balance: "Balance due" };
  }
}

export function emptyParty(): Party {
  return { name: "", contactName: "", email: "", phone: "", address: "", taxId: "", website: "" };
}

function emptyBusiness(): BusinessInfo {
  return { ...emptyParty(), logo: "" };
}

function emptyPayment(): PaymentInfo {
  return { bankName: "", accountHolder: "", accountNumber: "", swift: "", routing: "", paymentLink: "", instructions: "" };
}

export function defaultOptions(): DocumentOptions {
  return { dateFormat: "D MMM YYYY", showUnitColumn: true, showLogo: true, showPaymentCode: true, showStamp: false };
}

/**
 * The currency of the region the browser is set to, written the way the reader does it. The language of the browser
 * says more about that than the one of the app, because it knows the country: 1’234.50 in de-CH and 1.234,50 in de.
 */
function firstCurrency(): CurrencySettings {
  if (typeof window === "undefined") return currencySettingsFor("USD");
  const { language } = navigator;
  return currencyStyle(currencyForLanguage(language), language.split("-")[0] === locale() ? language : locale());
}

/** What a first document starts with. */
export function defaultProfile(): Profile {
  return builtIn<Profile>({
    business: emptyBusiness(),
    payment: emptyPayment(),
    currency: firstCurrency(),
    // Which tax applies, and whether any does, is something only the visitor knows.
    taxes: [],
    notes: "Thank you for your business!",
    terms: "Payment is due within 14 days of the invoice date.",
    template: "ledger",
    accentColor: PLUM,
    options: defaultOptions(),
  }, "notes", "terms");
}

export function newLineItem(taxIds: string[] = []): LineItem {
  return { id: newId(), description: "", details: "", quantity: "1", unit: "", unitPrice: "", discount: "", taxIds };
}

export const QUOTE_TERMS = "This quotation is valid until the date shown above.";

export type Numbered = Pick<InvoiceDocument, "type" | "number" | "issueDate">;
/** The number for a document of this kind and date. The list is newest first. A copy goes on in the series of `like`. */
export const nextDocumentNumber = (type: DocumentType, existing: readonly Numbered[], date: string, like?: Numbered): string =>
  nextNumber(existing.filter((doc) => doc.type === type), docTypePrefix(type), date, like?.type === type ? like : undefined);

export function createDocument(type: DocumentType, profile: Profile, existing: readonly Numbered[]): InvoiceDocument {
  const issueDate = todayIso();
  const now = new Date().toISOString();
  const taxes = profile.taxes.map((t) => ({ ...t }));
  return inheritText<InvoiceDocument>({
    id: newId(),
    schemaVersion: 1,
    type,
    status: "draft",
    title: "",
    subject: "",
    number: nextDocumentNumber(type, existing, issueDate),
    reference: "",
    issueDate,
    dueDate: addDaysIso(issueDate, type === "quote" ? 30 : 14),
    paidOn: "",
    reminders: [],
    language: "",
    business: { ...profile.business },
    client: emptyParty(),
    items: [newLineItem(taxes.map((t) => t.id))],
    taxes,
    discount: { type: "percent", value: "" },
    shipping: "",
    amountPaid: "",
    currency: { ...profile.currency },
    payment: { ...profile.payment },
    notes: profile.notes,
    terms: type === "quote" ? QUOTE_TERMS : profile.terms,
    template: profile.template,
    accentColor: profile.accentColor,
    options: { ...profile.options },
    createdAt: now,
    updatedAt: now,
  }, profile, type === "quote" ? undefined : profile);
}

/* ------------------------------------------------------------------ */
/* Normalization: makes stored or imported JSON safe to use.           */
/* ------------------------------------------------------------------ */

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown, fallback = ""): string =>
  typeof v === "string" ? v : typeof v === "number" && Number.isFinite(v) ? String(v) : fallback;
const flag = (v: unknown, fallback: boolean): boolean => (typeof v === "boolean" ? v : fallback);
const date = (v: unknown): string => (parseIsoDate(str(v)) ? str(v).trim() : "");
const oneOf = <T extends string>(v: unknown, values: readonly T[], fallback: T): T =>
  typeof v === "string" && (values as readonly string[]).includes(v) ? (v as T) : fallback;

function normParty(v: unknown): Party {
  const o = isObj(v) ? v : {};
  return {
    name: str(o.name),
    contactName: str(o.contactName),
    email: str(o.email),
    phone: str(o.phone),
    address: str(o.address),
    taxId: str(o.taxId),
    website: str(o.website),
  };
}

function normLogo(v: unknown): string {
  const s = str(v);
  return /^data:image\/(png|jpe?g);base64,/i.test(s) ? s : "";
}

function normCurrency(v: unknown): CurrencySettings {
  const o = isObj(v) ? v : {};
  const base = currencySettingsFor(str(o.code, "USD"));
  const decimals = typeof o.decimals === "number" ? o.decimals : Number(o.decimals);
  return {
    code: str(o.code, base.code).toUpperCase().slice(0, 6) || base.code,
    symbol: typeof o.symbol === "string" ? o.symbol.slice(0, 6) : base.symbol,
    decimals: Number.isFinite(decimals) ? Math.min(4, Math.max(0, Math.round(decimals))) : base.decimals,
    symbolPosition: oneOf(o.symbolPosition, ["before", "after"] as const, base.symbolPosition),
    numberFormat: oneOf<NumberFormat>(
      o.numberFormat,
      ["comma-dot", "dot-comma", "space-comma", "apostrophe-dot", "lakh-dot"] as const,
      base.numberFormat,
    ),
  };
}

function normPayment(v: unknown): PaymentInfo {
  const o = isObj(v) ? v : {};
  return {
    bankName: str(o.bankName),
    accountHolder: str(o.accountHolder),
    accountNumber: str(o.accountNumber),
    swift: str(o.swift),
    routing: str(o.routing),
    paymentLink: str(o.paymentLink),
    instructions: str(o.instructions),
  };
}

function normTaxes(v: unknown): TaxRate[] {
  if (!Array.isArray(v)) return [];
  return v.filter(isObj).map((t, i) => {
    const reason = REASONS.find(({ value }) => value === t.reason)?.value;
    return { id: str(t.id) || `tax-${i + 1}`, name: str(t.name), rate: str(t.rate), ...(reason ? { reason } : {}) };
  });
}

function normItems(v: unknown): LineItem[] {
  if (!Array.isArray(v)) return [];
  return v.filter(isObj).map((it, i) => ({
    id: str(it.id) || `item-${i + 1}`,
    description: str(it.description),
    details: str(it.details),
    quantity: str(it.quantity),
    unit: str(it.unit),
    unitPrice: str(it.unitPrice),
    discount: str(it.discount),
    taxIds: Array.isArray(it.taxIds) ? it.taxIds.filter((x): x is string => typeof x === "string") : [],
  }));
}

function normOptions(v: unknown): DocumentOptions {
  const o = isObj(v) ? v : {};
  const d = defaultOptions();
  return {
    dateFormat: oneOf<DateFormat>(
      o.dateFormat,
      ["YYYY-MM-DD", "DD/MM/YYYY", "MM/DD/YYYY", "DD.MM.YYYY", "D MMM YYYY", "MMM D, YYYY"] as const,
      d.dateFormat,
    ),
    showUnitColumn: flag(o.showUnitColumn, d.showUnitColumn),
    showLogo: flag(o.showLogo, d.showLogo),
    showPaymentCode: flag(o.showPaymentCode, d.showPaymentCode),
    showStamp: flag(o.showStamp, d.showStamp),
  };
}

function normColor(v: unknown, fallback: string): string {
  const s = str(v);
  return /^#[0-9a-f]{6}$/i.test(s) ? s.toLowerCase() : fallback;
}

/** Returns null if the value is not recognisably an InvoiceCraft document. */
export function normalizeDocument(v: unknown): InvoiceDocument | null {
  if (!isObj(v)) return null;
  if (!("items" in v) && !("number" in v) && !("business" in v)) return null;
  const now = new Date().toISOString();
  const taxes = normTaxes(v.taxes);
  const taxIds = new Set(taxes.map((t) => t.id));
  const discount = isObj(v.discount) ? v.discount : {};
  const business = isObj(v.business) ? v.business : {};
  return {
    id: str(v.id) || newId(),
    schemaVersion: 1,
    type: oneOf<DocumentType>(v.type, ["invoice", "quote", "proforma"] as const, "invoice"),
    status: oneOf<DocumentStatus>(v.status, ["draft", "sent", "paid", "accepted", "cancelled"] as const, "draft"),
    title: str(v.title),
    subject: str(v.subject),
    number: str(v.number),
    reference: str(v.reference),
    issueDate: date(v.issueDate),
    dueDate: date(v.dueDate),
    paidOn: date(v.paidOn),
    reminders: Array.isArray(v.reminders) ? v.reminders.map(date).filter(Boolean) : [],
    language: /^[a-z]{2}$/.test(str(v.language)) ? str(v.language) : "",
    business: { ...normParty(business), logo: normLogo(business.logo) },
    client: normParty(v.client),
    items: normItems(v.items).map((it) => ({ ...it, taxIds: it.taxIds.filter((id) => taxIds.has(id)) })),
    taxes,
    discount: { type: oneOf(discount.type, ["percent", "fixed"] as const, "percent"), value: str(discount.value) },
    shipping: str(v.shipping),
    amountPaid: str(v.amountPaid),
    currency: normCurrency(v.currency),
    payment: normPayment(v.payment),
    notes: str(v.notes),
    terms: str(v.terms),
    // Documents from before there was a choice were drawn in the modern design.
    template: oneOf<TemplateId>(v.template, TEMPLATE_IDS, "modern"),
    accentColor: normColor(v.accentColor, "#4f46e5"),
    options: normOptions(v.options),
    createdAt: str(v.createdAt) || now,
    updatedAt: str(v.updatedAt) || now,
  };
}

export function normalizeProfile(v: unknown): Profile {
  const d = defaultProfile();
  if (!isObj(v)) return d;
  const business = isObj(v.business) ? v.business : {};
  return {
    business: { ...normParty(business), logo: normLogo(business.logo) },
    payment: normPayment(v.payment),
    currency: isObj(v.currency) ? normCurrency(v.currency) : d.currency,
    taxes: Array.isArray(v.taxes) ? normTaxes(v.taxes) : d.taxes,
    notes: typeof v.notes === "string" ? v.notes : d.notes,
    terms: typeof v.terms === "string" ? v.terms : d.terms,
    template: oneOf<TemplateId>(v.template, TEMPLATE_IDS, d.template),
    accentColor: normColor(v.accentColor, d.accentColor),
    options: normOptions(v.options),
  };
}
