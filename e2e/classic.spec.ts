// Invoices that people write in one design and look for in the other. Runs with both designs behind the real web server.
import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { listen, open, press, stored } from "./both/steps";

const site = path.resolve(process.env.SITE_FOLDER ?? "../site");

/** What the classic design has saved, letter by letter. */
const savedThere = async (page: Page) => Object.fromEntries(Object.entries(await stored(page)).filter(([name]) => /^local invoicecraft\.(documents|profile)\.v1/.test(name)));

/** Its quantity and its price have no labels. */
const numbersThere = (page: Page) => page.locator("#items input[inputmode=decimal]");
/** Writes a new invoice in the classic design. It is left open there. */
async function writeThere(page: Page, client: string, work: string, quantity: string, price: string): Promise<void> {
  await open(page, "/app/", "classic");
  await page.getByRole("main").getByRole("button", { name: "New invoice" }).click();
  await page.locator("#client").getByRole("textbox", { name: "Name", exact: true }).fill(client);
  await page.getByRole("textbox", { name: "Item 1 description" }).fill(work);
  await numbersThere(page).nth(0).fill(quantity);
  await numbersThere(page).nth(1).fill(price);
}

// The new design.
const title = (page: Page) => page.getByRole("heading", { level: 1 });
const total = (page: Page) => page.locator(".editor-total");
const status = (page: Page) => page.getByRole("combobox", { name: "Status" });
const paper = (page: Page) => page.locator(".book-paper");
const rows = (page: Page) => page.locator(".rows .row");
const isSaved = (page: Page) => expect(page.getByText("Saved in this browser")).toBeVisible();

test("an invoice goes on in the new design, and stays as it was in the classic one", async ({ page }) => {
  const faults = listen(page);
  await writeThere(page, "Hotel Quarter Past", "Winding the tower clock", "3", "45.50");
  // At once: the last letters have to be kept on the way out.
  await press(page, "classic");
  await expect(title(page)).toHaveText("Invoice INV-0001");
  await expect(paper(page)).toContainText("Hotel Quarter Past");
  // 3 × 45.50 = 136.50, and the 10 % tax that the classic design begins with.
  await expect(total(page)).toContainText("$150.15");
  const before = await savedThere(page);
  await status(page).selectOption("paid");
  await isSaved(page);
  expect(await savedThere(page)).toEqual(before);

  // Over there it is the same page, and still a draft.
  await press(page, "new");
  await expect(page.getByRole("textbox", { name: "Item 1 description" })).toHaveValue("Winding the tower clock");
  await expect(page.locator("#details").getByRole("combobox")).toHaveText("Draft");
  await numbersThere(page).nth(0).fill("4");
  await press(page, "classic");
  // The change has come over: 4 × 45.50 = 182.00, with 10 % 200.20. It is still paid, so nothing is due.
  await expect(paper(page)).toContainText("$200.20");
  await expect(status(page)).toHaveValue("paid");
  await expect(total(page)).toContainText("$0.00");
  await open(page, "/app/", "new");
  await expect(rows(page)).toHaveCount(1);
  for (const words of ["INV-0001", "Hotel Quarter Past", "$200.20"]) await expect(rows(page)).toContainText(words);
  expect(faults).toEqual([]);
});

test("numbers go on across both designs, and going back and forth makes no document", async ({ page }) => {
  const faults = listen(page);
  const write = async (number: string) => {
    await open(page, "/app/", "new");
    await page.getByRole("link", { name: "New invoice", exact: true }).click();
    await expect(title(page)).toHaveText(`Invoice ${number}`);
    await paper(page).getByRole("textbox", { name: "Description of line 1", exact: true }).fill("A drop of oil");
    await isSaved(page);
  };
  await writeThere(page, "Hotel Quarter Past", "Winding the tower clock", "1", "10");
  await write("INV-0002");
  // The classic design does not know this one, so the button leads to its list.
  await press(page, "new");
  await expect(page).toHaveURL(/\/app\/?$/);
  await expect(page.getByRole("main").getByRole("listitem")).toHaveCount(1);

  // It counts by itself and gives the number once more. The new design says so, and goes on after both.
  await writeThere(page, "Slowcoach Railway", "A new hand", "1", "20");
  await press(page, "classic");
  await expect(title(page)).toHaveText("Invoice INV-0002");
  await expect(page.getByText("Another document has the number INV-0002 too.")).toBeVisible();
  await write("INV-0003");
  await open(page, "/app/", "new");
  await expect(rows(page)).toHaveCount(4);
  expect(faults).toEqual([]);
});

