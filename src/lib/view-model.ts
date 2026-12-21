import { locale, t as tr } from "@/i18n";
import { localizedDocument } from "./builtins";
import { formatDate } from "./dates";
import { docTypeLabel, typeLabels } from "./defaults";
import { ZERO, computeTotals, formatMoney, formatNumber, formatPercent, formatUnitPrice, parseDecimal } from "./money";
import type { InvoiceDocument, Party, TemplateId } from "./types";

/**
 * A fully formatted, render-ready view of a document. Both the on-screen
 * (HTML) templates and the PDF templates consume this, so they always agree.
 */
function documentCopy() {
  return {
    description: tr("Description"), quantity: tr("Qty"), unit: tr("Unit"), price: tr("Price"),
    discount: tr("Disc."), tax: tr("Tax"), amount: tr("Amount"), empty: tr("No line items yet."),
    payment: tr("Payment details"), notes: tr("Notes"), terms: tr("Terms & conditions"),
    from: tr("From"), details: tr("Details"), number: tr("No."), continued: tr("continued"),
    page: tr("Page {page} of {pages}"),
  };
}

export interface DocView {
  lang: string;
  rtl: boolean;
  copy: ReturnType<typeof documentCopy>;
  template: TemplateId;
  accent: string;
  title: string;
  docTypeLabel: string;
  labels: ReturnType<typeof typeLabels>;
  number: string;
  meta: { label: string; value: string }[];
  logo: string;
  business: { name: string; lines: string[] };
  client: { name: string; lines: string[] };
  hasClient: boolean;
  columns: { unit: boolean; discount: boolean; tax: boolean };
  items: {
    id: string;
    description: string;
    details: string;
    quantity: string;
    unit: string;
    unitPrice: string;
    discount: string;
    tax: string;
    amount: string;
  }[];
  summary: { label: string; value: string; kind?: "total" | "muted" | "balance" }[];
  total: string;
  balanceDue: string;
  showBalance: boolean;
  payment: { label: string; value: string }[];
  paymentInstructions: string;
  paymentLink: string;
  notes: string;
  terms: string;
  pdfTitle: string;
  author: string;
}

function partyLines(p: Party, extra: { withEmail?: boolean } = {}): string[] {
  const lines: string[] = [];
  if (p.contactName.trim()) lines.push(p.contactName.trim());
  for (const l of p.address.split(/\r?\n/)) if (l.trim()) lines.push(l.trim());
  if (extra.withEmail !== false && p.email.trim()) lines.push(p.email.trim());
  if (p.phone.trim()) lines.push(p.phone.trim());
  if (p.website.trim()) lines.push(p.website.trim());
  if (p.taxId.trim()) lines.push(p.taxId.trim());
  return lines;
}

