import { parseIsoDate } from "./dates";
import { compactIban, isBic, looksLikeIban } from "./iban";
import { clampDecimals, computeTotals, type Dec, parseDecimal, ZERO } from "./money";
import { reasonOf } from "./tax";
import type { InvoiceDocument, Party, TaxRate } from "./types";
import { english, type Words } from "./words";

/**
 * Writes the document as an electronic invoice in the UBL 2.1 structure (OASIS Universal Business Language,
 * ISO/IEC 19845). It is the plain structure: no national profile such as XRechnung or Peppol BIS is claimed,
 * because those ask for coded addresses and buyer references that a free-form invoice does not have.
 */

type Child = Node | string | null | undefined | false;
interface Node {
  name: string;
  attributes: Record<string, string>;
  children: (Node | string)[];
}
const isWanted = (child: Child): child is Node | string => (typeof child === "string" ? child.trim() !== "" : Boolean(child));

/** An element, or nothing when all it would hold is empty. */
function element(name: string, attributes: Record<string, string>, ...children: Child[]): Node | null {
  const wanted = children.filter(isWanted);
  return wanted.length ? { name, attributes, children: wanted } : null;
}
const cbc = (name: string, value: string, attributes: Record<string, string> = {}) => element(`cbc:${name}`, attributes, value.trim());
const cac = (name: string, ...children: Child[]) => element(`cac:${name}`, {}, ...children);

const escape = (text: string) =>
  text
    // XML 1.0 has no place for these characters, not even escaped.
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

function print(node: Node, depth = 0): string {
  const pad = "  ".repeat(depth);
  const attributes = Object.entries(node.attributes).map(([name, value]) => ` ${name}="${escape(value)}"`).join("");
  const inner = node.children.map((child) => (typeof child === "string" ? escape(child) : `\n${print(child, depth + 1)}`)).join("");
  const closing = node.children.some((child) => typeof child !== "string") ? `\n${pad}` : "";
  return `${pad}<${node.name}${attributes}>${inner}${closing}</${node.name}>`;
}

/** Codes of UN/ECE recommendation 20 for the units people write most. Everything else is "one of it". */
const UNITS: [RegExp, string][] = [
  [/^(h|hrs?|hours?|std\.?|stunden?|heures?|horas?|ore|uur|godz\.?|saat)$/i, "HUR"],
  [/^(d|days?|tage?|jours?|días?|dias?|giorni|dagen|dni|gün)$/i, "DAY"],
  [/^(mo|months?|monate?|mois|meses|mesi|maanden|ay)$/i, "MON"],
  [/^(kg|kgs)$/i, "KGM"],
  [/^(km)$/i, "KMT"],
  [/^(m|metres?|meters?)$/i, "MTR"],
  [/^(m²|m2|qm|sqm)$/i, "MTK"],
  [/^(l|litres?|liters?)$/i, "LTR"],
];
export const unitCode = (unit: string): string => UNITS.find(([pattern]) => pattern.test(unit.trim()))?.[1] ?? "C62";

/** Which kind of tax a name stands for, in the codes of UN/CEFACT 5153. */
export const taxScheme = (name: string): string => (/\b(gst|hst)\b/i.test(name) ? "GST" : /\bsales\b/i.test(name) ? "LOC" : "VAT");

/** "VAT no. IE1234567T" without the words in front, because a computer only wants the number. */
export function bareTaxId(input: string): string {
  const parts = input.trim().split(/\s+/);
  const first = parts.findIndex((part) => /\d/.test(part));
  if (first < 0) return input.trim();
  return parts.slice(first > 0 && /^[A-Z]{2}$/.test(parts[first - 1]) ? first - 1 : first).join(" ");
}

