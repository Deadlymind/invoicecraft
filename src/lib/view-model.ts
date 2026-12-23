import { localizedDocument } from "./builtins";
import { formatDate } from "./dates";
import { STATUSES, docTypeLabel, typeLabels } from "./defaults";
import { checkIban, spacedIban } from "./iban";
import { computeTotals, type Dec, formatMoney, formatPercent, formatQuantity, formatUnitPrice, parseDecimal, ZERO } from "./money";
import { paymentCode } from "./payment-code";
import { qrMatrix, qrPath } from "./qr";
import { reasonOf } from "./tax";
import type { DocumentStatus, InvoiceDocument, Party, TemplateId } from "./types";
import { appWords, isRtl, type Words } from "./words";

/**
 * A fully formatted, render-ready view of a document. Both the on-screen
 * (HTML) templates and the PDF templates consume this, so they always agree.
 */
function documentCopy({ t }: Words, currency: string) {
  return {
    description: t("Description"), quantity: t("Qty"), unit: t("Unit"), price: t("Price"),
    discount: t("Disc."), tax: t("Tax"), amount: t("Amount"), empty: t("No line items yet."),
    payment: t("Payment details"), notes: t("Notes"), terms: t("Terms & conditions"),
    from: t("From"), details: t("Details"), number: t("No."), continued: t("continued"),
    page: t("Page {page} of {pages}"), scan: t("Scan to pay"), amountIn: t("Amount in {currency}", { currency }),
  };
}

export type SummaryKind = "subtotal" | "discount" | "tax" | "shipping" | "total" | "paid" | "balance";
export type StampTone = "quiet" | "accent" | "good" | "bad";

export interface DocView {
  lang: string;
  rtl: boolean;
  copy: ReturnType<typeof documentCopy>;
  template: TemplateId;
  accent: string;
  title: string;
  docTypeLabel: string;
  subject: string;
  labels: ReturnType<typeof typeLabels>;
  number: string;
  meta: { key: "issued" | "due" | "reference"; label: string; value: string }[];
  logo: string;
  business: { name: string; lines: string[] };
  client: { name: string; lines: string[] };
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
    /** The same two without the currency sign, for a column that names the currency once at the top. */
    plainPrice: string;
    plainAmount: string;
  }[];
  summary: { key: string; label: string; value: string; plain: string; kind: SummaryKind }[];
  /** Why no tax is charged, a sentence for each reason. */
  reasons: string[];
  total: string;
  balanceDue: string;
  showBalance: boolean;
  payment: { label: string; value: string }[];
  /** The SEPA payment code, as a path in a box of `size` by `size` modules. */
  code: { size: number; path: string } | null;
  paymentInstructions: string;
  paymentLink: string;
  /** Where the link leads, for the PDF. Empty when it is no address of a web page. */
  paymentAddress: string;
  notes: string;
  terms: string;
  stamp: { word: string; date: string; tone: StampTone } | null;
  pdfTitle: string;
  author: string;
}

function partyLines(p: Party): string[] {
  const lines: string[] = [];
  if (p.contactName.trim()) lines.push(p.contactName.trim());
  for (const l of p.address.split(/\r?\n/)) if (l.trim()) lines.push(l.trim());
  if (p.email.trim()) lines.push(p.email.trim());
  if (p.phone.trim()) lines.push(p.phone.trim());
  if (p.website.trim()) lines.push(p.website.trim());
  if (p.taxId.trim()) lines.push(p.taxId.trim());
  return lines;
}

export const STAMP_TONES: Record<DocumentStatus, StampTone> = { draft: "quiet", sent: "accent", accepted: "good", paid: "good", cancelled: "bad" };
export const statusLabel = (status: DocumentStatus): string => STATUSES.find((entry) => entry.value === status)?.label ?? "Draft";