export function buildDocView(original: InvoiceDocument, lang = locale()): DocView {
  const doc = localizedDocument(original, lang);
  const t = computeTotals(doc);
  const cur = doc.currency;
  const fmt = doc.currency.numberFormat;
  const labels = typeLabels(doc.type);
  for (const key of Object.keys(labels) as (keyof typeof labels)[]) labels[key] = tr(labels[key]);
  const typeLabel = tr(docTypeLabel(doc.type));

  const taxById = new Map(doc.taxes.map((tx) => [tx.id, tx]));
  const taxKey = (ids: string[]) => [...ids].filter((id) => taxById.has(id)).sort().join("|");
  const keys = new Set(doc.items.map((it) => taxKey(it.taxIds)));
  const anyTax = doc.items.some((it) => it.taxIds.some((id) => taxById.has(id)));
  const showTaxColumn = anyTax && (keys.size > 1 || doc.taxes.length > 1);
  const showDiscount = t.lines.some((l) => !l.discountAmount.isZero() || l.discountPercent.greaterThan(0));
  const showUnit = doc.options.showUnitColumn && doc.items.some((it) => it.unit.trim() !== "");

  const items = doc.items.map((it, i) => {
    const line = t.lines[i];
    const rates = it.taxIds
      .map((id) => taxById.get(id))
      .filter((x): x is NonNullable<typeof x> => Boolean(x))
      .map((tx) => formatPercent(parseDecimal(tx.rate) ?? ZERO, fmt));
    return {
      id: it.id,
      description: it.description,
      details: it.details,
      quantity: formatNumber(line.quantity, fmt, { maxDecimals: 4 }),
      unit: it.unit,
      unitPrice: formatUnitPrice(line.unitPrice, cur),
      discount: line.discountPercent.isZero() ? "" : formatPercent(line.discountPercent, fmt),
      tax: rates.join(", "),
      amount: formatMoney(line.net, cur),
    };
  });

  const summary: DocView["summary"] = [];
  summary.push({ label: tr("Subtotal"), value: formatMoney(t.subtotal, cur) });
  if (!t.documentDiscount.isZero()) {
    const v = parseDecimal(doc.discount.value);
    const pct = doc.discount.type === "percent" && v ? ` (${formatPercent(v, fmt)})` : "";
    summary.push({ label: `${tr("Discount")}${pct}`, value: t.documentDiscount.isNegative() ? formatMoney(t.documentDiscount.negated(), cur) : `-${formatMoney(t.documentDiscount, cur)}` });
  }
  for (const tx of t.taxes) {
    const name = tx.name.trim() || tr("Tax");
    summary.push({ label: `${name} ${formatPercent(tx.rate, fmt)}`, value: formatMoney(tx.amount, cur) });
  }
  if (!t.shipping.isZero()) summary.push({ label: tr("Shipping & fees"), value: formatMoney(t.shipping, cur) });
  summary.push({ label: labels.total, value: formatMoney(t.total, cur), kind: "total" });

  const showBalance = doc.type !== "quote" && !t.amountPaid.isZero();
  if (showBalance) {
    summary.push({ label: tr("Amount paid"), value: `-${formatMoney(t.amountPaid, cur)}`, kind: "muted" });
    summary.push({ label: labels.balance, value: formatMoney(t.balanceDue, cur), kind: "balance" });
  }

  const meta: DocView["meta"] = [];
  if (doc.issueDate) meta.push({ label: tr(doc.type === "quote" ? "Date" : "Issue date"), value: formatDate(doc.issueDate, doc.options.dateFormat, lang) });
  if (doc.dueDate) meta.push({ label: labels.dueDate, value: formatDate(doc.dueDate, doc.options.dateFormat, lang) });
  if (doc.reference.trim()) meta.push({ label: tr("Reference"), value: doc.reference.trim() });

  const p = doc.payment;
  const payment: DocView["payment"] = [];
  if (p.bankName.trim()) payment.push({ label: tr("Bank"), value: p.bankName.trim() });
  if (p.accountHolder.trim()) payment.push({ label: tr("Account name"), value: p.accountHolder.trim() });
  if (p.accountNumber.trim()) payment.push({ label: tr("Account / IBAN"), value: p.accountNumber.trim() });
  if (p.swift.trim()) payment.push({ label: "SWIFT / BIC", value: p.swift.trim() });
  if (p.routing.trim()) payment.push({ label: tr("Routing / Sort code"), value: p.routing.trim() });

  const title = doc.title.trim() || typeLabel;
  const hasClient = Boolean(doc.client.name.trim() || partyLines(doc.client).length);

  return {
    lang,
    rtl: lang === "ar" || lang === "ur",
    copy: documentCopy(),
    template: doc.template,
    accent: /^#[0-9a-f]{6}$/i.test(doc.accentColor) ? doc.accentColor : "#4f46e5",
    title,
    docTypeLabel: typeLabel,
    labels,
    number: doc.number.trim(),
    meta,
    logo: doc.options.showLogo ? doc.business.logo : "",
    business: { name: doc.business.name.trim(), lines: partyLines(doc.business) },
    client: { name: doc.client.name.trim(), lines: partyLines(doc.client) },
    hasClient,
    columns: { unit: showUnit, discount: showDiscount, tax: showTaxColumn },
    items,
    summary,
    total: formatMoney(t.total, cur),
    balanceDue: formatMoney(showBalance ? t.balanceDue : t.total, cur),
    showBalance,
    payment,
    paymentInstructions: p.instructions.trim(),
    paymentLink: p.paymentLink.trim(),
    notes: doc.notes.trim(),
    terms: doc.terms.trim(),
    pdfTitle: [title, doc.number.trim()].filter(Boolean).join(" "),
    author: doc.business.name.trim(),
  };
}

/** Readable contrast color for text on top of the accent. */
export function onAccent(hex: string): string {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) return "#ffffff";
  const [r, g, b] = [m[1], m[2], m[3]].map((x) => parseInt(x, 16) / 255).map((c) =>
    c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4,
  );
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > 0.45 ? "#111827" : "#ffffff";
}

/** Mixes the accent with white; used for subtle tinted backgrounds. */
export function tint(hex: string, amount: number): string {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) return "#f3f4f6";
  const mix = (c: string) => Math.round(parseInt(c, 16) + (255 - parseInt(c, 16)) * (1 - amount));
  return `#${[m[1], m[2], m[3]].map((c) => mix(c).toString(16).padStart(2, "0")).join("")}`;
}

export function pdfFileName(doc: InvoiceDocument): string {
  const base = `${tr(docTypeLabel(doc.type))} ${doc.number || ""} ${doc.client.name || ""}`
    .trim()
    .replace(/[\\/:*?"<>|]+/g, "")
    .replace(/\s+/g, "-");
  return `${base || "document"}.pdf`;
}
