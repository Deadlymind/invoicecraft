// What people do with InvoiceCraft: write, change, undo, download, find it again.
import { readFileSync } from "node:fs";
import { type Download, expect, type Locator, type Page, test } from "@playwright/test";
import type { InvoiceDocument } from "../src/lib/types";
import { breadth } from "../src/paper/measure";
import { cut, torn } from "./fits";
import { openReader, readCode, readPdf } from "./pdf";
import { png } from "./samples";
import { nameOf, overflow, report, settle, shoot, sizes, watch } from "./site";
import { speakInBrackets, writtenPast } from "./words";

const paper = (page: Page) => page.locator(".book-paper");
const field = (within: Locator, name: string) => within.getByRole("textbox", { name, exact: true });
const bytes = async (download: Download) => readFileSync(await download.path());
const download = async (page: Page, act: () => Promise<unknown>) => (await Promise.all([page.waitForEvent("download"), act()]))[0];
const DOCUMENTS = "invoicecraft.documents.v2";
/** The documents as they are kept in the browser. */
const kept = (page: Page) => page.evaluate((name) => (JSON.parse(localStorage.getItem(name) ?? "{}").documents ?? []) as InvoiceDocument[], DOCUMENTS);
/** Changes what is kept, as if somebody had written for an hour, and opens the page with it. */
async function rewrite(page: Page, change: (doc: InvoiceDocument) => void): Promise<void> {
  const shelf = await page.evaluate((name) => JSON.parse(localStorage.getItem(name) ?? "{}") as { documents: InvoiceDocument[] }, DOCUMENTS);
  shelf.documents.forEach(change);
  await page.evaluate(([name, text]) => localStorage.setItem(name, text), [DOCUMENTS, JSON.stringify(shelf)]);
  await page.reload();
  await settle(page);
}

async function open(page: Page, address: string): Promise<void> {
  await page.goto(address);
  await settle(page);
}
/** Opens the example and makes it a document of the visitor by changing one number. */
async function ownDocument(page: Page): Promise<void> {
  await open(page, "/editor/");
  await field(paper(page), "Quantity of line 1").fill("20");
  await expect(page).toHaveURL(/\/editor\/\?id=/);
}
/** Sends the open invoice off with a last day that is long over, so that it is late. */
async function makeLate(page: Page, within = paper(page)): Promise<void> {
  await within.getByRole("button", { name: "Edit number and dates" }).click();
  const details = page.getByRole("dialog", { name: "Number and dates" });
  await details.getByLabel("Issue date").fill("2026-01-05");
  await details.getByLabel("Due date").fill("2026-01-19");
  await page.keyboard.press("Escape");
  await expect(details).toBeHidden();
  await page.getByRole("combobox", { name: "Status" }).selectOption("sent");
}
/** A file or cells that arrive the way a browser hands them over. */
async function hand(target: Locator, kind: "drop" | "paste", { name, mimeType, buffer }: { name: string; mimeType: string; buffer: Buffer }): Promise<void> {
  await target.evaluate(
    (element, [kind, name, type, body]) => {
      const data = new DataTransfer();
      const bytes = Uint8Array.from(atob(body), (letter) => letter.charCodeAt(0));
      if (name) data.items.add(new File([bytes], name, { type }));
      else data.setData(type, new TextDecoder().decode(bytes));
      const about = { bubbles: true, cancelable: true };
      if (kind === "paste") element.dispatchEvent(new ClipboardEvent("paste", { ...about, clipboardData: data }));
      else for (const step of ["dragenter", "dragover", "drop"]) element.dispatchEvent(new DragEvent(step, { ...about, dataTransfer: data }));
    },
    [kind, name, mimeType, buffer.toString("base64")],
  );
}
/** Reads a PDF in a page of its own, takes a picture of it, and goes back to the app. */
async function readFile(page: Page, file: Download, picture?: string): Promise<Awaited<ReturnType<typeof readPdf>>> {
  const reader = await openReader(page.context());
  const pdf = await readPdf(reader, await bytes(file));
  if (picture) await shoot(reader, picture, true);
  await reader.close();
  await page.bringToFront();
  expect(pdf.clashes).toEqual([]);
  return pdf;
}

/**
 * A whole page in one picture. On a phone the window grows with it, so that the parts which wait
 * at the lower edge are drawn in their places on the page and cover nothing.
 */
async function whole(page: Page, name: string): Promise<void> {
  const view = page.viewportSize();
  const phone = view !== null && view.width <= 640;
  if (phone) await page.setViewportSize({ width: view.width, height: await page.evaluate(() => document.documentElement.scrollHeight) });
  await page.waitForTimeout(phone ? 400 : 0);
  await shoot(page, name, true);
  if (phone) await page.setViewportSize(view);
}

// What the page was like when something went wrong, beside the other pictures.
test.afterEach(async ({ page }, info) => {
  if (info.status === info.expectedStatus) return;
  const name = `failed-${info.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 60)}`;
  await shoot(page, name).catch(() => undefined);
  const state = await page
    .evaluate(() => ({
      address: location.href,
      focus: document.activeElement?.outerHTML.slice(0, 200),
      open: [...document.querySelectorAll("dialog[open], :popover-open")].map((element) => element.textContent?.slice(0, 80)),
      title: document.querySelector("h1")?.textContent,
    }))
    .catch(() => null);
  report(name, { state, errors: info.errors.map((error) => error.message?.slice(0, 600)) });
});

/** The messages of a window do not stand on its buttons. */
const apart = async (dialog: Locator) => {
  await expect(async () => {
    const message = await dialog.locator(".k-toast").last().boundingBox();
    const foot = await dialog.locator(".dialog-foot").boundingBox();
    if (!message || !foot) throw new Error("no message or no buttons");
    expect(message.y + message.height <= foot.y || message.y >= foot.y + foot.height, JSON.stringify({ message, foot })).toBe(true);
  }).toPass({ timeout: 3000 });
};
const more = (page: Page) => page.getByRole("button", { name: "More actions" });
const choose = async (page: Page, action: string) => {
  await more(page).click();
  await page.getByRole("menuitem", { name: action, exact: true }).click();
};

/* The editor ----------------------------------------------------------- */

test("an example is changed, undone, redone, downloaded and found again", async ({ page }) => {
  const problems = watch(page);
  await open(page, "/editor/");
  const sheet = paper(page);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Invoice INV-0042");
  await expect(sheet).toContainText("€539.36");
  await shoot(page, "invoicecraft-editor");
  // Looking at its PDF does not put the example among the documents of the visitor.
  await download(page, () => page.getByRole("button", { name: "Download PDF" }).click());
  await expect(page.getByText("Not saved yet")).toBeVisible();
  expect(await kept(page)).toEqual([]);

  const quantity = field(sheet, "Quantity of line 1");
  await quantity.click();
  await page.keyboard.type("20");
  // 20 × 18 + 140 + 64.50 = 564.50, and 23 % of it is 129.84.
  await expect(sheet).toContainText("€694.34");
  await expect(page.locator(".editor-total")).toContainText("€694.34");
  await shoot(page, "invoicecraft-editor-selection");
  await page.keyboard.press("ControlOrMeta+z");
  await expect(sheet).toContainText("€539.36");
  await page.getByRole("button", { name: "Redo" }).click();
  await expect(sheet).toContainText("€694.34");
  await expect(page.getByText("Saved in this browser")).toBeVisible();

  const file = await download(page, () => page.getByRole("button", { name: "Download PDF" }).click());
  expect(file.suggestedFilename()).toMatch(/invoice.*0042.*hotel.*halfpast\.pdf$/i);
  const pdf = await readFile(page, file, "invoicecraft-pdf-ledger");
  expect(pdf.pages).toHaveLength(1);
  for (const text of ["Odd Hours Clock Repair", "Hotel Halfpast", "Winding the lobby clock", "€694.34", "INV-0042", "IE29 AIBK 9311 5212 3456 78"]) expect(pdf.pages[0]).toContain(text);
  expect(pdf.title).toBe("Invoice INV-0042");
  expect(pdf.codes[0]).toBe("BCD\n002\n1\nSCT\n\nOdd Hours Clock Repair\nIE29AIBK93115212345678\nEUR694.34\n\n\nINV-0042");

  await page.reload();
  await settle(page);
  await expect(field(paper(page), "Quantity of line 1")).toHaveValue("20");
  await expect(paper(page)).toContainText("€694.34");
  expect(problems).toEqual([]);
});