export function buildDocView(original: InvoiceDocument, words: Words = appWords()): DocView {
  const { t: tr, lang } = words;
  const doc = localizedDocument(original, words);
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

  const plain = (value: Dec) => formatMoney(value, cur, { showSymbol: false });
  const percent = (value: Dec) => formatPercent(value, fmt, lang);
  const items = doc.items.map((it, i) => {
    const line = t.lines[i];
    const rates = it.taxIds
      .map((id) => taxById.get(id))
      .filter((x): x is NonNullable<typeof x> => Boolean(x))
      .map((tx) => percent(parseDecimal(tx.rate) ?? ZERO));
    return {
      id: it.id,
      description: it.description,
      details: it.details,
      quantity: formatQuantity(line.quantity, fmt),
      unit: it.unit,
      unitPrice: formatUnitPrice(line.unitPrice, cur),
      plainPrice: formatUnitPrice(line.unitPrice, cur, { showSymbol: false }),
      plainAmount: plain(line.net),
      discount: line.discountPercent.isZero() ? "" : percent(line.discountPercent),
      tax: rates.join(", "),
      amount: formatMoney(line.net, cur),
    };
  });

  const summary: DocView["summary"] = [];
  const sum = (key: string, kind: SummaryKind, label: string, value: Dec) => summary.push({ key, kind, label, value: formatMoney(value, cur), plain: plain(value) });
  sum("subtotal", "subtotal", tr("Subtotal"), t.subtotal);
  if (!t.documentDiscount.isZero()) {
    const v = parseDecimal(doc.discount.value);
    const pct = doc.discount.type === "percent" && v ? ` (${percent(v)})` : "";
    sum("discount", "discount", `${tr("Discount")}${pct}`, t.documentDiscount.negated());
  }
  for (const tx of t.taxes) {
    const tax = `${tx.name.trim() || tr("Tax")} ${percent(tx.rate)}`;
    // What it was charged on is worth saying unless it is simply the subtotal above.
    const label = t.taxes.length > 1 || !tx.base.equals(t.subtotal) ? tr("{tax} on {amount}", { tax, amount: formatMoney(tx.base, cur) }) : tax;
    sum(`tax-${tx.id}`, "tax", label, tx.amount);
  }
  const reasons = new Set(t.taxes.map((tx) => reasonOf(taxById.get(tx.id) ?? {}, tx.rate)?.sentence).filter((text) => text !== undefined));
  if (!t.shipping.isZero()) sum("shipping", "shipping", tr("Shipping & fees"), t.shipping);
  sum("total", "total", labels.total, t.total);

  // Nobody owes anything on a cancelled one, so it says no more than what it came to.
  const showBalance = doc.type !== "quote" && doc.status !== "cancelled" && !t.amountPaid.isZero();
  if (showBalance) {
    sum("paid", "paid", tr("Amount paid"), t.amountPaid.negated());
    sum("balance", "balance", labels.balance, t.balanceDue);
  }

  const day = (iso: string) => formatDate(iso, doc.options.dateFormat, lang);
  const meta: DocView["meta"] = [];
  if (doc.issueDate) meta.push({ key: "issued", label: tr(doc.type === "quote" ? "Date" : "Issue date"), value: day(doc.issueDate) });
  if (doc.dueDate) meta.push({ key: "due", label: labels.dueDate, value: day(doc.dueDate) });
  if (doc.reference.trim()) meta.push({ key: "reference", label: tr("Reference"), value: doc.reference.trim() });

  const p = doc.payment;
  const payment: DocView["payment"] = [];
  if (p.bankName.trim()) payment.push({ label: tr("Bank"), value: p.bankName.trim() });
  if (p.accountHolder.trim()) payment.push({ label: tr("Account name"), value: p.accountHolder.trim() });
  if (p.accountNumber.trim()) payment.push({ label: tr("Account / IBAN"), value: checkIban(p.accountNumber).ok ? spacedIban(p.accountNumber) : p.accountNumber.trim() });
  if (p.swift.trim()) payment.push({ label: "SWIFT / BIC", value: p.swift.trim() });
  if (p.routing.trim()) payment.push({ label: tr("Routing / Sort code"), value: p.routing.trim() });

  const transfer = paymentCode(doc);
  const matrix = transfer.ok ? qrMatrix(transfer.text) : null;

  const title = doc.title.trim() || typeLabel;

  return {
    lang,
    rtl: isRtl(lang),
    copy: documentCopy(words, cur.code),
    template: doc.template,
    accent: /^#[0-9a-f]{6}$/i.test(doc.accentColor) ? doc.accentColor : "#4f46e5",
    title,
    docTypeLabel: typeLabel,
    subject: doc.subject.trim(),
    labels,
    number: doc.number.trim(),
    meta,
    logo: doc.options.showLogo ? doc.business.logo : "",
    business: { name: doc.business.name.trim(), lines: partyLines(doc.business) },
    client: { name: doc.client.name.trim(), lines: partyLines(doc.client) },
    columns: { unit: showUnit, discount: showDiscount, tax: showTaxColumn },
    items,
    summary,
    reasons: [...reasons].map((text) => tr(text)),
    total: formatMoney(t.total, cur),
    balanceDue: formatMoney(showBalance ? t.balanceDue : t.total, cur),
    showBalance,
    payment,
    code: matrix ? { size: matrix.length, path: qrPath(matrix) } : null,
    paymentInstructions: p.instructions.trim(),
    paymentLink: p.paymentLink.trim(),
    paymentAddress: webAddress(p.paymentLink),
    notes: doc.notes.trim(),
    terms: doc.terms.trim(),
    stamp: doc.options.showStamp
      ? { word: tr(statusLabel(doc.status)), date: doc.status === "paid" && doc.paidOn ? day(doc.paidOn) : "", tone: STAMP_TONES[doc.status] }
      : null,
    pdfTitle: [title, doc.number.trim()].filter(Boolean).join(" "),
    author: doc.business.name.trim(),
  };
}

