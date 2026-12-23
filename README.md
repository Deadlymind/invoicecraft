![The start page of InvoiceCraft: an invoice on salmon paper, with the headline "Change a number. The rest adds up." in its subject line](.github/screenshot.jpg)

# InvoiceCraft

Write invoices, quotations and proforma invoices on the paper itself, download them as a PDF, and keep all of them in a ledger that knows what is paid, open and late. Free, without an account, and nothing leaves your browser.

**[invoicecraft.deadlymind.com](https://invoicecraft.deadlymind.com)**

## What it can do

**Writing**

- The A4 sheet is the editor. Click a line, a price or the notes and type. The parts with more to fill in, such as your address, the client, dates, taxes and bank details, open their fields right beside them.
- Invoice, quotation and proforma invoice. Each has its own number series, and one button turns an accepted quotation into an invoice.
- Any number of tax rates, several on one line if needed, each with the net amount it is on. A rate of 0% can say why no tax is charged, for example for reverse charge or an export. Discounts per line and on the whole document, shipping, and what has been paid already.
- Lines from a spreadsheet: drop a CSV or TSV file, paste the cells, or send a table from another Loadout app. It finds the columns by their headings and says what it has left out.
- 66 currencies and any other one you type in. You choose symbol, position, number format and 0 to 4 decimal places.
- Four designs, any accent colour, and your logo. The document can be in another language than the app: 20 are there, including Arabic from right to left.
- Undo and redo for everything, automatic saving, shortcuts and a command palette (press `?` for the list). On a phone the document runs down the screen in large type instead of a tiny sheet.

**Sending**

- PDF with real text, page numbers and a repeated table head on long documents, and a payment link that can be clicked. No watermark. Printing gives the same sheet.
- A payment code (SEPA credit transfer, EPC069-12) on invoices in euros with a valid IBAN. Banking apps read name, account, amount and reference from it.
- The same invoice as a UBL 2.1 file for accounting programs.
- The due date as a calendar file, and a reminder letter for a late invoice in three tones.

**Keeping track**

- *My documents* is a ledger: what was invoiced, paid, open and late, by month and by client, as a chart or a table, for each currency. The late ones come first.
- Search and filters, repeat an invoice next month, duplicate, mark as paid, delete. All of it can be undone, also with Ctrl+Z.
- Backup of everything in one file. Opening it twice doubles nothing. The ledger reminds you when documents have changed since the last backup.

InvoiceCraft does not check whether a document follows the tax rules of your country, and the e-invoice file has not been checked against the additional rules of XRechnung, Peppol or other networks.

## Privacy

There is no account, no server that receives your data and no tracking. Documents, clients, saved defaults and your logo are in the `localStorage` of your browser. The one cookie there is remembers the design if you change it. After the first visit the app also opens without a connection. Clearing the data of the site deletes your documents, so keep a backup.

## Two designs

Two designs of this app live at the same address: the classic one, which visitors see first, and this new one. The button in the header changes between them, and a cookie remembers the choice. The branch `new-design` holds the finished state of the new design, [`main`](https://github.com/Deadlymind/invoicecraft/tree/main) the classic one. `.github/workflows/publish.yml` on `main` builds both and publishes them together, and `src/design/` explains how the change works.

Both keep their documents in the same browser under names of their own. This design copies what is saved or changed in the classic one, field by field (`src/lib/classic.ts`), and never writes there. Only “Clear saved work” on the privacy page deletes both. A new number also looks at the documents that are only in the classic design. That one counts by itself and can give a number once more; the editor here then says so. From a document that exists only here, the button leads to the list of the classic design.

## How it is built

A static site: Next.js 16 with the App Router, React 19 and TypeScript, exported to plain files. The design is hand-written CSS, without a component library. The only other libraries are [decimal.js](https://mikemcl.github.io/decimal.js/) for the sums, [react-pdf](https://react-pdf.org) for the PDF, [Lucide](https://lucide.dev) for the icons and next-themes.

Parts that may be interesting:

- **One view model for the paper and the PDF.** `buildDocView` turns a document into finished texts and rows. The sheet on screen (`src/paper/designs.tsx`, `blocks.tsx`) and the PDF (`pdf.tsx`) are drawn from it with the same measures in points, so that both agree. On screen one point is as wide as 1/595 of the sheet, which is why the sheet also works as a small preview.
- **Sums without floating-point errors.** All amounts are exact decimals, and every printed figure is rounded before it is added up. What stands on the page therefore always adds up. See the [rules](#how-the-sums-are-made) below.
- **Numbers the way people type them.** `1.234,56`, `1,234.56`, `1 234,56`, `1’234.56` and `12,34,567`, also with Arabic, Persian, Hindi or Bengali digits.
- **Its own payment code.** `qr.ts` encodes the QR code, `payment-code.ts` writes the text of EPC069-12, and `iban.ts` checks length and checksum for each country. A browser test takes a picture of the finished invoice and decodes it with another library.
- **Digits that stand under each other.** The digits of the text face have different widths. `scripts/figures.mjs` makes a small font from it while building, in which all ten are equally wide, for the ledger, the paper and the PDF.
- **The PDF is made beside the page.** A web worker loads the PDF library, lays the pages out and hands back the finished file, so typing goes on while a long invoice is drawn.
- **Every script in the PDF.** Latin, Greek and Cyrillic are embedded as text. Texts in other scripts are drawn by the browser and put into the PDF as sharp pictures, because the PDF library cannot shape them. Only the page itself can draw them, so these documents are made there.
- **Translated without a rebuild.** The English text is the key of a dictionary for each language, loaded when it is needed.

```
src/
  app/        the pages: home, app (documents), editor, faq, privacy
  home/       the invoice on the start page and the sections below it
  editor/     the invoice book: paper, panels, phone version, dialogs
  ledger/     the overview, the chart and the lines of all documents
  paper/      the four designs on screen and as a PDF, and typing on them
  parts/      fields, menus, dialogs and panels
  lib/        the engine without any interface: sums, numbers, dates, storage, payment code, e-invoice, letters
  kit/        shared by all Loadout apps: command palette, undo, files, offline
e2e/          browser tests
```

### How the sums are made

1. **Line** = quantity × price, rounded half up to the decimal places of the currency, less its discount, rounded.
2. **Subtotal** = sum of the lines.
3. **Discount on the document**: a percentage of the subtotal, or a fixed amount up to the subtotal.
4. **Each tax rate**: the lines it applies to, less their share of the document discount, times the rate, rounded. The shares are rounded so that together they are exactly the discount.
5. **Total** = subtotal − discount + taxes + shipping. Shipping is not taxed.
6. **Balance due** = total − what has been paid.

## Development

Node 22 or newer.

```bash
npm install
npm run dev         # http://localhost:3000
npm run build       # the finished site in out/
npm run lint
npm run typecheck
npm test            # unit tests of the engine
npm run e2e         # browser tests with the site in out/, needs Chrome
```

Every push to `main` builds the site and publishes it. Set `NEXT_PUBLIC_SITE_URL` to build it for another address.

The fonts Besley, Be Vietnam Pro, IBM Plex and Noto Sans are under the SIL Open Font License.

InvoiceCraft is part of [Loadout](https://deadlymind.com/en/loadout), a set of free tools that run in the browser.
