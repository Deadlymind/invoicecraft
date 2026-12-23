export type DocumentType = "invoice" | "quote" | "proforma";
export type DocumentStatus = "draft" | "sent" | "paid" | "accepted" | "cancelled";
export type TemplateId = "ledger" | "modern" | "classic" | "minimal";
export type NumberFormat = "comma-dot" | "dot-comma" | "space-comma" | "apostrophe-dot" | "lakh-dot";
export type SymbolPosition = "before" | "after";
export type DateFormat = "YYYY-MM-DD" | "DD/MM/YYYY" | "MM/DD/YYYY" | "DD.MM.YYYY" | "D MMM YYYY" | "MMM D, YYYY";
export type DiscountType = "percent" | "fixed";

export interface Party {
  name: string;
  contactName: string;
  email: string;
  phone: string;
  address: string;
  taxId: string;
  website: string;
}

export interface BusinessInfo extends Party {
  /** PNG/JPEG data URL, already resized on upload. */
  logo: string;
}

/** Why no tax is charged: see tax.ts. */
export type TaxReason = "reverse" | "intra" | "export" | "exempt" | "outside";

export interface TaxRate {
  id: string;
  name: string;
  /** Percent as a decimal string, e.g. "19" or "7.5". */
  rate: string;
  /** Only means something at a rate of zero. */
  reason?: TaxReason;
}

export interface LineItem {
  id: string;
  description: string;
  details: string;
  /** Decimal strings, kept as typed so editing stays natural. */
  quantity: string;
  unit: string;
  unitPrice: string;
  /** Line discount in percent. */
  discount: string;
  taxIds: string[];
}

export interface CurrencySettings {
  code: string;
  symbol: string;
  decimals: number;
  symbolPosition: SymbolPosition;
  numberFormat: NumberFormat;
}

export interface PaymentInfo {
  bankName: string;
  accountHolder: string;
  accountNumber: string;
  swift: string;
  routing: string;
  paymentLink: string;
  instructions: string;
}

export interface DocumentOptions {
  dateFormat: DateFormat;
  showUnitColumn: boolean;
  showLogo: boolean;
  /** Print the SEPA payment code when the document has what it needs. */
  showPaymentCode: boolean;
  /** Print the round stamp with the status. */
  showStamp: boolean;
}

export interface InvoiceDocument {
  id: string;
  schemaVersion: 1;
  type: DocumentType;
  status: DocumentStatus;
  /** Optional custom heading, e.g. "Tax Invoice". Empty uses the default for the type. */
  title: string;
  /** One line on what the document is about, printed above the table. */
  subject: string;
  number: string;
  reference: string;
  issueDate: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD, "valid until" for quotes
  /** The day the money arrived, once the status is "paid". YYYY-MM-DD or empty. */
  paidOn: string;
  /** The days a reminder was written, YYYY-MM-DD, oldest first. */
  reminders: string[];
  /** Language of the printed words, such as "de". Empty follows the language of the app. */
  language: string;
  business: BusinessInfo;
  client: Party;
  items: LineItem[];
  taxes: TaxRate[];
  discount: { type: DiscountType; value: string };
  shipping: string;
  amountPaid: string;
  currency: CurrencySettings;
  payment: PaymentInfo;
  notes: string;
  terms: string;
  template: TemplateId;
  accentColor: string;
  options: DocumentOptions;
  createdAt: string; // ISO
  updatedAt: string; // ISO
}

/** Defaults the user saves for future documents. */
export interface Profile {
  business: BusinessInfo;
  payment: PaymentInfo;
  currency: CurrencySettings;
  taxes: TaxRate[];
  notes: string;
  terms: string;
  template: TemplateId;
  accentColor: string;
  options: DocumentOptions;
}