/* ------------------------------------------------------------------ */
/* Colour on paper                                                     */
/* ------------------------------------------------------------------ */

type Rgb = readonly [number, number, number];
const rgb = (hex: string): Rgb | null => {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : null;
};
const hex = (color: Rgb): string => `#${color.map((part) => Math.round(part).toString(16).padStart(2, "0")).join("")}`;
const luminance = (color: Rgb): number => {
  const [r, g, b] = color.map((part) => part / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** How well two colours can be told apart, from 1 to 21. Small text needs 4.5. */
export function contrast(a: string, b: string): number {
  const [x, y] = [rgb(a), rgb(b)];
  if (!x || !y) return 1;
  const [light, dark] = [luminance(x), luminance(y)].sort((p, q) => q - p);
  return (light + 0.05) / (dark + 0.05);
}

const DARK = "#111827";
/** Text on top of the accent: white as long as it can be read, else the darker of the two that wins. */
export function onAccent(accent: string): string {
  const white = contrast(accent, "#ffffff");
  return white >= 4.5 || white >= contrast(accent, DARK) ? "#ffffff" : DARK;
}

/** The accent for text on white paper. A bright yellow is darkened until small print can be read. */
export function accentText(accent: string): string {
  const color = rgb(accent);
  if (!color) return DARK;
  for (let share = 1; share > 0; share -= 0.05) {
    const darker = hex([color[0] * share, color[1] * share, color[2] * share]);
    if (contrast(darker, "#ffffff") >= 4.5) return darker;
  }
  return DARK;
}

/** Mixes the accent with white; used for subtle tinted backgrounds. */
export function tint(accent: string, amount: number): string {
  const color = rgb(accent);
  if (!color) return "#f3f4f6";
  return hex([color[0] + (255 - color[0]) * (1 - amount), color[1] + (255 - color[1]) * (1 - amount), color[2] + (255 - color[2]) * (1 - amount)]);
}

/** The address of a web page as people type it, with or without "https://". Everything else gives nothing. */
export function webAddress(typed: string): string {
  const text = typed.trim();
  const complete = /^https?:\/\//i.test(text);
  if (/\s/.test(text) || (!complete && /^[a-z][a-z\d+.-]*:/i.test(text))) return "";
  try {
    const url = new URL(complete ? text : `https://${text}`);
    return url.hostname.includes(".") ? url.href : "";
  } catch {
    return "";
  }
}

/** "Invoice-INV-0042-Hotel-Halfpast", in the language of the document. F-12/2026 becomes F-12-2026. */
export function documentFileName(doc: InvoiceDocument, words: Words = appWords()): string {
  return [words.t(docTypeLabel(doc.type)), doc.number, doc.client.name]
    .join(" ")
    .replace(/[\\/:|]+/g, "-")
    .replace(/[*?"<>]+/g, "")
    .replace(/[\s-]*\s[\s-]*|-{2,}/g, "-")
    .replace(/^-|-$/g, "");
}