test("defaults of the classic design begin the new documents, and those saved here leave them alone", async ({ page }) => {
  const saveDefaults = async (name: RegExp | string) => {
    await page.getByRole("button", { name: "More actions" }).click();
    await page.getByRole("menuitem", { name }).click();
    await expect(page.getByText("Saved as defaults", { exact: true })).toBeVisible();
  };
  await writeThere(page, "Hotel Quarter Past", "Winding the tower clock", "1", "10");
  await page.locator("#business").getByRole("textbox", { name: "Name", exact: true }).fill("Minnie Hand Clocks");
  await saveDefaults("Save as defaults for new documents");
  // The classic design stores the document itself half a second after the last letter.
  await expect.poll(async () => (await savedThere(page))["local invoicecraft.documents.v1"]).toContain("Minnie Hand Clocks");
  const before = await savedThere(page);
  expect(Object.keys(before)).toContain("local invoicecraft.profile.v1");

  await open(page, "/editor/?new=invoice", "new");
  await expect(paper(page)).toContainText("Minnie Hand Clocks");
  await page.getByRole("button", { name: "More actions" }).click();
  await page.getByRole("menuitem", { name: "Currency, language and formats", exact: true }).click();
  const formats = page.getByRole("dialog", { name: "Currency, language and formats" });
  await formats.getByRole("combobox", { name: "Currency", exact: true }).selectOption("EUR");
  await formats.getByRole("button", { name: "Done" }).click();
  await saveDefaults("Save as defaults for new documents");
  expect(await savedThere(page)).toEqual(before);
  await open(page, "/editor/?new=invoice", "new");
  await expect(paper(page)).toContainText("Minnie Hand Clocks");
  await expect(total(page)).toContainText("€");
});

test("what is deleted here stays away and is still there, and deleting everything empties both", async ({ page }) => {
  await writeThere(page, "Hotel Quarter Past", "Winding the tower clock", "1", "10");
  await press(page, "classic");
  await expect(title(page)).toHaveText("Invoice INV-0001");
  const before = await savedThere(page);
  await page.getByRole("button", { name: "More actions" }).click();
  await page.getByRole("menuitem", { name: "Delete document" }).click();
  await expect(page).toHaveURL(/\/app\/$/);
  await page.reload();
  // The example year is there again, as before the first document.
  await expect(page.getByText("This is the year of a made-up clock workshop")).toBeVisible();
  expect(await savedThere(page)).toEqual(before);
  await open(page, "/app/", "classic");
  await expect(page.getByRole("main").getByRole("listitem")).toHaveCount(1);

  await open(page, "/privacy/", "new");
  await expect(page.getByText("There is 1 document in this browser.")).toBeVisible();
  await page.getByRole("button", { name: "Clear saved work" }).click();
  await page.getByRole("button", { name: "Delete everything" }).click();
  await expect(page.getByText("Nothing is saved in this browser.")).toBeVisible();
  expect(Object.keys(await stored(page)).filter((name) => name.includes("invoicecraft"))).toEqual([]);
  await open(page, "/app/", "classic");
  await expect(page.getByRole("heading", { name: "No documents yet" })).toBeVisible();
});

test("an invoice in German has the words of the new design", async ({ page }) => {
  const words = (folder: string) => readFileSync(path.join(site, folder, "locales/de.json"));
  const answers: { asked: string; body: Promise<Buffer> }[] = [];
  page.on("response", (response) => {
    const { pathname, search } = new URL(response.url());
    if (pathname === "/locales/de.json") answers.push({ asked: search, body: response.body() });
  });
  // The app is in English, and only the paper in German.
  await open(page, "/editor/", "new");
  await page.getByRole("button", { name: "More actions" }).click();
  await page.getByRole("menuitem", { name: "Currency, language and formats", exact: true }).click();
  const formats = page.getByRole("dialog", { name: "Currency, language and formats" });
  await formats.getByRole("combobox", { name: "Language of the document" }).selectOption("de");
  await formats.getByRole("button", { name: "Done" }).click();
  const german = JSON.parse(words("_new").toString()) as Record<string, string>;
  for (const text of ["Invoice", "Bill to", "Due date", "Description", "Subtotal"]) {
    expect(german[text], text).not.toBe(text);
    await expect(paper(page)).toContainText(german[text]);
  }
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  // As long as both files are the same, only the address tells which one was asked for.
  expect(answers.map(({ asked }) => asked)).toEqual(["?look=new"]);
  expect((await answers[0].body).equals(words("_new"))).toBe(true);
});
