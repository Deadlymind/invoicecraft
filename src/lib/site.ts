export const SITE = {
  name: "InvoiceCraft",
  title: "InvoiceCraft: invoices that add themselves up",
  description:
    "Write invoices, quotations and proformas on the paper itself: change a number and the totals follow. Payment code, reminders, a ledger of what is paid and late, and a clean PDF. Free, without an account, and your data stays in your browser.",
  source: "https://github.com/Deadlymind/invoicecraft",
  url: (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, ""),
};
