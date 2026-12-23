/** Questions people ask, for the FAQ page, the home page and search engines. */
export const FAQ: { id: string; q: string; a: string }[] = [
  {
    id: "free",
    q: "Is InvoiceCraft really free?",
    a: "Yes. Create as many documents as you like in your browser, without an account or subscription. Your PDFs have no watermark.",
  },
  {
    id: "storage",
    q: "Where is my data stored? Is it private?",
    a: "Everything you write, including clients, prices and your logo, is kept in the storage of this browser on this device. Nothing is uploaded. If you clear the data of your browser, your documents are gone too, so download a backup now and then. InvoiceCraft reminds you.",
  },
  {
    id: "types",
    q: "Can I create quotations and proforma invoices too?",
    a: "Yes. Switch between invoice, quotation and proforma invoice at any time, and the words on the paper follow. When a quotation is accepted, one button turns it into an invoice with a number and a due date of its own.",
  },
  {
    id: "payment-code",
    q: "What is the square code next to the bank details?",
    a: "It is a payment code that most banking apps in the euro area can read. It fills in the name, the account, the amount and the invoice number. It appears on its own when an invoice is in euros and has a valid IBAN, and you can switch it off.",
  },
  {
    id: "late",
    q: "How do I see what is still unpaid?",
    a: "My documents works like a ledger. It adds up what you have invoiced, what has been paid, what is open and what is late, by month and by client, and puts the late ones on top. For a late invoice it writes the reminder letter.",
  },
  {
    id: "currencies",
    q: "Which currencies are supported?",
    a: "66 currencies, and any other one you type in yourself. You choose the sign and where it stands, the way of writing numbers, such as 1,234.56 or 1.234,56, and between 0 and 4 decimal places.",
  },
  {
    id: "accuracy",
    q: "How accurate are the calculations?",
    a: "All arithmetic uses exact decimal maths instead of floating-point numbers, so you will never see errors like 0.1 + 0.2 = 0.30000000000000004. Line amounts, discounts and each tax are rounded half-up to your chosen precision, and totals are sums of the rounded figures, so the numbers on the page always add up.",
  },
  {
    id: "taxes",
    q: "Can I use several tax rates on one invoice?",
    a: "Yes. Define as many rates as you need (for example VAT and a local levy), then choose which ones apply on each line. A document-level discount is spread proportionally across the lines before tax is calculated, and each rate is shown separately in the totals.",
  },
  {
    id: "no-tax",
    q: "What if I charge no tax?",
    a: "Then add none. If the law wants the reason on the invoice, for example for reverse charge or an export, add a tax of 0% in the totals and choose the reason there. It is printed below the sums and goes into the e-invoice.",
  },
  {
    id: "rules",
    q: "Are the invoices compliant with the tax rules in my country?",
    a: "InvoiceCraft does not check that. Which details an invoice needs, how it is numbered and whether it has to be an electronic one differs from country to country. Find out what applies to you or ask an accountant. A detail without a field of its own, such as the date of delivery, fits into the subject or the notes.",
  },
  {
    id: "e-invoice",
    q: "What is the e-invoice file good for?",
    a: "It is the same invoice in UBL 2.1, a format that accounting programs read. It has not been checked against the extra rules of a country or network, such as XRechnung or Peppol, so ask your client which kind they accept.",
  },
  {
    id: "table",
    q: "Can I take lines from a spreadsheet?",
    a: "Yes. Drop a CSV or TSV file on the invoice, or copy the cells and paste them into a line. The first row needs headings such as Description, Quantity and Price. Other Loadout apps, such as CalcCanvas and TimeMirror, can send their table straight here.",
  },
  {
    id: "long",
    q: "What happens with long invoices?",
    a: "They take as many A4 pages as they need. The head of the table is repeated on every page, and each page has a number.",
  },
  {
    id: "logo",
    q: "Can I add my logo and brand colours?",
    a: "Yes. Add a logo as PNG, JPG, SVG or WebP and pick any colour. There are four designs, and you can change your mind at any time without losing a word.",
  },
  {
    id: "move",
    q: "How do I move my documents to another computer?",
    a: "On My documents, download a backup. Open the file on the other computer in the same place, and everything is there, including your saved details. Documents you already have are not doubled.",
  },
  {
    id: "classic",
    q: "Where are my documents from the classic design?",
    a: "In both designs. This one copies what you have saved in the classic design, also later on, and leaves the originals as they are. It does not work the other way round: what you write or change here is only here.",
  },
  {
    id: "phone",
    q: "Does it work on my phone?",
    a: "Yes. On a small screen you edit the invoice in large type and look at the sheet of paper whenever you like. The PDF can be sent straight from the phone.",
  },
];
