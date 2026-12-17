export const SITE = {
  name: "InvoiceCraft",
  tagline: "Free invoice & quotation generator",
  description:
    "Create professional invoices, quotations and proforma invoices in your browser. Live preview, three print-ready templates, multi-currency, taxes and discounts, and instant A4 PDF download. Free, no sign-up, no watermark — your data never leaves your device.",
  url: (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, ""),
};
