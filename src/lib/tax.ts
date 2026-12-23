import type { TaxRate, TaxReason } from "./types";

/** Why no tax is charged. The invoice has to say so, and an e-invoice has a code for each of them (UN/CEFACT 5305). */
export const REASONS: { value: TaxReason; label: string; sentence: string; code: string; exemption: string }[] = [
  { value: "reverse", label: "Reverse charge", sentence: "Reverse charge: the customer accounts for the tax.", code: "AE", exemption: "VATEX-EU-AE" },
  { value: "intra", label: "Intra-Community supply", sentence: "Tax-exempt intra-Community supply.", code: "K", exemption: "VATEX-EU-IC" },
  { value: "export", label: "Export", sentence: "Tax-exempt export.", code: "G", exemption: "VATEX-EU-G" },
  { value: "exempt", label: "Exempt from tax", sentence: "Exempt from tax.", code: "E", exemption: "" },
  { value: "outside", label: "Not subject to tax", sentence: "Not subject to tax.", code: "O", exemption: "VATEX-EU-O" },
];

/** The reason that counts: only for a rate of zero. */
export const reasonOf = (tax: Pick<TaxRate, "reason">, rate: { isZero: () => boolean }) => (rate.isZero() ? REASONS.find(({ value }) => value === tax.reason) : undefined);
