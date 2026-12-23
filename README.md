# InvoiceCraft

**Live site: [invoicecraft.deadlymind.com](https://invoicecraft.deadlymind.com)**

A free, private invoice and quotation generator for freelancers and small businesses.
Create **invoices, quotations and proforma invoices** with a live A4 preview, then download a
professional PDF or print it. No sign-up, no backend, no watermark. Everything stays in the browser.

![Stack](https://img.shields.io/badge/Next.js-16-black) ![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6) ![License](https://img.shields.io/badge/data-100%25%20local-4f46e5)

## Two designs

Two designs of this app live at the same address: the classic one, which visitors see first, and the new one. The button in the header changes between them, and a cookie remembers the choice. This branch holds the classic design; the new one is in the branch [`new-design`](https://github.com/Deadlymind/invoicecraft/tree/new-design). `.github/workflows/publish.yml` builds both and publishes them together, and `src/design/` explains how the change works.

## Features

- **Three document types**: invoice, quotation, proforma. Labels adapt (“Valid until”, “Balance due”…) and a quote converts to an invoice in one click.
- **Business & client details**, with logo upload (PNG/JPG/SVG/WebP, resized and stored locally) and a “saved clients” picker.
- **Numbering & dates**: automatic sequential numbers per type (`INV-0001`, `QUO-0001`, `PRO-0001`), a reference/PO field, issue and due dates with +7/+14/+30/+60 shortcuts, and five date formats.
- **Line items** with description, details, quantity, unit, unit price, line discount %, and any combination of tax rates. Duplicate, reorder and remove lines.
- **Multiple tax rates**, a document-level discount (% or fixed), shipping/fees, and amount paid / balance due.
- **Exact money maths** with `decimal.js` (see [Calculation rules](#calculation-rules)).
- **25+ currencies** including USD, EUR, GBP and TND, plus custom currencies. Symbol, symbol position, number format (`1,234.56`, `1.234,56`, `1 234,56`, `1'234.56`) and **0–4 decimal places** are all configurable.
- **Payment details**: bank, account holder, IBAN/account number, SWIFT/BIC, routing/sort code, payment link and instructions.
- **Notes and terms** on every document.
- **Three templates** (Modern, Classic, Minimal) with a custom **accent colour**.
- **Real-time preview** in a split-screen editor on desktop; an Edit/Preview switch on mobile.
- **A4 PDF download** generated in the browser with embedded fonts. Long documents span several pages, with a repeating table header, “continued” marker and page numbers. No watermark.
- **Print** directly from the browser with print-specific CSS.
- **Drafts saved automatically** in `localStorage`, plus a documents dashboard with search, filters and status tracking.
- **Duplicate** any document. **Import / export JSON** for one document or a full backup.
- **Light and dark mode**, responsive layout, SEO landing page with FAQ (JSON-LD), sitemap, robots and Open Graph image.

## Tech stack

| Concern | Choice |
| --- | --- |
| Framework | Next.js 16 (App Router, Turbopack, Cache Components) |
| Language | TypeScript (strict) |
| Styling | Tailwind CSS v4 + shadcn/ui (Radix) + Lucide icons |
| PDF | `@react-pdf/renderer`, lazy-loaded on first export |
| Maths | `decimal.js` |
| Storage | `localStorage` (no server, no auth) |
| Fonts | IBM Plex Sans / Serif (SIL OFL), self-hosted in `public/fonts` |

## Getting started

Requires Node.js 20.9 or later.

```bash
npm install
npm run dev          # http://localhost:3000
```

### Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run build` | Production build |
| `npm start` | Serve the production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript, no emit |
| `npm test` | Self-tests for money maths, formatting and JSON import/export |
| `npm run pdf:sample` | Render a 45-line, multi-page sample PDF in each template to your temp folder |
| `npm run check` | lint → typecheck → test → build |

## Project structure

```
src/
  app/
    page.tsx               Landing page, features, template showcase, FAQ (+ JSON-LD)
    app/                   /app: documents dashboard (search, filter, import/export, duplicate, delete)
    editor/                /editor?id=… editor (client-only); /editor?new=invoice|quote|proforma|sample creates one
    sitemap.ts robots.ts opengraph-image.tsx icon.svg
  components/
    document/
      html-templates.tsx   On-screen and print templates (sized in pt to match the PDF)
      pdf-templates.tsx    react-pdf templates (same layout, paginated)
      scaled-preview.tsx   Fits an A4 sheet to the available width
      tokens.ts            Shared colours, margins and column widths
    editor/                Editor shell, form sections, line items, field primitives
    landing/               Template showcase and FAQ content
    ui/                    shadcn/ui components
  lib/
    money.ts               Decimal parsing, totals, rounding, currency formatting
    view-model.ts          Turns a document into formatted, render-ready data (shared by HTML and PDF)
    store.ts               localStorage store (useSyncExternalStore, cross-tab sync)
    defaults.ts            Types' defaults, numbering, sample data, import normalisation
    pdf-export.ts          Browser-side PDF generation and download
    json-io.ts             JSON import/export
    currencies.ts dates.ts image.ts types.ts
scripts/                   self-test.ts, pdf-check.tsx
```

The HTML preview and the PDF both render from the same **view model** (`buildDocView`), so numbers, labels and
visibility rules are always the same. The templates share sizes in points, so the preview closely matches the PDF.

## Calculation rules

All arithmetic uses arbitrary-precision decimals. No floating-point numbers are involved.

1. **Line gross** = quantity × unit price, rounded half-up to the currency precision.
2. **Line discount** = gross × discount %, rounded. **Line amount** = gross − line discount.
3. **Subtotal** = sum of line amounts.
4. **Document discount** (percent of subtotal, or a fixed amount capped at the subtotal), rounded.
5. **Each tax rate**: its base is the sum of the line amounts it applies to, reduced proportionally by the document
   discount and rounded. The tax amount is base × rate, rounded. Each rate is shown on its own line.
6. **Total** = subtotal − document discount + taxes + shipping/fees (shipping is not taxed).
7. **Balance due** = total − amount paid (invoices and proformas).

Because every printed figure is already rounded, the totals on the page always add up. Quantities and unit prices
accept either `,` or `.` as the decimal separator.

> InvoiceCraft is a document tool. It does **not** claim compliance with the invoicing or tax rules of any
> jurisdiction. Users are responsible for the content of their documents (required fields, tax wording, numbering).

## Privacy & data

- No backend, no analytics, no third-party requests. Fonts are self-hosted.
- Documents and default settings live in `localStorage` under `invoicecraft.documents.v1` and `invoicecraft.profile.v1`.
- Logos are re-encoded as PNG (max 600 px) to keep storage small. Browsers typically allow ~5 MB per site.
- Clearing site data deletes everything. Use **Export all** on `/app` for backups.
- Imported JSON is validated and normalised field by field. Unknown fields are dropped, and logos must be PNG/JPEG data URLs.

## Deployment

The app is fully static (every route is prerendered), so it runs on any Node host or platform that supports Next.js.

Set the public URL so canonical links, the sitemap and Open Graph tags are correct:

```bash
NEXT_PUBLIC_SITE_URL=https://invoices.example.com
```

### Vercel (recommended)

1. Push the repository to GitHub, GitLab or Bitbucket.
2. In Vercel, choose **Add New → Project** and import the repo. The framework is detected automatically.
3. Add the `NEXT_PUBLIC_SITE_URL` environment variable and deploy.

Or from the CLI:

```bash
npm i -g vercel
vercel --prod
```

### Netlify

Import the repository. Netlify’s Next.js runtime is detected automatically (build command `npm run build`).
Add `NEXT_PUBLIC_SITE_URL` under **Site configuration → Environment variables**.

### Any Node.js server / VPS

```bash
npm ci
NEXT_PUBLIC_SITE_URL=https://invoices.example.com npm run build
PORT=3000 npm start
```

Put it behind a reverse proxy (Nginx, Caddy) for HTTPS, and keep it running with a process manager such as `pm2` or systemd.

### Docker

```dockerfile
FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
ARG NEXT_PUBLIC_SITE_URL
ENV NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL
RUN npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app ./
EXPOSE 3000
CMD ["npm", "start"]
```

```bash
docker build --build-arg NEXT_PUBLIC_SITE_URL=https://invoices.example.com -t invoicecraft .
docker run -p 3000:3000 invoicecraft
```

## Known limitations

- The embedded IBM Plex fonts cover Latin (including extended), Greek and Cyrillic. Right-to-left and CJK scripts
  (e.g. Arabic, Chinese) are not yet supported in the PDF. For those, add a suitable font to `public/fonts` and
  register it in `registerPdfFonts`.
- Data is per browser and per device. Use JSON export/import to move it.
- Browser printing differs slightly from the PDF (the browser controls page breaks and headers/footers). Turn off the
  browser’s “Headers and footers” option for the cleanest print.

## License & credits

IBM Plex fonts © IBM Corp., licensed under the SIL Open Font License 1.1 (`public/fonts/OFL-LICENSE.txt`).
