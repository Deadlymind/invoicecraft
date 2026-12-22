import { builtIn, inheritText, markSample } from "./builtins";
import { currencySettingsFor } from "./currencies";
import { addDaysIso, todayIso } from "./dates";
import { newId } from "./ids";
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

export const DOC_TYPES: { value: DocumentType; label: string; prefix: string }[] = [
  { value: "invoice", label: "Invoice", prefix: "INV-" },
  { value: "quote", label: "Quotation", prefix: "QUO-" },
  { value: "proforma", label: "Proforma Invoice", prefix: "PRO-" },
];

export const STATUSES: { value: DocumentStatus; label: string }[] = [
  { value: "draft", label: "Draft" },
  { value: "sent", label: "Sent" },
  { value: "accepted", label: "Accepted" },
  { value: "paid", label: "Paid" },
  { value: "cancelled", label: "Cancelled" },
];

export const TEMPLATES: { value: TemplateId; label: string; description: string }[] = [
  { value: "modern", label: "Modern", description: "Bold accent header, clean sans-serif" },
  { value: "classic", label: "Classic", description: "Timeless serif with ruled lines" },
  { value: "minimal", label: "Minimal", description: "Airy layout, quiet typography" },
];

export const ACCENT_PRESETS = [
  "#4f46e5",
  "#2563eb",
  "#0891b2",
  "#0d9488",
  "#16a34a",
  "#ca8a04",
  "#ea580c",
  "#dc2626",
  "#db2777",
  "#7c3aed",
  "#334155",
  "#111827",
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

export function emptyBusiness(): BusinessInfo {
  return { ...emptyParty(), logo: "" };
}

export function emptyPayment(): PaymentInfo {
  return { bankName: "", accountHolder: "", accountNumber: "", swift: "", routing: "", paymentLink: "", instructions: "" };
}

export function defaultOptions(): DocumentOptions {
  return { dateFormat: "D MMM YYYY", showUnitColumn: true, showLogo: true };
}

export function defaultProfile(): Profile {
  return builtIn<Profile>({
    business: emptyBusiness(),
    payment: emptyPayment(),
    currency: currencySettingsFor("USD"),
    taxes: [builtIn({ id: "tax-default", name: "Tax", rate: "10" }, "name")],
    notes: "Thank you for your business!",
    terms: "Payment is due within 14 days of the invoice date.",
    template: "modern",
    accentColor: "#4f46e5",
    options: defaultOptions(),
  }, "notes", "terms");
}

export function newLineItem(taxIds: string[] = []): LineItem {
  return { id: newId(), description: "", details: "", quantity: "1", unit: "", unitPrice: "", discount: "", taxIds };
}

export const QUOTE_TERMS = "This quotation is valid until the date shown above.";

/** Next sequential number for a prefix, based on documents already saved. */
export function nextDocumentNumber(type: DocumentType, existing: Pick<InvoiceDocument, "type" | "number">[]): string {
  // Follows the newest document of this type (the list is newest first) and the highest number with its prefix,
  // so "2026-015" is followed by "2026-016", and "2026-001" after "2025-120" by "2026-002", not "2025-121".
  let prefix: string | null = null;
  let max = 0;
  let width = 4;
  for (const d of existing) {
    if (d.type !== type) continue;
    const m = /(\d+)\s*$/.exec(d.number);
    if (!m) continue;
    const p = d.number.slice(0, m.index);
    if (prefix === null) prefix = p;
    if (p !== prefix) continue;
    const n = Number(m[1]);
    if (n >= max) {
      max = n;
      width = m[1].length;
    }
  }
  return `${prefix ?? docTypePrefix(type)}${String(max + 1).padStart(width, "0")}`;
}

export function createDocument(
  type: DocumentType,
  profile: Profile,
  existing: Pick<InvoiceDocument, "type" | "number">[],
): InvoiceDocument {
  const issueDate = todayIso();
  const now = new Date().toISOString();
  const taxes = profile.taxes.map((t) => ({ ...t }));
  return inheritText<InvoiceDocument>({
    id: newId(),
    schemaVersion: 1,
    type,
    status: "draft",
    title: "",
    number: nextDocumentNumber(type, existing),
    reference: "",
    issueDate,
    dueDate: addDaysIso(issueDate, type === "quote" ? 30 : 14),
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

/** Deterministic example used by the landing page and "load example". No dates or ids generated at render. */
export function sampleDocument(template: TemplateId = "modern", accentColor = "#4f46e5"): InvoiceDocument {
  return markSample({
    id: "sample",
    schemaVersion: 1,
    type: "invoice",
    status: "sent",
    title: "",
    number: "INV-0042",
    reference: "PO-7781",
    issueDate: "2026-12-01",
    dueDate: "2026-12-15",
    business: {
      name: "Northwind Studio",
      contactName: "Alex Morgan",
      email: "hello@northwind.studio",
      phone: "+1 (555) 014-2299",
      address: "48 Harbor Street, Suite 5\nPortland, OR 97204\nUnited States",
      taxId: "VAT 12-3456789",
      website: "northwind.studio",
      logo: "",
    },
    client: {
      name: "Acme Robotics Ltd.",
      contactName: "Jordan Lee",
      email: "accounts@acme-robotics.com",
      phone: "",
      address: "221 Innovation Way\nAustin, TX 78701\nUnited States",
      taxId: "",
      website: "",
    },
    items: [
      { id: "s1", description: "Brand identity design", details: "Logo, color system and typography guidelines", quantity: "1", unit: "project", unitPrice: "2400", discount: "", taxIds: ["t1"] },
      { id: "s2", description: "Website design & development", details: "Responsive marketing site, 6 pages", quantity: "38", unit: "hrs", unitPrice: "95", discount: "10", taxIds: ["t1"] },
      { id: "s3", description: "Hosting & maintenance", details: "12 months", quantity: "12", unit: "mo", unitPrice: "29.90", discount: "", taxIds: ["t1"] },
    ],
    taxes: [{ id: "t1", name: "Sales tax", rate: "8.25" }],
    discount: { type: "percent", value: "" },
    shipping: "",
    amountPaid: "1000",
    currency: currencySettingsFor("USD"),
    payment: {
      bankName: "First Harbor Bank",
      accountHolder: "Northwind Studio LLC",
      accountNumber: "US12 3456 7890 1234 5678",
      swift: "FHBKUS44",
      routing: "",
      paymentLink: "",
      instructions: "Please include the invoice number with your payment.",
    },
    notes: "Thank you for your business — it was a pleasure working with you.",
    terms: "Payment is due within 14 days. Late payments may incur a 1.5% monthly fee.",
    template,
    accentColor,
    options: defaultOptions(),
    createdAt: "2026-12-01T09:00:00.000Z",
    updatedAt: "2026-12-01T09:00:00.000Z",
  });
}

/* ------------------------------------------------------------------ */
/* Normalization: makes stored or imported JSON safe to use.           */
/* ------------------------------------------------------------------ */

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown, fallback = ""): string =>
  typeof v === "string" ? v : typeof v === "number" && Number.isFinite(v) ? String(v) : fallback;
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
      ["comma-dot", "dot-comma", "space-comma", "apostrophe-dot"] as const,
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
  return v.filter(isObj).map((t, i) => ({ id: str(t.id) || `tax-${i + 1}`, name: str(t.name), rate: str(t.rate) }));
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
      ["YYYY-MM-DD", "DD/MM/YYYY", "MM/DD/YYYY", "D MMM YYYY", "MMM D, YYYY"] as const,
      d.dateFormat,
    ),
    showUnitColumn: typeof o.showUnitColumn === "boolean" ? o.showUnitColumn : d.showUnitColumn,
    showLogo: typeof o.showLogo === "boolean" ? o.showLogo : d.showLogo,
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
    number: str(v.number),
    reference: str(v.reference),
    issueDate: str(v.issueDate),
    dueDate: str(v.dueDate),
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
    template: oneOf<TemplateId>(v.template, ["modern", "classic", "minimal"] as const, "modern"),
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
    template: oneOf<TemplateId>(v.template, ["modern", "classic", "minimal"] as const, d.template),
    accentColor: normColor(v.accentColor, d.accentColor),
    options: normOptions(v.options),
  };
}
