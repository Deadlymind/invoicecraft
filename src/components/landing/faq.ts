export const FAQ: { q: string; a: string }[] = [
  {
    q: "Is InvoiceCraft really free?",
    a: "Yes. There is no account, no subscription, no document limit and no watermark on your PDFs. The app runs entirely in your browser, so there are no servers for us to charge you for.",
  },
  {
    q: "Where is my data stored? Is it private?",
    a: "Everything — business details, clients, documents and your logo — is saved in your browser's local storage on your device. Nothing is uploaded to a server. Clearing your browser data removes it, so use “Export all” to keep a JSON backup.",
  },
  {
    q: "Can I create quotations and proforma invoices too?",
    a: "Yes. Switch between invoice, quotation and proforma invoice at any time. Labels adapt automatically (for example “Valid until” on a quote), and you can convert a quote into an invoice in one click.",
  },
  {
    q: "Which currencies are supported?",
    a: "More than 25 currencies including USD, EUR, GBP and TND, plus fully custom currencies. You control the symbol, its position, the number format (1,234.56 or 1.234,56 and more) and the decimal precision from 0 to 4 places — e.g. 3 for the Tunisian dinar.",
  },
  {
    q: "How accurate are the calculations?",
    a: "All arithmetic uses exact decimal maths instead of floating-point numbers, so you will never see errors like 0.1 + 0.2 = 0.30000000000000004. Line amounts, discounts and each tax are rounded half-up to your chosen precision, and totals are sums of the rounded figures, so the numbers on the page always add up.",
  },
  {
    q: "Can I use several tax rates on one invoice?",
    a: "Yes. Define as many rates as you need (for example VAT and a local levy), then choose which ones apply on each line. A document-level discount is spread proportionally across the lines before tax is calculated, and each rate is shown separately in the totals.",
  },
  {
    q: "Are the invoices compliant with the tax rules in my country?",
    a: "InvoiceCraft is a general-purpose document tool and does not claim compliance with any specific jurisdiction. Invoicing rules (required fields, numbering, tax wording, e-invoicing mandates) vary by country — check what applies to you or ask an accountant, then add the required details to the fields provided.",
  },
  {
    q: "What happens with long invoices?",
    a: "The PDF engine splits long documents across as many A4 pages as needed. Table headers repeat on every page, rows are never cut in half, and each page gets a page number.",
  },
  {
    q: "Can I add my logo and brand colours?",
    a: "Yes. Upload a PNG, JPG, SVG or WebP logo and pick any accent colour. Choose between three templates — Modern, Classic and Minimal — and switch at any time without losing data.",
  },
  {
    q: "How do I move my documents to another computer?",
    a: "Use “Export all” on the documents page to download a JSON file, then “Import JSON” on the other device. You can also export or import a single document from the editor.",
  },
  {
    q: "Does it work on my phone?",
    a: "Yes. The editor adapts to small screens with an Edit / Preview switch, and you can download or share the PDF directly from your mobile browser.",
  },
];