function partyNode(party: Party): Node | null {
  const lines = party.address.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  return cac(
    "Party",
    cbc("WebsiteURI", party.website),
    cac("PartyName", cbc("Name", party.name)),
    cac("PostalAddress", ...lines.map((line) => cac("AddressLine", cbc("Line", line)))),
    party.taxId.trim() ? cac("PartyTaxScheme", cbc("CompanyID", bareTaxId(party.taxId)), cac("TaxScheme", cbc("ID", "VAT"))) : null,
    cac("PartyLegalEntity", cbc("RegistrationName", party.name)),
    cac("Contact", cbc("Name", party.contactName), cbc("Telephone", party.phone), cbc("ElectronicMail", party.email)),
  );
}

export type UblProblem = "quote" | "cancelled" | "number" | "date" | "seller" | "buyer" | "lines";

/** What is missing before the file makes sense to a computer, or null when it is complete. */
export function ublProblem(doc: InvoiceDocument): UblProblem | null {
  if (doc.type === "quote") return "quote";
  if (doc.status === "cancelled") return "cancelled";
  if (!doc.number.trim()) return "number";
  if (!parseIsoDate(doc.issueDate)) return "date";
  if (!doc.business.name.trim()) return "seller";
  if (!doc.client.name.trim()) return "buyer";
  if (!doc.items.length) return "lines";
  return null;
}