test("an invoice is written with the keyboard alone", async ({ page }) => {
  const problems = watch(page);
  await open(page, "/editor/?new=invoice");
  const sheet = paper(page);
  await expect(page.getByText("Not saved yet")).toBeVisible();
  await shoot(page, "invoicecraft-editor-new");

  await field(sheet, "Description of line 1").focus();
  await page.keyboard.type("Oiling the pendulum");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(field(sheet, "Quantity of line 1")).toBeFocused();
  await page.keyboard.type("3");
  await page.keyboard.press("Tab");
  await page.keyboard.type("19.90");
  await expect(sheet).toContainText("59.70");
  // Enter on the last line starts another one, with the cursor in it.
  await page.keyboard.press("Enter");
  await expect(field(sheet, "Description of line 2")).toBeFocused();
  await page.keyboard.type("A new key");
  await page.keyboard.press("Alt+ArrowUp");
  await expect(field(sheet, "Description of line 1")).toHaveValue("A new key");
  await page.keyboard.press("ControlOrMeta+z");
  await expect(field(sheet, "Description of line 1")).toHaveValue("Oiling the pendulum");

  await sheet.getByRole("button", { name: "Edit the client" }).focus();
  await page.keyboard.press("Enter");
  const panel = page.getByRole("dialog", { name: "Client" });
  await expect(panel.getByRole("textbox", { name: "Name", exact: true })).toBeFocused();
  await page.keyboard.type("Grandfather & Sons");
  await expect(sheet).toContainText("Grandfather & Sons");
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  await expect(sheet.getByRole("button", { name: "Edit the client" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(panel).toBeVisible();
  await page.keyboard.press("Escape");
  // The keys of the paper stand in the list, so that they can be found.
  await page.keyboard.press("?");
  const keys = page.getByRole("dialog", { name: "Keyboard shortcuts" });
  await expect(keys.getByText("Move the line up or down")).toBeVisible();
  await page.waitForTimeout(400);
  await shoot(page, "invoicecraft-shortcuts");
  await page.keyboard.press("Escape");
  await expect(keys).toBeHidden();

  const file = await download(page, () => page.keyboard.press("ControlOrMeta+s"));
  expect((await bytes(file)).subarray(0, 5).toString()).toBe("%PDF-");
  expect((await kept(page)).map((doc) => doc.number)).toEqual(["INV-0001"]);
  expect(problems).toEqual([]);
});

test("every part of the paper opens its fields where it was clicked", async ({ page, context }) => {
  const problems = watch(page);
  await ownDocument(page);
  const sheet = paper(page);

  await sheet.getByRole("button", { name: "Edit number and dates" }).click();
  const details = page.getByRole("dialog", { name: "Number and dates" });
  await details.getByRole("button", { name: "+30 days" }).click();
  await expect(details.getByRole("button", { name: "+30 days" })).toHaveAttribute("aria-pressed", "true");
  await details.getByRole("radio", { name: "Quotation" }).check({ force: true });
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Quotation QUO-0001");
  await details.getByRole("radio", { name: "Invoice" }).check({ force: true });
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Invoice INV-00\d\d/);
  await shoot(page, "invoicecraft-panel-details");
  // Another click on the same part closes the fields.
  await sheet.getByRole("button", { name: "Edit number and dates" }).click();
  await expect(details).toBeHidden();

  await sheet.getByRole("button", { name: "Edit your details" }).click();
  const business = page.getByRole("dialog", { name: "Your business" });
  await business.locator("input[type=file]").setInputFiles(png(300, 120, (x) => [123, 45, 126, x > 150 ? 255 : 0]));
  await expect(sheet.locator("img")).toBeVisible();
  await business.locator("input[type=file]").setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: Buffer.from("not a picture") });
  await expect(page.getByText("This picture could not be read.")).toBeVisible();
  await expect(sheet.locator("img")).toBeVisible();
  await page.keyboard.press("Escape");

  await sheet.getByRole("button", { name: "Tax, discount and order of line 2" }).click();
  const line = page.getByRole("dialog", { name: "This line" });
  await line.getByRole("textbox", { name: "Unit" }).fill("evenings");
  await line.getByRole("textbox", { name: "Discount %" }).fill("10");
  await expect(line).toContainText("€14.00");
  await expect(field(sheet, "Discount of line 2 in percent")).toHaveValue("10%");
  expect(await cut(page, ".panel")).toEqual([]);
  await shoot(page, "invoicecraft-panel-line");
  await line.getByRole("button", { name: "Duplicate" }).click();
  await expect(sheet.locator(".paper-line")).toHaveCount(4);
  await page.keyboard.press("ControlOrMeta+z");
  await expect(sheet.locator(".paper-line")).toHaveCount(3);

  await sheet.getByRole("button", { name: "Edit tax, discount and what has been paid" }).click();
  const totals = page.getByRole("dialog", { name: "Taxes, discounts & totals" });
  await totals.getByRole("textbox", { name: "Tax rate" }).fill("abc");
  await expect(totals.getByText("This is not a number.")).toBeVisible();
  await totals.getByRole("textbox", { name: "Tax rate" }).fill("23");
  await totals.getByRole("button", { name: "Add tax rate" }).click();
  await totals.getByRole("textbox", { name: "Tax rate" }).nth(1).fill("2,5");
  await totals.getByRole("textbox", { name: "Document discount" }).fill("5");
  await totals.getByRole("textbox", { name: "Shipping & fees" }).fill("12.50");
  await totals.getByRole("textbox", { name: "Amount paid" }).fill("100");
  // 360 + 126 + 64.50 = 550.50, less 5 % = 522.98 (27.53 off), 23 % = 120.28 or .29, 2.5 % = 13.07, and 12.50 on top.
  await expect(sheet).toContainText("550.50");
  await expect(sheet).toContainText("Balance due");
  expect(await cut(page, ".panel")).toEqual([]);
  await shoot(page, "invoicecraft-panel-totals");
  await page.keyboard.press("Escape");

  await sheet.getByRole("button", { name: "Edit payment details" }).click();
  const payment = page.getByRole("dialog", { name: "Payment information" });
  const account = payment.getByRole("textbox", { name: "Account number / IBAN" });
  await expect(sheet.locator(".doc-code")).toBeVisible();
  await account.fill("DE89 3704 0044 0532 0130 01");
  await expect(payment.getByText("This IBAN does not add up. One character is wrong or two are swapped.")).toBeVisible();
  await expect(payment.getByText("The payment code appears as soon as the account number is right.")).toBeVisible();
  await expect(sheet.locator(".doc-code")).toHaveCount(0);
  expect(await cut(page, ".panel")).toEqual([]);
  await shoot(page, "invoicecraft-panel-payment");
  await account.fill("de89370400440532013000");
  await expect(payment.getByText("This IBAN adds up.")).toBeVisible();
  await account.blur();
  await expect(account).toHaveValue("DE89 3704 0044 0532 0130 00");
  await page.keyboard.press("Escape");
  const picture = await sheet.locator(".doc-code").screenshot();
  const reader = await openReader(context);
  const code = await readCode(reader, picture);
  await reader.close();
  expect(code).toMatch(/^BCD\n002\n1\nSCT\n\nOdd Hours Clock Repair\nDE89370400440532013000\nEUR\d+\.\d\d\n\n\nINV-00\d\d$/);
  expect(problems).toEqual([]);
});

test("design, currency, language and formats change the paper", async ({ page }) => {
  const problems = watch(page);
  await ownDocument(page);
  const sheet = paper(page);
  const designs = page.getByRole("radiogroup", { name: "Design" });
  const chosen = sheet.locator(".doc-sheet");
  // The small sheets are large enough to tell the designs apart.
  for (const box of await Promise.all((await designs.locator(".design-sheet").all()).map((small) => small.boundingBox()))) expect(box?.width ?? 0).toBeGreaterThan(100);
  for (const design of ["Modern", "Classic", "Minimal"]) {
    await designs.locator(".design", { hasText: design }).click();
    await expect(chosen).toHaveAttribute("data-template", design.toLowerCase());
    await shoot(page, `invoicecraft-design-${design.toLowerCase()}`);
    const file = await download(page, () => page.getByRole("button", { name: "Download PDF" }).click());
    const pdf = await readFile(page, file, `invoicecraft-pdf-${design.toLowerCase()}`);
    expect(pdf.pages[0]).toContain("€694.34");
    expect(pdf.codes[0]).toContain("EUR694.34");
  }
  // With the keys of a group of choices, the way everybody knows them.
  await designs.getByRole("radio", { name: "Minimal" }).focus();
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  await expect(chosen).toHaveAttribute("data-template", "ledger");
  await page.locator(".stub .colour").nth(2).click();

  await page.getByRole("button", { name: "Change currency or language" }).click();
  const formats = page.getByRole("dialog", { name: "Currency, language and formats" });
  await formats.getByRole("combobox", { name: "Language of the document" }).selectOption("de");
  await expect(sheet).toContainText("Rechnung");
  await formats.getByRole("combobox", { name: "Currency", exact: true }).selectOption("CHF");
  await expect(sheet).toContainText("CHF");
  await expect(sheet.locator(".doc-code")).toHaveCount(0);
  await formats.getByRole("combobox", { name: "Decimal places" }).selectOption("0");
  await formats.getByRole("combobox", { name: "Currency", exact: true }).selectOption("EUR");
  await expect(sheet).toContainText("694,34 €");
  await shoot(page, "invoicecraft-formats");
  await formats.getByRole("button", { name: "Done" }).click();
  await expect(formats).toBeHidden();
  const file = await download(page, () => page.getByRole("button", { name: "Download PDF" }).click());
  const german = await readFile(page, file);
  expect(german.pages[0]).toContain("Rechnung");
  expect(german.pages[0]).toContain("694,34");
  // The e-invoice says the same as the paper, in its language. Defaults keep the texts the way they can still be translated.
  await choose(page, "Download as an e-invoice");
  const xml = await download(page, () => page.getByRole("dialog", { name: "E-invoice" }).getByRole("button", { name: "Download the e-invoice" }).click());
  expect((await bytes(xml)).toString()).toContain("Zahlbar innerhalb von 14 Tagen");
  await sheet.getByRole("button", { name: "Edit your details" }).click();
  await page.getByRole("dialog", { name: "Your business" }).getByRole("button", { name: "Save as defaults for new documents" }).click();
  await page.keyboard.press("Escape");
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("invoicecraft.profile.v2") ?? "{}").profile.terms)).toContain("Payment is due within 14 days");

  // Arabic runs from right to left, on the paper and in the PDF.
  await page.getByRole("button", { name: "Change currency or language" }).click();
  await formats.getByRole("combobox", { name: "Language of the document" }).selectOption("ar");
  await expect(sheet.locator(".doc-sheet")).toHaveAttribute("dir", "rtl");
  await formats.getByRole("button", { name: "Done" }).click();
  await shoot(page, "invoicecraft-editor-arabic-paper");
  const arabic = await readFile(page, await download(page, () => page.getByRole("button", { name: "Download PDF" }).click()), "invoicecraft-pdf-arabic");
  expect(arabic.pages).toHaveLength(1);
  expect(problems).toEqual([]);
});