/** `words` are those of the document, for the reason why no tax is charged. */
export function ublInvoice(doc: InvoiceDocument, { t }: Pick<Words, "t"> = english): string {
  const totals = computeTotals(doc);
  const currencyID = doc.currency.code;
  const money = (name: string, value: Dec) => cbc(name, value.toFixed(clampDecimals(doc.currency.decimals)), { currencyID });
  const byId = new Map(doc.taxes.map((tax) => [tax.id, tax]));
  const percent = (value: string) => (parseDecimal(value) ?? ZERO).toFixed();
  /** `why` adds the reason, which the standard wants once, where the taxes are added up. */
  const category = (tag: string, tax: TaxRate, why = false) => {
    const rate = parseDecimal(tax.rate) ?? ZERO;
    const reason = reasonOf(tax, rate);
    return cac(
      tag,
      cbc("ID", reason?.code ?? (rate.isZero() ? "Z" : "S")),
      // What is not subject to tax has no rate, not even zero.
      reason?.code === "O" ? null : cbc("Percent", rate.toFixed()),
      why && reason ? cbc("TaxExemptionReasonCode", reason.exemption) : null,
      why && reason ? cbc("TaxExemptionReason", t(reason.sentence)) : null,
      cac("TaxScheme", cbc("ID", taxScheme(tax.name)), cbc("Name", tax.name)),
    );
  };
  const taxesOf = (ids: readonly string[]) => ids.map((id) => byId.get(id)).filter((tax) => tax !== undefined);
  /** The document discount, once for all lines that are taxed alike, because it lowers what their tax is charged on. */
  const discounts = totals.shares
    .filter(({ net, base }) => !net.equals(base))
    .map(({ taxIds, net, base }) =>
      cac(
        "AllowanceCharge",
        cbc("ChargeIndicator", "false"),
        cbc("AllowanceChargeReason", "Discount"),
        doc.discount.type === "percent" ? cbc("MultiplierFactorNumeric", percent(doc.discount.value)) : null,
        money("Amount", net.minus(base)),
        doc.discount.type === "percent" ? money("BaseAmount", net) : null,
        ...taxesOf(taxIds).map((tax) => category("TaxCategory", tax)),
      ),
    );

  const { accountNumber, accountHolder, swift, bankName, routing } = doc.payment;
  const iban = looksLikeIban(accountNumber);
  const account = iban ? compactIban(accountNumber) : accountNumber.trim();
  const branch = isBic(swift) ? swift.replace(/\s/g, "").toUpperCase() : routing.trim();
  const notes = [doc.subject, doc.notes].map((text) => text.trim()).filter(Boolean);

  // The order of the elements is part of the standard.
  const children: Child[] = [
    cbc("UBLVersionID", "2.1"),
    cbc("ID", doc.number),
    cbc("IssueDate", doc.issueDate),
    cbc("DueDate", doc.dueDate),
    cbc("InvoiceTypeCode", doc.type === "proforma" ? "325" : "380"),
    ...notes.map((note) => cbc("Note", note)),
    cbc("DocumentCurrencyCode", currencyID),
    doc.reference.trim() ? cac("OrderReference", cbc("ID", doc.reference)) : null,
    cac("AccountingSupplierParty", partyNode(doc.business)),
    cac("AccountingCustomerParty", partyNode(doc.client)),
    account
      ? cac(
          "PaymentMeans",
          // 58 is a SEPA credit transfer, 30 any other one.
          cbc("PaymentMeansCode", iban && currencyID === "EUR" ? "58" : "30"),
          cbc("PaymentDueDate", doc.dueDate),
          cbc("PaymentID", doc.number),
          cac(
            "PayeeFinancialAccount",
            cbc("ID", account),
            cbc("Name", accountHolder.trim() || doc.business.name),
            branch || bankName.trim() ? cac("FinancialInstitutionBranch", cbc("ID", branch), cbc("Name", bankName)) : null,
          ),
        )
      : null,
    cac("PaymentTerms", cbc("Note", doc.terms)),
    ...discounts,
    totals.shipping.isZero() ? null : cac("AllowanceCharge", cbc("ChargeIndicator", "true"), cbc("AllowanceChargeReason", "Shipping and fees"), money("Amount", totals.shipping)),
    cac(
      "TaxTotal",
      money("TaxAmount", totals.taxTotal),
      ...totals.taxes.map((used) => {
        const tax = byId.get(used.id);
        return tax ? cac("TaxSubtotal", money("TaxableAmount", used.base), money("TaxAmount", used.amount), category("TaxCategory", tax, true)) : null;
      }),
    ),
    cac(
      "LegalMonetaryTotal",
      money("LineExtensionAmount", totals.subtotal),
      money("TaxExclusiveAmount", totals.taxableAmount.plus(totals.shipping)),
      money("TaxInclusiveAmount", totals.total),
      totals.documentDiscount.isZero() ? null : money("AllowanceTotalAmount", totals.documentDiscount),
      totals.shipping.isZero() ? null : money("ChargeTotalAmount", totals.shipping),
      totals.amountPaid.isZero() ? null : money("PrepaidAmount", totals.amountPaid),
      money("PayableAmount", totals.balanceDue),
    ),
    ...doc.items.map((item, i) => {
      const line = totals.lines[i];
      // A price is never negative there. What is given back is a negative quantity.
      const back = line.unitPrice.isNegative();
      return cac(
        "InvoiceLine",
        cbc("ID", String(i + 1)),
        cbc("InvoicedQuantity", (back ? line.quantity.negated() : line.quantity).toFixed(), { unitCode: unitCode(item.unit) }),
        money("LineExtensionAmount", line.net),
        line.discountAmount.isZero()
          ? null
          : cac("AllowanceCharge", cbc("ChargeIndicator", "false"), cbc("AllowanceChargeReason", "Discount"), cbc("MultiplierFactorNumeric", line.discountPercent.toFixed()), money("Amount", line.discountAmount), money("BaseAmount", line.gross)),
        cac("Item", cbc("Description", item.details), cbc("Name", item.description.trim() || `${i + 1}`), ...taxesOf(item.taxIds).map((tax) => category("ClassifiedTaxCategory", tax))),
        cac("Price", cbc("PriceAmount", line.unitPrice.abs().toFixed(), { currencyID })),
      );
    }),
  ];
  const root: Node = {
    name: "Invoice",
    attributes: {
      xmlns: "urn:oasis:names:specification:ubl:schema:xsd:Invoice-2",
      "xmlns:cac": "urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2",
      "xmlns:cbc": "urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2",
    },
    children: children.filter(isWanted),
  };
  return `<?xml version="1.0" encoding="UTF-8"?>\n${print(root)}\n`;
}