test("one document leads to the next", async ({ page }) => {
  const problems = watch(page);
  await open(page, "/editor/?new=quote");
  const sheet = paper(page);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Quotation QUO-0001");
  await field(sheet, "Description of line 1").fill("A clock for the station");
  await field(sheet, "Price of line 1").fill("1200");
  await page.locator(".stub").getByRole("button", { name: "Convert to invoice" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Invoice INV-0001");
  await expect(field(paper(page), "Description of line 1")).toHaveValue("A clock for the station");
  expect((await kept(page)).map(({ number, status }) => `${number} ${status}`).sort()).toEqual(["INV-0001 draft", "QUO-0001 accepted"]);

  await choose(page, "Repeat next month");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Invoice INV-0002");
  await choose(page, "Duplicate");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Invoice INV-0003");

  // A calendar entry, the data and the e-invoice are files too.
  const calendar = (await bytes(await download(page, () => choose(page, "Put the due date in your calendar")))).toString();
  expect(calendar).toContain("BEGIN:VEVENT");
  expect(calendar).toContain("INV-0003");
  const json = JSON.parse((await bytes(await download(page, () => choose(page, "Export as JSON")))).toString());
  expect(json.documents).toHaveLength(1);
  await choose(page, "Download as an e-invoice");
  const note = page.getByRole("dialog", { name: "E-invoice" });
  await expect(note).toContainText("Your name or company is missing.");
  await shoot(page, "invoicecraft-e-invoice-missing");
  await note.getByRole("button", { name: "Fill it in" }).click();
  await page.getByRole("dialog", { name: "Your business" }).getByRole("textbox", { name: "Name", exact: true }).fill("Tick & Tock");
  await page.keyboard.press("Escape");
  await sheet.getByRole("button", { name: "Edit the client" }).click();
  await page.getByRole("dialog", { name: "Client" }).getByRole("textbox", { name: "Name", exact: true }).fill("Station Mildly");
  await page.keyboard.press("Escape");
  await choose(page, "Download as an e-invoice");
  const xml = (await bytes(await download(page, () => note.getByRole("button", { name: "Download the e-invoice" }).click()))).toString();
  expect(xml).toContain("<cbc:ID>INV-0003</cbc:ID>");
  expect(xml).toContain("Tick &amp; Tock");

  // The letter for an invoice that is late.
  await makeLate(page);
  await expect(page.locator(".stub")).toContainText("days late");
  await page.locator(".stub").getByRole("button", { name: "Write a reminder" }).click();
  const reminder = page.getByRole("dialog", { name: "Write a reminder" });
  await expect(reminder.locator(".doc-sheet")).toContainText("INV-0003");
  await shoot(page, "invoicecraft-reminder");
  const letter = await download(page, () => reminder.getByRole("button", { name: "Download the letter" }).click());
  const pdf = await readFile(page, letter, "invoicecraft-pdf-letter");
  expect(pdf.pages[0]).toContain("Station Mildly");
  await reminder.getByRole("button", { name: "Copy the text" }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("INV-0003");
  // Messages stand in front of an open window, so they can be read and closed there.
  await expect(reminder.getByRole("region", { name: "Messages" })).toContainText("Copied the text");
  await apart(reminder);
  await reminder.locator(".dialog-head").getByRole("button", { name: "Close" }).click();
  await expect.poll(async () => (await kept(page)).find((doc) => doc.number === "INV-0003")?.reminders).toHaveLength(1);
  expect(problems).toEqual([]);
});

test("a long invoice goes over several pages and prints without the interface", async ({ page }) => {
  await ownDocument(page);
  await rewrite(page, (doc) => {
    doc.items = Array.from({ length: 48 }, (_, i) => ({ ...doc.items[i % 3], id: `line-${i}`, description: `${i + 1}. ${doc.items[i % 3].description}` }));
  });
  await expect(page.getByText("This is longer than one page.")).toBeVisible();
  await page.evaluate(() => {
    const tasks: number[] = [];
    Object.assign(window, { tasks });
    new PerformanceObserver((list) => tasks.push(...list.getEntries().map(({ duration }) => duration))).observe({ type: "longtask" });
  });
  const file = await download(page, () => page.getByRole("button", { name: "Download PDF" }).click());
  // It is drawn beside the page, which goes on working meanwhile.
  const longest = await page.evaluate(() => Math.max(0, ...(window as unknown as { tasks: number[] }).tasks));
  expect(page.workers()).toHaveLength(1);
  const fonts = () => performance.getEntriesByType("resource").filter(({ name }) => name.includes("/fonts/be-vietnam-pro")).length;
  const [inWorker, onPage] = [await page.workers()[0].evaluate(fonts), await page.evaluate(fonts)];
  report("invoicecraft-beside-the-page", { longest, inWorker, onPage });
  expect(inWorker).toBeGreaterThan(0);
  expect(onPage).toBe(0);
  expect(longest).toBeLessThan(250);
  const pdf = await readFile(page, file, "invoicecraft-pdf-long");
  expect(pdf.pages.length).toBeGreaterThan(1);
  for (const [i, text] of pdf.pages.entries()) expect(text).toContain(`Page ${i + 1} of ${pdf.pages.length}`);

  await page.emulateMedia({ media: "print" });
  await expect(page.locator("#print-area .doc-sheet")).toBeVisible();
  await expect(page.getByRole("button", { name: "Download PDF" })).toBeHidden();
  await shoot(page, "invoicecraft-print", true);
});

test("not a word is lost when a text is longer than a page", async ({ page }) => {
  await ownDocument(page);
  const steps = (name: string) => Array.from({ length: 90 }, (_, i) => `${name} ${i + 1} of 90: wait for the next full hour`).join("\n");
  await rewrite(page, (doc) => {
    doc.items[1].details = steps("Step");
    doc.notes = steps("Note");
  });
  const pdf = await readFile(page, await download(page, () => page.getByRole("button", { name: "Download PDF" }).click()), "invoicecraft-pdf-wordy");
  const words = pdf.pages.join("\n");
  expect(["Step", "Note"].flatMap((name) => Array.from({ length: 90 }, (_, i) => `${name} ${i + 1} of 90`).filter((line) => !words.includes(line)))).toEqual([]);
  // The payment code is still there in one piece, and the headings stand with what they announce.
  expect(pdf.codes.filter(Boolean)).toHaveLength(1);
  expect(pdf.pages.find((text) => text.includes("Note 1 of 90"))).toContain("Notes");
  await shoot(page, "invoicecraft-editor-wordy", true);
});

test("very long names and sums keep to their places", async ({ page }) => {
  const problems = watch(page);
  await ownDocument(page);
  const name = "The Honourable Company of Clock and Watch Repairers of Ballytock and the Surrounding Villages";
  await rewrite(page, (doc) => {
    Object.assign(doc, { number: "INV-2026-000000000042", reference: "Order of the housekeeper from last Tuesday 2026/771", amountPaid: "12345678901.23", status: "sent" });
    doc.business.name = name;
    doc.client.name = name;
    Object.assign(doc.payment, { accountHolder: name, paymentLink: "https://pay.example/the-honourable-company-of-clock-and-watch-repairers/INV-2026-000000000042" });
    doc.items = doc.items.map((item) => ({ ...item, unit: "evenings", quantity: "12345.6789", unitPrice: "9999999999.99", discount: "12.5" }));
  });
  const designs = page.getByRole("radiogroup", { name: "Design" });
  for (const design of ["Modern", "Classic", "Minimal", "Ledger"]) {
    await designs.locator(".design", { hasText: design }).click();
    await expect(paper(page).locator(".doc-sheet")).toHaveAttribute("data-template", design.toLowerCase());
    expect(await cut(page, ".book-paper .doc-sheet"), design).toEqual([]);
    const pdf = await readFile(page, await download(page, () => page.getByRole("button", { name: "Download PDF" }).click()), `invoicecraft-pdf-long-${design.toLowerCase()}`);
    expect(pdf.links, design).toEqual(["https://pay.example/the-honourable-company-of-clock-and-watch-repairers/INV-2026-000000000042"]);
    // A heading never stays behind alone at the foot of a page.
    expect(pdf.pages.find((text) => text.includes("Terms & conditions")), design).toContain("Payment is due within 14 days");
  }
  await shoot(page, "invoicecraft-editor-long");
  await open(page, "/app/");
  expect(await overflow(page)).toEqual([]);
  await shoot(page, "invoicecraft-ledger-long");
  // The same on the smallest phones.
  await page.setViewportSize({ width: 360, height: 740 });
  await open(page, "/app/");
  expect(await overflow(page)).toEqual([]);
  await shoot(page, "invoicecraft-small-ledger-long");
  await open(page, "/editor/");
  expect(await overflow(page)).toEqual([]);
  expect(await cut(page, ".flow, .phone-bar")).toEqual([]);
  await whole(page, "invoicecraft-small-editor-long");
  expect(problems).toEqual([]);
});

test("a document that is not there leads back to the others", async ({ page }) => {
  await open(page, "/editor/?id=nowhere");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Document not found");
  await shoot(page, "invoicecraft-not-found");
  await page.getByRole("link", { name: "Go to my documents" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("My documents");
});

/* What the numbers promise ---------------------------------------------- */

test("a new invoice adds no tax by itself, and says why there is none", async ({ page }) => {
  const problems = watch(page);
  await open(page, "/editor/?new=invoice");
  const sheet = paper(page);
  await field(sheet, "Description of line 1").fill("Setting the tower clock");
  await field(sheet, "Price of line 1").fill("100");
  await expect(page.locator(".editor-total")).toContainText("100.00");
  await sheet.getByRole("button", { name: "Edit tax, discount and what has been paid" }).click();
  const totals = page.getByRole("dialog", { name: "Taxes, discounts & totals" });
  await totals.getByRole("button", { name: "No tax, and say why" }).click();
  await expect(sheet).toContainText("Reverse charge: the customer accounts for the tax.");
  await totals.getByRole("combobox", { name: "Why no tax is charged" }).selectOption({ label: "Export" });
  await expect(sheet).toContainText("Tax-exempt export.");
  expect(await cut(page, ".panel")).toEqual([]);
  await shoot(page, "invoicecraft-panel-reason");
  await page.keyboard.press("Escape");
  await expect(page.locator(".editor-total")).toContainText("100.00");
  const pdf = await readFile(page, await download(page, () => page.getByRole("button", { name: "Download PDF" }).click()), "invoicecraft-pdf-reason");
  expect(pdf.pages[0]).toContain("Tax-exempt export.");
  // A tax that is charged needs no reason.
  await sheet.getByRole("button", { name: "Edit tax, discount and what has been paid" }).click();
  await totals.getByRole("textbox", { name: "Tax rate" }).fill("20");
  await expect(totals.getByRole("combobox", { name: "Why no tax is charged" })).toHaveCount(0);
  await expect(sheet).not.toContainText("Tax-exempt export.");
  await expect(page.locator(".editor-total")).toContainText("120.00");
  expect(problems).toEqual([]);
});

test("an invoice that is paid or cancelled asks for no money", async ({ page }) => {
  const problems = watch(page);
  await ownDocument(page);
  const sheet = paper(page);
  await expect(sheet.locator(".doc-code")).toBeVisible();
  const status = page.getByRole("combobox", { name: "Status" });
  await expect(status.locator("option")).toHaveText(["Draft", "Sent", "Paid", "Cancelled"]);
  await status.selectOption("paid");
  await expect(sheet.locator(".doc-code")).toHaveCount(0);
  await expect(page.locator(".editor-total")).toContainText("€0.00");
  const paid = await readFile(page, await download(page, () => page.getByRole("button", { name: "Download PDF" }).click()), "invoicecraft-pdf-paid");
  // 694.34 less 694.34.
  expect(paid.pages[0]).toContain("Balance due");
  expect(paid.pages[0]).toContain("€0.00");
  expect(paid.codes.filter(Boolean)).toEqual([]);
  await status.selectOption("cancelled");
  await expect(sheet.locator(".doc-code")).toHaveCount(0);
  await expect(sheet).not.toContainText("Balance due");
  await choose(page, "Download as an e-invoice");
  const note = page.getByRole("dialog", { name: "E-invoice" });
  await expect(note).toContainText("This invoice is cancelled, so there is nothing to send.");
  await note.locator(".dialog-foot").getByRole("button", { name: "Close" }).click();
  await expect(note).toBeHidden();
  expect(problems).toEqual([]);
});

test("a number that can be read in two ways is marked", async ({ page }) => {
  await ownDocument(page);
  const price = field(paper(page), "Price of line 2");
  await price.fill("1,234,56");
  await price.press("Tab");
  await expect(price).toHaveValue("1,234,56");
  await expect(price).toHaveAttribute("aria-invalid", "true");
  await expect(page.locator(".findings")).toContainText("“1,234,56” in line 2 counts as 123,456");
  await shoot(page, "invoicecraft-editor-doubt");
  await price.fill("1,234.56");
  await price.press("Tab");
  await expect(price).not.toHaveAttribute("aria-invalid", "true");
  // 20 × 18 + 1,234.56 + 64.50 = 1,659.06, and 23 % of it is 381.58.
  await expect(page.locator(".editor-total")).toContainText("€2,040.64");
});

test("the next number goes on where the last one stopped", async ({ page }) => {
  const year = new Date().getFullYear();
  await open(page, "/editor/?new=invoice");
  await paper(page).getByRole("button", { name: "Edit number and dates" }).click();
  await page.getByRole("dialog", { name: "Number and dates" }).getByRole("textbox", { name: "Invoice no." }).fill(`12/${year}`);
  await expect(page).toHaveURL(/\/editor\/\?id=/);
  await open(page, "/editor/?new=invoice");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Invoice 13/${year}`);
});

test("a double click makes one document, and Undo takes it back", async ({ page }) => {
  const problems = watch(page);
  await open(page, "/editor/?new=quote");
  await field(paper(page), "Price of line 1").fill("1200");
  await page.locator(".stub").getByRole("button", { name: "Convert to invoice" }).dblclick();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Invoice INV-0001");
  await expect(page.locator(".k-toast")).toContainText("The quotation is marked as accepted now.");
  await page.waitForTimeout(400);
  expect((await kept(page)).map(({ number, status }) => `${number} ${status}`).sort()).toEqual(["INV-0001 draft", "QUO-0001 accepted"]);
  await page.locator(".k-toast").getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Quotation QUO-0001");
  expect((await kept(page)).map(({ number, status }) => `${number} ${status}`)).toEqual(["QUO-0001 draft"]);

  await open(page, "/");
  await page.getByRole("button", { name: "Open it in the editor" }).dblclick();
  await expect(page).toHaveURL(/\/editor\/\?id=/);
  await settle(page);
  expect((await kept(page)).map(({ number }) => number).sort()).toEqual(["INV-0042", "QUO-0001"]);
  expect(problems).toEqual([]);
});

test("rows of a table become lines, and one Undo takes them back", async ({ page }) => {
  const problems = watch(page);
  // The way Excel saves it on a German computer: semicolons, decimal commas, and 0x80 for the euro sign.
  const rows = ["Beschreibung;Menge;Einzelpreis;MwSt. %;Gesamtpreis", "Zifferblatt säubern;3;1.250,00 €;19;3.750,00 €", "Zeiger biegen;2,5;64,50 €;19;161,25 €", "Zwischensumme;;;;3.911,25 €", ";;;;"];
  const table = { name: "Angebot.csv", mimeType: "text/csv", buffer: Buffer.from(rows.join("\r\n").replaceAll("€", "\u0080"), "latin1") };
  await open(page, "/editor/");
  const sheet = paper(page);
  await hand(page.locator("body"), "drop", table);
  // The lines of the example make room. 3 × 1,250 + 2.5 × 64.50 = 3,911.25, and 19 % of it is 743.14.
  await expect(sheet.locator(".paper-line")).toHaveCount(2);
  await expect(field(sheet, "Description of line 1")).toHaveValue("Zifferblatt säubern");
  await expect(page.locator(".editor-total")).toContainText("€4,654.39");
  const message = page.locator(".k-toast");
  await expect(message).toContainText("2 lines added from Angebot.csv");
  await expect(message).toContainText("1 row with a sum or a tax was left out");
  await shoot(page, "invoicecraft-table");
  await message.getByRole("button", { name: "Undo" }).click();
  await expect(sheet.locator(".paper-line")).toHaveCount(3);
  await expect(page.locator(".editor-total")).toContainText("€539.36");

  // Cells from a spreadsheet are pasted into a line. This time the lines are somebody's own, and stay.
  await field(sheet, "Description of line 1").fill("Winding the station clock");
  await hand(field(sheet, "Description of line 1"), "paste", { name: "", mimeType: "text/plain", buffer: Buffer.from("Item\tQty\tPrice\nOil\t2\t10.00\n") });
  await expect(sheet.locator(".paper-line")).toHaveCount(4);
  await expect(field(sheet, "Description of line 4")).toHaveValue("Oil");

  // Words without a number are refused, and it says what is needed.
  await hand(page.locator("body"), "drop", { name: "names.csv", mimeType: "text/csv", buffer: Buffer.from("Name,Town\nMinnie,Ballytock\n") });
  await expect(page.getByText("There is no quantity or price in names.csv.")).toBeVisible();
  await expect(sheet.locator(".paper-line")).toHaveCount(4);

  // On the list of documents a table starts a new invoice.
  await open(page, "/app/");
  await page.locator("input[type=file]").first().setInputFiles(table);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Invoice INV-0043");
  await expect(paper(page).locator(".paper-line")).toHaveCount(2);
  await expect(page.locator(".editor-total")).toContainText("€4,654.39");
  await expect(message).toContainText("The amounts are in EUR now, as in the table.");
  expect(problems).toEqual([]);
});

test("two tabs write beside each other, not over each other", async ({ page, context }) => {
  await ownDocument(page);
  const second = await context.newPage();
  // Both begin the same new invoice. The first one that is written on gets the number.
  const third = await context.newPage();
  for (const tab of [second, third]) {
    await open(tab, "/editor/?new=invoice");
    await expect(tab.getByRole("heading", { level: 1 })).toHaveText("Invoice INV-0043");
  }
  // A page that is asleep hears nothing of what the others store.
  await page.evaluate(() => window.addEventListener("storage", (event) => event.stopImmediatePropagation(), true));
  await field(paper(second), "Description of line 1").fill("Written in the second tab");
  await expect(second.getByText("Saved in this browser")).toBeVisible();
  await expect(third.getByRole("heading", { level: 1 })).toHaveText("Invoice INV-0044");
  await field(paper(page), "Quantity of line 1").fill("21");
  await expect(page.getByText("Saved in this browser")).toBeVisible();
  await expect.poll(async () => (await kept(page)).map(({ number, items }) => `${number} ${items[0].quantity}`).sort()).toEqual(["INV-0042 21", "INV-0043 1"]);
});

test("the last letters are kept when the page goes at once", async ({ page }) => {
  await ownDocument(page);
  await field(paper(page), "Description of line 1").fill("Winding the tower clock");
  await page.reload();
  await settle(page);
  await expect(field(paper(page), "Description of line 1")).toHaveValue("Winding the tower clock");
});

/* The ledger ----------------------------------------------------------- */

test("a year is chosen for the sums and for the list", async ({ page }) => {
  await ownDocument(page);
  const [doc] = await kept(page);
  const file = (number: string, issueDate: string, unitPrice: string) => ({ ...doc, id: number, number, issueDate, dueDate: issueDate, status: "sent", taxes: [], items: [{ ...doc.items[0], quantity: "1", unitPrice, taxIds: [] }], business: { ...doc.business, logo: "" } });
  const documents = [file("INV-0007", "2024-05-02", "1003.68"), file("INV-0008", "2025-06-03", "250")];
  await open(page, "/app/");
  await page.locator("input[type=file]").first().setInputFiles({ name: "backup.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({ documents })) });
  const rows = page.locator(".rows .row");
  await expect(rows).toHaveCount(3);
  await page.getByRole("combobox", { name: "Period" }).selectOption("2024");
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText("INV-0007");
  await expect(page.locator(".sum-total")).toContainText("€1,003.68");
  await shoot(page, "invoicecraft-ledger-year");
  await page.getByRole("button", { name: "Show all documents again" }).click();
  await expect(rows).toHaveCount(3);
  // An amount is found the way it stands in the list.
  await page.getByRole("searchbox", { name: "Search documents" }).fill("1,003.68");
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText("INV-0007");
});

test("the ledger adds up, and a paid invoice moves the sums", async ({ page }) => {
  const problems = watch(page);
  await open(page, "/app/");
  await expect(page.getByText("This is the year of a made-up clock workshop")).toBeVisible();
  await page.locator(".bar:not(:disabled)").nth(3).hover();
  await expect(page.locator(".chart-tip")).toBeVisible();
  await shoot(page, "invoicecraft-ledger-example", true);
  await page.locator(".rows .row-link").first().click();
  await expect(page.getByText("This is an example.")).toBeVisible();
  expect(await kept(page)).toEqual([]);

  // Two documents of one's own: one late, one just sent.
  await ownDocument(page);
  await page.getByRole("combobox", { name: "Status" }).selectOption("sent");
  await paper(page).getByRole("button", { name: "Edit number and dates" }).click();
  const details = page.getByRole("dialog", { name: "Number and dates" });
  const day = (ago: number) => new Date(Date.now() - ago * 86_400_000).toISOString().slice(0, 10);
  await details.getByLabel("Issue date").fill(day(20));
  await details.getByLabel("Due date").fill(day(6));
  await page.keyboard.press("Escape");
  await choose(page, "Duplicate");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Invoice INV-0043");
  await page.getByRole("combobox", { name: "Status" }).selectOption("sent");
  await page.getByRole("link", { name: "My documents" }).first().click();

  const sums = page.locator(".sum-column");
  await expect(page.locator(".rows .row")).toHaveCount(2);
  await expect(page.locator(".rows .row").first()).toContainText("6 days late");
  await expect(sums).toContainText("€1,388.68");
  await shoot(page, "invoicecraft-ledger");
  await page.locator(".row.is-late").getByRole("button", { name: "Mark as paid" }).click();
  await expect(page.locator(".row.is-paid")).toHaveCount(1);
  await expect(sums.locator("div", { hasText: "Late" })).toContainText("€0.00");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.locator(".row.is-late")).toHaveCount(1);
  // The same without a mouse.
  await page.locator(".row.is-late").getByRole("button", { name: "Mark as paid" }).press("Enter");
  await expect(page.locator(".row.is-paid")).toHaveCount(1);
  await page.keyboard.press("ControlOrMeta+z");
  await expect(page.locator(".row.is-late")).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Undo" })).toHaveCount(0);
  // After a second change of the same invoice there is one message, about the newer one. The keys go back step by step.
  await page.locator(".row.is-late").getByRole("button", { name: "Mark as paid" }).click();
  await page.locator(".row.is-paid").getByRole("button", { name: /^More actions/ }).click();
  await page.getByRole("menuitem", { name: "Back to draft" }).click();
  await expect(page.locator(".row.is-draft")).toHaveCount(1);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.locator(".row.is-paid")).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Undo" })).toHaveCount(0);
  await page.keyboard.press("ControlOrMeta+z");
  await expect(page.locator(".row.is-late")).toHaveCount(1);

  // Search, a dead end, and the way out of it.
  await page.keyboard.press("/");
  await page.keyboard.type("cuckoo clock nobody has");
  await expect(page.getByText("No documents match your filters.")).toBeVisible();
  await shoot(page, "invoicecraft-ledger-nothing");
  await page.getByRole("button", { name: "Show all documents", exact: true }).click();
  await expect(page.locator(".rows .row")).toHaveCount(2);
  await page.getByRole("group", { name: "Show" }).getByRole("button", { name: /^Late/ }).click();
  await expect(page.locator(".rows .row")).toHaveCount(1);
  await page.getByRole("group", { name: "Show" }).getByRole("button", { name: /^All/ }).click();

  // Deleting can be taken back. The menu is seen beside its button, and at no moment anywhere else.
  await page.evaluate(() => {
    const places = new Set<string>();
    Object.assign(window, { places });
    const look = () => {
      const menu = document.querySelector(".menu:popover-open");
      if (menu?.checkVisibility({ visibilityProperty: true })) places.add(`${Math.round(menu.getBoundingClientRect().left)}, ${Math.round(menu.getBoundingClientRect().top)}`);
      requestAnimationFrame(look);
    };
    look();
  });
  await page.locator(".rows .row").first().getByRole("button", { name: /^More actions/ }).click();
  await expect(page.getByRole("menuitem").first()).toBeFocused();
  await page.waitForTimeout(100);
  expect(await page.evaluate(() => [...(window as unknown as { places: Set<string> }).places])).toHaveLength(1);
  await shoot(page, "invoicecraft-ledger-menu");
  await page.getByRole("menuitem", { name: "Delete document" }).click();
  await expect(page.locator(".rows .row")).toHaveCount(1);
  await page.getByRole("button", { name: "Undo" }).last().click();
  await expect(page.locator(".rows .row")).toHaveCount(2);

  // A cancelled invoice is not added up, and nobody is reminded of it.
  await page.locator(".row.is-late").getByRole("button", { name: /^More actions/ }).click();
  await page.getByRole("menuitem", { name: "Mark as cancelled" }).click();
  await expect(sums).toContainText("€694.34");
  await expect(sums).not.toContainText("€1,388.68");
  await page.locator(".row.is-cancelled").getByRole("button", { name: /^More actions/ }).click();
  await expect(page.getByRole("menuitem", { name: "Duplicate" })).toBeVisible();
  for (const pointless of ["Write a reminder", "Put the due date in your calendar"]) await expect(page.getByRole("menuitem", { name: pointless })).toHaveCount(0);
  await page.keyboard.press("Escape");
  expect(problems).toEqual([]);
});

test("a backup goes out and comes back", async ({ page }) => {
  await ownDocument(page);
  await open(page, "/app/");
  await page.getByRole("button", { name: "Backup", exact: true }).click();
  const file = await download(page, () => page.getByRole("menuitem", { name: "Download a backup" }).click());
  const backup = { name: file.suggestedFilename(), mimeType: "application/json", buffer: await bytes(file) };
  expect(backup.name).toMatch(/^invoicecraft-backup-.*\.json$/);

  const input = page.locator("input[type=file]").first();
  await input.setInputFiles(backup);
  await expect(page.getByText("1 was here already")).toBeVisible();
  expect(await kept(page)).toHaveLength(1);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await settle(page);
  await page.locator("input[type=file]").first().setInputFiles(backup);
  await expect(page.getByText("1 document added")).toBeVisible();
  await expect(page.locator(".rows .row")).toHaveCount(1);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByText("This is the year of a made-up clock workshop")).toBeVisible();
  await page.locator("input[type=file]").first().setInputFiles({ name: "holiday.json", mimeType: "application/json", buffer: Buffer.from("{ sun") });
  await expect(page.getByText("holiday.json could not be opened.")).toBeVisible();
  await shoot(page, "invoicecraft-ledger-error");
});

test("everything can be deleted again", async ({ page }) => {
  await open(page, "/privacy/");
  const clear = page.getByRole("button", { name: "Clear saved work" });
  await expect(page.getByText("Nothing is saved in this browser.")).toBeVisible();
  await expect(clear).toBeDisabled();
  await ownDocument(page);
  await open(page, "/privacy/");
  await expect(page.getByText("There is 1 document in this browser.")).toBeVisible();
  await clear.click();
  await page.getByRole("dialog", { name: "Clear saved work" }).getByRole("button", { name: "Keep it" }).click();
  expect(await kept(page)).toHaveLength(1);
  await clear.click();
  await page.getByRole("dialog", { name: "Clear saved work" }).getByRole("button", { name: "Delete everything" }).click();
  await expect(clear).toBeDisabled();
  expect(await kept(page)).toEqual([]);
});

test("without storage the app still opens, and says that it cannot save", async ({ page }) => {
  // As in a browser that is told to refuse the data of websites.
  await page.addInitScript(() =>
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new DOMException("Access is denied for this document.", "SecurityError");
      },
    }),
  );
  await open(page, "/editor/");
  await field(paper(page), "Quantity of line 1").fill("20");
  await expect(paper(page)).toContainText("€694.34");
  await expect(page.getByText("Not saved", { exact: true })).toBeVisible();
  const file = await download(page, () => page.getByRole("button", { name: "Download PDF" }).click());
  expect((await bytes(file)).subarray(0, 5).toString()).toBe("%PDF-");
});

/* Offline -------------------------------------------------------------- */

test.describe("without a connection", () => {
  test.use({ serviceWorkers: "allow" });
  test("an invoice is still changed and downloaded", async ({ page, context }) => {
    await open(page, "/editor/");
    await page.waitForFunction(() => document.documentElement.dataset.offline === "ready", undefined, { timeout: 50_000 });
    await context.setOffline(true);
    await page.reload();
    await settle(page);
    await field(paper(page), "Quantity of line 1").fill("20");
    const file = await download(page, () => page.getByRole("button", { name: "Download PDF" }).click());
    await context.setOffline(false);
    const pdf = await readFile(page, file);
    expect(pdf.pages[0]).toContain("€694.34");
  });
});

/* On a phone ----------------------------------------------------------- */

test.describe("on a phone", () => {
  test.use({ viewport: sizes.phone, hasTouch: true, isMobile: true });

  test("an example is changed, undone, downloaded and found again", async ({ page }) => {
    const problems = watch(page);
    await open(page, "/editor/");
    await whole(page, "invoicecraft-phone-editor");
    const flow = page.locator(".flow");
    await flow.getByRole("button", { name: "One more in line 1" }).tap();
    await expect(field(flow, "Quantity of line 1")).toHaveValue("14");
    const total = page.locator(".phone-total");
    // 14 × 18 + 140 + 64.50 = 456.50, and 23 % of it is 105.00.
    await expect(total).toContainText("€561.50");
    await page.getByRole("button", { name: "Undo" }).tap();
    await expect(total).toContainText("€539.36");
    await page.getByRole("button", { name: "Redo" }).tap();
    await expect(total).toContainText("€561.50");

    await flow.getByRole("button", { name: "Edit the client" }).tap();
    const client = page.getByRole("dialog", { name: "Client" });
    await client.getByRole("textbox", { name: "Name", exact: true }).fill("Hotel Quarter Past");
    await page.waitForTimeout(400);
    await shoot(page, "invoicecraft-phone-panel");
    await client.getByRole("button", { name: "Close" }).tap();
    await expect(flow).toContainText("Hotel Quarter Past");
    // The windows come up from the lower edge, with their buttons in reach of a thumb.
    await makeLate(page, flow);
    await more(page).tap();
    await page.getByRole("menuitem", { name: "Write a reminder" }).tap();
    const reminder = page.getByRole("dialog", { name: "Write a reminder" });
    await page.waitForTimeout(400);
    await shoot(page, "invoicecraft-phone-reminder");
    await reminder.getByRole("button", { name: "Copy the text" }).tap();
    await apart(reminder);
    await shoot(page, "invoicecraft-phone-message");
    await reminder.locator(".dialog-head").getByRole("button", { name: "Close" }).tap();
    await more(page).tap();
    await page.getByRole("menuitem", { name: "Currency, language and formats" }).tap();
    await page.waitForTimeout(400);
    await shoot(page, "invoicecraft-phone-formats");
    await page.getByRole("dialog", { name: "Currency, language and formats" }).getByRole("button", { name: "Done" }).tap();
    await page.locator(".segments label", { hasText: "Paper" }).tap();
    await expect(page.locator(".doc-sheet").first()).toBeVisible();
    await whole(page, "invoicecraft-phone-paper");
    const file = await download(page, () => page.getByRole("button", { name: "Download PDF" }).tap());
    expect((await bytes(file)).subarray(0, 5).toString()).toBe("%PDF-");
    expect(await overflow(page)).toEqual([]);

    await page.reload();
    await settle(page);
    await expect(field(page.locator(".flow"), "Quantity of line 1")).toHaveValue("14");
    await open(page, "/app/");
    await expect(page.locator(".row-item")).toHaveCount(1);
    await page.locator(".row-item").getByRole("button", { name: /^More actions/ }).tap();
    await expect(page.getByRole("menu")).toBeVisible();
    await shoot(page, "invoicecraft-phone-ledger");
    expect(problems).toEqual([]);
  });
});

test("on a phone the pages and the other design are in one menu", async ({ page }) => {
  const problems = watch(page);
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 700 });
    await open(page, "/");
    const head = page.locator(".site-head");
    // One row: name, language, theme, menu and Loadout.
    expect((await head.boundingBox())?.height).toBeLessThan(70);
    await expect(head.getByRole("link", { name: "InvoiceCraft" })).toBeVisible();
    await head.getByRole("button", { name: "Menu", exact: true }).click();
    const menu = page.getByRole("navigation", { name: "Menu", exact: true });
    await expect(menu.getByRole("link")).toHaveText(["Home", "My documents", "Editor", "FAQ", "Privacy", "Classic design"]);
    expect(await overflow(page)).toEqual([]);
    await page.waitForTimeout(200);
    await shoot(page, `invoicecraft-phone-menu-${width}`);
    await menu.getByRole("link", { name: "FAQ" }).click();
    await expect(page).toHaveURL(/\/faq\/$/);
    await expect(menu).toBeHidden();
  }
  expect(problems).toEqual([]);
});

/* The front page ------------------------------------------------------- */

test("the open invoice on the front page is changed with the keyboard and goes along to the editor", async ({ page }) => {
  const problems = watch(page);
  await open(page, "/");
  const sheet = page.locator(".open-sheet");
  const quantity = sheet.getByRole("textbox", { name: "Quantity: Winding the lobby clock" });
  await quantity.focus();
  await page.keyboard.type("15");
  // 15 × 18 + 140 + 64.50 = 474.50, and 23 % of it is 109.14.
  await expect(sheet.locator(".open-total")).toContainText("€583.64");
  await page.keyboard.press("ArrowUp");
  await expect(quantity).toHaveValue("16");
  await quantity.fill("a lot");
  await expect(quantity).toHaveAttribute("aria-invalid", "true");
  await shoot(page, "invoicecraft-home-error");
  await quantity.fill("15");
  await sheet.getByRole("combobox", { name: "Language of the invoice" }).selectOption("de");
  await expect(sheet).toContainText("Rechnung");
  await sheet.getByRole("combobox", { name: "Language of the invoice" }).selectOption("en");
  await sheet.getByRole("combobox", { name: "Currency of the invoice" }).selectOption("JPY");
  await expect(sheet.locator(".open-total")).toContainText("¥");
  await page.waitForTimeout(400);
  await shoot(page, "invoicecraft-home-yen");
  await sheet.getByRole("combobox", { name: "Currency of the invoice" }).selectOption("EUR");
  const file = await download(page, () => page.getByRole("button", { name: "Download this invoice" }).click());
  const pdf = await readFile(page, file);
  expect(pdf.pages[0]).toContain("€583.64");
  await page.getByRole("button", { name: "Open it in the editor" }).click();
  await expect(page).toHaveURL(/\/editor\/\?id=/);
  await expect(paper(page)).toContainText("€583.64");
  expect(problems).toEqual([]);
});

test("on a phone the total and the download wait at the lower edge until their place on the paper comes up", async ({ page }) => {
  const problems = watch(page);
  // What an ordinary phone shows between the bars of its browser.
  await page.setViewportSize({ width: 390, height: 664 });
  await open(page, "/");
  const sheet = page.locator(".open-sheet");
  const total = sheet.locator(".open-total");
  const save = page.getByRole("button", { name: "Download this invoice" });
  await expect(total).toContainText("€539.36");
  await sheet.getByRole("button", { name: "One more: Winding the lobby clock" }).click();
  await expect(total).toContainText("€561.50");
  for (const part of [total, save]) await expect(part).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await page.waitForTimeout(400);
  await shoot(page, "invoicecraft-phone-docked");

  const boxOf = async (part: Locator) => {
    const box = await part.boundingBox();
    if (!box) throw new Error("not on the page");
    return { ...box, bottom: box.y + box.height };
  };
  // What the app has to say stands above them. A finger does not move the page before it presses, so this is the bare mouse.
  const { x, y, width, height } = await boxOf(save);
  await download(page, () => page.mouse.click(x + width / 2, y + height / 2));
  await expect(page.locator(".k-toast")).toBeVisible();
  await page.waitForTimeout(400);
  expect((await boxOf(page.locator(".k-toast"))).bottom).toBeLessThanOrEqual((await boxOf(total)).y);

  // Further down both lie in their places, one below the other.
  await page.locator(".open-notes").scrollIntoViewIfNeeded();
  await expect(sheet).not.toHaveAttribute("data-docked");
  const [sum, first, second] = [await boxOf(total), await boxOf(save), await boxOf(page.getByRole("button", { name: "Open it in the editor" }))];
  expect(Math.round(first.y - sum.bottom)).toBe(12);
  expect(Math.round(second.y - first.bottom)).toBe(12);
  expect(problems).toEqual([]);
});

test("the front page moves a document on and pays an invoice", async ({ page }) => {
  const problems = watch(page);
  await open(page, "/");
  const journey = page.locator(".journey");
  await expect(journey.locator(".doc-sheet")).toContainText("Quotation");
  await journey.getByRole("button", { name: "Convert to invoice" }).click();
  await expect(journey.locator(".doc-sheet")).toContainText(/INV-00\d\d/);
  await journey.getByRole("button", { name: "Mark as paid" }).click();
  await expect(journey.locator(".doc-stamp")).toContainText("Paid");
  await page.waitForTimeout(400);
  await journey.scrollIntoViewIfNeeded();
  await shoot(page, "invoicecraft-home-paid");

  const year = page.locator(".year");
  const late = year.locator(".row.is-late");
  const before = await late.count();
  expect(before).toBeGreaterThan(0);
  // A double-click pays one invoice, not also the next one that moves up under the pointer.
  await late.first().getByRole("button", { name: "Mark as paid" }).dblclick();
  await expect(page.locator(".k-toast")).toHaveCount(1);
  await expect(late).toHaveCount(before - 1);
  await page.locator(".k-toast").getByRole("button", { name: "Undo" }).click();
  await expect(late).toHaveCount(before);
  await late.first().getByRole("button", { name: "Mark as paid" }).click();
  await expect(late).toHaveCount(before - 1);
  await expect.poll(() => page.evaluate((name) => localStorage.getItem(name), DOCUMENTS)).toBeNull();

  await page.locator(".looks").getByRole("button", { name: "Use this design Classic" }).click();
  await expect(page).toHaveURL(/\/editor\/\?id=/);
  await expect(page.locator(".design input[value=classic]")).toBeChecked();
  expect(problems).toEqual([]);
});

test("figures are equally wide, so that sums stand under each other", async ({ page }) => {
  await open(page, "/");
  const widths = await page.evaluate(async () => {
    const pen = document.createElement("canvas").getContext("2d");
    if (!pen) throw new Error("no canvas");
    const found: number[] = [];
    for (const weight of [400, 500, 600]) {
      const font = `${weight} 40px Figures`;
      if (!(await document.fonts.load(font, "0123456789")).length) throw new Error(`no figures in ${weight}`);
      pen.font = font;
      for (let digit = 0; digit < 10; digit += 1) found.push(Math.round(pen.measureText(String(digit).repeat(10)).width));
    }
    return found;
  });
  expect(widths).toHaveLength(30);
  expect(new Set(widths).size).toBe(1);
  // Long amounts are set smaller by a reckoning that knows no font. No font may be wider than it says.
  const amounts = ["0123456789", "€1,234,567.89", "CHF 1’234.50", "-12 345,67 zł", "88.888.888,88 €", "₹12,34,567.00"];
  const real = await page.evaluate((amounts) => {
    const pen = document.createElement("canvas").getContext("2d");
    if (!pen) throw new Error("no canvas");
    const width = (amount: string, weight: number, family: string) => {
      pen.font = `${weight} 100px ${getComputedStyle(document.documentElement).getPropertyValue(family)}`;
      return pen.measureText(amount).width / 100;
    };
    return amounts.map((amount) => Math.max(width(amount, 700, "--display"), width(amount, 600, "--figures")));
  }, amounts);
  report("invoicecraft-breadth", amounts.map((amount, i) => ({ amount, real: real[i], reckoned: breadth(amount) })));
  for (const [i, amount] of amounts.entries()) expect(real[i], amount).toBeLessThanOrEqual(breadth(amount) + 0.03);
  // And the ledger on this page really uses them.
  const amount = page.locator(".year .rows .money").nth(5);
  expect(await amount.evaluate((cell) => getComputedStyle(cell).fontFamily)).toMatch(/^"?Figures/);
});

/* Every size and direction ---------------------------------------------- */

const pages = ["/", "/app/", "/editor/"];
const everywhere = ".open-sheet, .doc-sheet, .sums, .filters, .strip, .rows-sheet, .row-list, .row-sums, .looks-head, .stub, .flow, .phone-bar";
for (const [name, view] of Object.entries({ narrow: { width: 1024, height: 768 }, small: { width: 360, height: 740 } })) {
  test(`nothing is cut in a ${name} window`, async ({ page }) => {
    await page.setViewportSize(view);
    for (const route of pages) {
      await open(page, route);
      expect(await overflow(page), route).toEqual([]);
      expect(await cut(page, everywhere), route).toEqual([]);
      await whole(page, `invoicecraft-${name}-${nameOf(route)}`);
    }
    // Larger sums still stand in full size, or get a line to themselves.
    for (const [address, price, line] of [["/", "Price: Winding the lobby clock", ".open-row"], ["/editor/", "Price of line 1", ".flow-line, .doc-sheet"]]) {
      await open(page, address);
      await page.getByRole("textbox", { name: price }).first().fill("98765.43");
      await page.keyboard.press("Tab");
      expect(await cut(page, line), address).toEqual([]);
      await shoot(page, `invoicecraft-${name}-${nameOf(address)}-large-sum`);
    }
  });
}
test("sums stay large enough to read on a very narrow phone", async ({ page }) => {
  for (const width of [320, 344, 360]) {
    await page.setViewportSize({ width, height: 640 });
    for (const [address, line, quantity, price] of [
      ["/", ".open-row", "Quantity: Winding the lobby clock", "Price: Winding the lobby clock"],
      ["/editor/", ".flow-line", "Quantity of line 1", "Price of line 1"],
    ]) {
      await open(page, address);
      const first = page.locator(line).filter({ has: page.getByRole("textbox", { name: price }) });
      await first.getByRole("textbox", { name: quantity }).fill("12");
      await first.getByRole("textbox", { name: price }).fill("1234.50");
      await page.keyboard.press("Tab");
      await expect(first).toContainText("14,814.00");
      const sizes = await first.locator("input:visible, .rolling").evaluateAll((parts) => parts.map((part) => Number.parseFloat(getComputedStyle(part).fontSize)));
      expect(sizes).toHaveLength(3);
      expect(Math.min(...sizes), `${address} at ${width}`).toBeGreaterThanOrEqual(13);
      if (address === "/") {
        expect(await cut(page, ".open-sheet"), `at ${width}`).toEqual([]);
        // 14,814.00 + 140.00 + 64.50 = 15,018.50, and 8.875 % of it is 1,332.89.
        await page.getByRole("textbox", { name: "Tax in percent" }).fill("8.875");
        await page.keyboard.press("Tab");
        await expect(page.locator(".open-total")).toContainText("€16,351.39");
      }
      expect(await cut(page, ".open-sheet, .flow, .phone-bar"), `${address} at ${width}`).toEqual([]);
      expect(await overflow(page), `${address} at ${width}`).toEqual([]);
      await shoot(page, `invoicecraft-tiny-${width}-${nameOf(address)}`);
    }
  }
});
test("the names of the months have room in every language", async ({ page }) => {
  for (const lang of ["en", "vi", "ar", "ru"]) {
    await open(page, `/app/?lang=${lang}`);
    await expect(page.locator("html")).toHaveAttribute("lang", lang);
    for (const width of [1280, 1024, 861, 390, 360, 320]) {
      await page.setViewportSize({ width, height: 740 });
      const names = await page.locator(".month-names span").evaluateAll((spans) =>
        spans
          .filter((span) => getComputedStyle(span).visibility === "visible")
          .map((span) => {
            const range = document.createRange();
            range.selectNodeContents(span.firstChild ?? span);
            const { left, right } = range.getBoundingClientRect();
            return { left, right };
          })
          .filter(({ left, right }) => right > left)
          .sort((a, b) => a.left - b.left),
      );
      const about = `${lang} at ${width}`;
      expect(names.length, about).toBeGreaterThanOrEqual(3);
      for (const [i, name] of names.entries()) expect(name.left, about).toBeGreaterThan(i ? names[i - 1].right : 0);
      expect(names[names.length - 1].right, about).toBeLessThan(width);
      expect(await overflow(page), about).toEqual([]);
    }
    await shoot(page, `invoicecraft-months-${lang}`, true);
  }
});

test("the ledger is never pushed sideways to see its last columns", async ({ page }) => {
  await ownDocument(page);
  await page.evaluate((name) => {
    const shelf = JSON.parse(localStorage.getItem(name) ?? "{}") as { documents: InvoiceDocument[] };
    const day = (by: number) => new Date(Date.now() + by * 86_400_000).toISOString().slice(0, 10);
    const more: Partial<InvoiceDocument>[] = [
      { status: "sent", issueDate: day(-160), dueDate: day(-126) },
      { status: "sent", issueDate: day(-2), dueDate: day(14) },
      { status: "paid", issueDate: day(-60), dueDate: day(-30), paidOn: day(-40) },
      { type: "quote", status: "sent", issueDate: day(-3), dueDate: day(27) },
      { status: "draft" },
    ];
    shelf.documents = more.map((part, i) => ({ ...shelf.documents[0], id: `own-${i}`, number: `INV-000${i + 1}`, ...part }));
    localStorage.setItem(name, JSON.stringify(shelf));
  }, DOCUMENTS);
  for (const lang of ["en", "pt", "ko"]) {
    await page.setViewportSize({ width: 1280, height: 800 });
    await open(page, `/app/?lang=${lang}`);
    await expect(page.locator(".rows .row")).toHaveCount(5);
    // Where there is room, nothing is changed.
    if (lang === "en") await expect(page.locator(".rows-sheet")).not.toHaveAttribute("data-tight");
    for (const width of [1181, 1081, 1024, 960, 900, 861]) {
      await page.setViewportSize({ width, height: 800 });
      await expect.poll(() => cut(page, ".rows-sheet"), `${lang} at ${width}`).toEqual([]);
      expect(await torn(page, ".col-client"), `${lang} at ${width}`).toEqual([]);
    }
    await shoot(page, `invoicecraft-ledger-861-${lang}`, true);
  }
  // Only a word that has no room on any line is taken apart, and then nothing else changes.
  await rewrite(page, (doc) => {
    doc.client.name = "Donaudampfschifffahrtselektrizitätenhauptbetriebswerkbauunterbeamtengesellschaft";
  });
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(page.locator(".rows-sheet")).toHaveAttribute("data-tight", "3");
  expect(await cut(page, ".rows-sheet")).toEqual([]);
});

test("the number stays whole in the bar of the editor", async ({ page }) => {
  await page.setViewportSize({ width: 861, height: 740 });
  await open(page, "/editor/?lang=de");
  const head = page.getByRole("heading", { level: 1 });
  await expect(head).toHaveText("Rechnung INV-0042");
  expect(await head.locator("span").last().evaluate((number) => number.scrollWidth - number.clientWidth)).toBeLessThanOrEqual(0);
  await shoot(page, "invoicecraft-editor-861-de");
});

for (const lang of ["de", "ar"]) {
  test(`nothing is cut in ${lang === "de" ? "German" : "Arabic"}`, async ({ page }) => {
    for (const [size, view] of Object.entries({ desktop: sizes.desktop, phone: sizes.phone })) {
      await page.setViewportSize(view);
      for (const route of pages) {
        await open(page, `${route}?lang=${lang}`);
        await expect(page.locator("html")).toHaveAttribute("lang", lang);
        expect(await overflow(page), route).toEqual([]);
        expect(await cut(page, everywhere), route).toEqual([]);
        if (route === "/") {
          // The address begins at the same edge as its label, although its letters run the other way.
          const edges = await page.locator(".open-facts > div:first-child :is(dt, .open-address)").evaluateAll((parts, right) => {
            const range = document.createRange();
            return parts.map((part) => {
              range.selectNodeContents(part);
              const box = range.getBoundingClientRect();
              return Math.round(right ? box.right : box.left);
            });
          }, lang === "ar");
          expect(edges).toHaveLength(2);
          expect(Math.abs(edges[0] - edges[1]), String(edges)).toBeLessThanOrEqual(2);
        }
        await whole(page, `invoicecraft-${lang}-${size}-${nameOf(route)}`);
      }
    }
  });
}

test("every word of the app goes through the dictionary", async ({ page }) => {
  test.setTimeout(120_000);
  await speakInBrackets(page);
  const past: Record<string, string[]> = {};
  const look = async (name: string) => {
    const found = await writtenPast(page);
    if (found.length) past[name] = found;
  };
  for (const [size, view] of Object.entries({ desktop: sizes.desktop, phone: sizes.phone })) {
    await page.setViewportSize(view);
    for (const route of [...pages, "/faq/", "/privacy/"]) {
      await open(page, route);
      await expect(page.locator("html")).toHaveAttribute("lang", "fr");
      await look(`${size} ${route}`);
    }
  }
  await page.setViewportSize(sizes.desktop);
  await open(page, "/app/");
  await expect(page.locator(".rows .row").first().locator("small").first()).toContainText("⟦");
  await page.locator(".segments label", { hasText: "By client" }).click();
  await look("clients");
  await page.locator(".segments label", { hasText: "As a table" }).click();
  await look("year as a table");
  await open(page, "/editor/");
  for (const part of ["Edit your details", "Edit the client", "Edit number and dates", "Tax, discount and order of line 1", "Edit tax, discount and what has been paid", "Edit payment details"]) {
    await paper(page).getByRole("button", { name: part }).click();
    await expect(page.locator(".panel:popover-open")).toBeVisible();
    await look(part);
    await page.keyboard.press("Escape");
  }
  await makeLate(page);
  await more(page).click();
  await look("menu");
  await page.keyboard.press("Escape");
  for (const action of ["Currency, language and formats", "Write a reminder", "Download as an e-invoice"]) {
    await more(page).click();
    await page.getByRole("menuitem", { name: action }).click();
    await expect(page.locator("dialog[open]")).toBeVisible();
    await look(action);
    await page.keyboard.press("Escape");
    await expect(page.locator("dialog[open]")).toHaveCount(0);
  }
  report("invoicecraft-written-past", past);
  expect(past).toEqual({});
});
