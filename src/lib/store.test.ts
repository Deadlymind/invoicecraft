import { beforeEach, describe, expect, test, vi } from "vitest";
import { markers } from "./builtins";
import { defaultProfile } from "./defaults";
import { withCurrency } from "./documents";
import { computeTotals, exactly, formatMoney } from "./money";
import { openInvoice, SAMPLE_BUSINESS } from "./sample";
import type { InvoiceDocument, Profile } from "./types";

const KEY = "invoicecraft.documents.v2";
/** Where the classic design keeps its own. */
const CLASSIC = "invoicecraft.documents.v1";
const CLASSIC_PROFILE = "invoicecraft.profile.v1";
let room = Infinity;
let kept = new Map<string, string>();
const localStorage = {
  getItem: (key: string) => kept.get(key) ?? null,
  setItem: (key: string, value: string) => {
    if (value.length > room) throw new DOMException("full", "QuotaExceededError");
    kept.set(key, value);
  },
  removeItem: (key: string) => void kept.delete(key),
};

/** Opens the store the way a new visit does: nothing in memory, only what the browser kept. */
async function visit() {
  vi.resetModules();
  vi.stubGlobal("window", { localStorage, addEventListener: () => undefined });
  return import("./store");
}
const own = (part: Partial<InvoiceDocument> = {}): InvoiceDocument => ({ ...openInvoice("2026-12-01"), id: "one", ...part });

beforeEach(() => {
  room = Infinity;
  kept = new Map();
});

describe("the documents in this browser", () => {
  test("are there again on the next visit, newest first", async () => {
    const store = await visit();
    store.saveDocument(own());
    store.saveDocument(own({ id: "two", number: "INV-0043" }));
    const later = await visit();
    expect(later.getDocuments().map((doc) => doc.number)).toEqual(["INV-0043", "INV-0042"]);
    expect(later.getDocument("one")?.client.name).toBe("Hotel Halfpast");
  });
  test("come back in their old place after deleting", async () => {
    const store = await visit();
    for (const id of ["one", "two", "three"]) store.saveDocument(own({ id }));
    const undo = store.deleteDocument("two");
    expect(store.getDocuments().map((doc) => doc.id)).toEqual(["three", "one"]);
    undo();
    expect(store.getDocuments().map((doc) => doc.id)).toEqual(["three", "two", "one"]);
  });
  test("survive a full browser and say what to do", async () => {
    const store = await visit();
    store.saveDocument(own());
    room = 10;
    expect(() => store.saveDocument(own({ number: "changed" }))).toThrow("Browser storage is full.");
    // What was typed stays until the page is closed, and what was stored before is still there.
    expect(store.getDocument("one")?.number).toBe("changed");
    expect(store.isStored("one")).toBe(false);
    expect((await visit()).getDocument("one")?.number).toBe("INV-0042");
  });
  test("are stored after all as soon as there is room again", async () => {
    const store = await visit();
    room = 10;
    expect(() => store.saveDocument(own())).toThrow();
    room = Infinity;
    store.saveDocument(own({ id: "two" }));
    expect(["one", "two"].map(store.isStored)).toEqual([true, true]);
    expect((await visit()).getDocuments()).toHaveLength(2);
  });
  test("a file that does not fit changes nothing", async () => {
    const store = await visit();
    store.saveDocument(own());
    room = 10;
    expect(() => store.importDocuments([own({ id: "two" })])).toThrow("Browser storage is full.");
    expect(store.getDocuments()).toHaveLength(1);
  });
  test("are not lost to a broken entry", async () => {
    for (const [name, text] of [[CLASSIC, JSON.stringify([own(), 7, null, { hello: "world" }])], [KEY, JSON.stringify({ documents: [own(), 7, null, { hello: "world" }], logos: "none", builtIn: 5 })]]) {
      kept = new Map([[name, text]]);
      expect((await visit()).getDocuments()).toHaveLength(1);
      kept = new Map([[name, "{ not json"]]);
      expect((await visit()).getDocuments()).toEqual([]);
    }
  });
  test("keep what another tab has saved meanwhile, also when this one was asleep", async () => {
    const [here, there] = [await visit(), await visit()];
    for (const { getDocuments } of [here, there]) expect(getDocuments()).toEqual([]);
    there.saveDocument(own({ id: "two", number: "INV-0777" }));
    // Nobody told this tab.
    here.saveDocument(own());
    expect(here.getDocuments().map((doc) => doc.number)).toEqual(["INV-0042", "INV-0777"]);
    expect((await visit()).getDocuments()).toHaveLength(2);
    there.deleteDocument("two");
    expect(there.getDocuments().map((doc) => doc.id)).toEqual(["one"]);
    expect(here.newDocument("invoice").number).toBe("INV-0043");
  });
  test("keep what the browser refused, even when another tab saves something", async () => {
    const [here, there] = [await visit(), await visit()];
    here.saveDocument(own());
    room = 10;
    expect(() => here.saveDocument(own({ number: "typed" }))).toThrow();
    room = Infinity;
    there.saveDocument(own({ id: "two" }));
    here.saveDocument(own({ id: "three" }));
    expect(here.getDocument("one")?.number).toBe("typed");
    expect((await visit()).getDocuments().map((doc) => [doc.id, doc.number])).toEqual([["three", "INV-0042"], ["one", "typed"], ["two", "INV-0042"]]);
  });
  test("share the room for their logo, because all invoices of a business carry the same one", async () => {
    const store = await visit();
    const logo = `data:image/png;base64,${"A".repeat(100_000)}`;
    for (let i = 0; i < 20; i += 1) store.saveDocument(own({ id: String(i), business: { ...own().business, logo } }));
    expect(kept.get(KEY)?.length).toBeLessThan(200_000);
    expect((await visit()).getDocuments().every((doc) => doc.business.logo === logo)).toBe(true);
  });
});

/** What the classic design writes: it knows no subject and no day of payment, has no ledger design and no lakh. */
const asClassic = <T extends InvoiceDocument | Profile>(value: T) => ({
  ...value,
  ...Object.fromEntries(["subject", "paidOn", "reminders", "language"].map((field) => [field, undefined])),
  taxes: value.taxes.map(({ id, name, rate }) => ({ id, name, rate })),
  template: value.template === "ledger" ? "modern" : value.template,
  currency: { ...value.currency, numberFormat: value.currency.numberFormat === "lakh-dot" ? "comma-dot" : value.currency.numberFormat },
  options: { dateFormat: value.options.dateFormat, showUnitColumn: value.options.showUnitColumn, showLogo: value.options.showLogo },
});
/** Saves a list in the classic design, and gives the text that is there from now on. */
function classicSaves(...documents: InvoiceDocument[]): string {
  const text = JSON.stringify(documents.map(asClassic));
  kept.set(CLASSIC, text);
  kept.set(`${CLASSIC}.builtins`, JSON.stringify(documents.map((doc) => ({ id: doc.id, updatedAt: doc.updatedAt, fields: markers(doc) }))));
  return text;
}
const later = (doc: InvoiceDocument, part: Partial<InvoiceDocument>): InvoiceDocument => ({ ...doc, updatedAt: "2099-01-01T00:00:00.000Z", ...part });

describe("next to the classic design", () => {
  test("its documents are here, and stay there letter by letter", async () => {
    const text = classicSaves(own({ id: "two", number: "INV-0043" }), own());
    const store = await visit();
    expect(store.getDocuments().map((doc) => [doc.number, computeTotals(doc).total.toFixed(2)])).toEqual([["INV-0043", "539.36"], ["INV-0042", "539.36"]]);
    store.setDocumentStatus("one", "paid");
    store.deleteDocument("two");
    store.saveDocument(own({ id: "three" }));
    expect(kept.get(CLASSIC)).toBe(text);
    expect((await visit()).getDocuments().map((doc) => [doc.id, doc.status])).toEqual([["three", "sent"], ["one", "paid"]]);
  });
  test("what this design stored under those names while it was alone comes over with everything", async () => {
    const doc = { ...own({ status: "paid", paidOn: "2026-12-20", reminders: ["2026-12-19"], language: "de" }), taxes: [{ id: "vat", name: "VAT", rate: "23" }] };
    kept.set(CLASSIC, JSON.stringify([doc]));
    const [taken] = (await visit()).getDocuments();
    expect(taken).toMatchObject({ template: "ledger", subject: doc.subject, paidOn: "2026-12-20", reminders: ["2026-12-19"], language: "de" });
    // The classic design writes the whole list again as soon as one document changes, without what it does not know.
    classicSaves(own({ id: "two" }), taken);
    expect((await visit()).getDocument("one")).toMatchObject({ template: "ledger", subject: doc.subject, paidOn: "2026-12-20", reminders: ["2026-12-19"], language: "de" });
  });
  test("a correction there and a payment here are both kept", async () => {
    classicSaves(own());
    const store = await visit();
    store.setDocumentStatus("one", "paid");
    classicSaves(later(own(), { client: { ...own().client, address: "31 Noon Street" } }));
    const both = (await visit()).getDocument("one");
    expect(both).toMatchObject({ status: "paid", client: { name: "Hotel Halfpast", address: "31 Noon Street" } });
    expect(both?.paidOn).not.toBe("");
  });
  test("what was changed on both sides is as it was changed last", async () => {
    classicSaves(own());
    const store = await visit();
    store.saveDocument(own({ number: "here" }));
    classicSaves(later(own(), { number: "there" }));
    expect((await visit()).getDocument("one")?.number).toBe("there");
    const again = await visit();
    again.saveDocument({ ...(again.getDocument("one") as InvoiceDocument), number: "here again" });
    expect((await visit()).getDocument("one")?.number).toBe("here again");
  });
  test("no longer paid there means no day of payment here", async () => {
    classicSaves(own({ status: "paid" }));
    const store = await visit();
    store.saveDocument({ ...(store.getDocument("one") as InvoiceDocument), paidOn: "2026-12-20" });
    classicSaves(later(own(), { status: "sent" }));
    expect((await visit()).getDocument("one")).toMatchObject({ status: "sent", paidOn: "" });
  });
  test("one more there arrives once, and what was deleted here stays away", async () => {
    classicSaves(own());
    (await visit()).deleteDocument("one");
    classicSaves(own({ id: "two", number: "INV-0043", createdAt: "2026-12-02T09:00:00.000Z" }), own());
    expect((await visit()).getDocuments().map((doc) => doc.id)).toEqual(["two"]);
    expect((await visit()).getDocuments().map((doc) => doc.id)).toEqual(["two"]);
    // Somebody goes on with it there.
    classicSaves(own({ id: "two", number: "INV-0043" }), later(own(), { notes: "Still needed" }));
    expect((await visit()).getDocuments().map((doc) => doc.id)).toEqual(["two", "one"]);
  });
  test("no number is given twice, although each design counts for itself", async () => {
    classicSaves(own({ number: "INV-0050" }), own({ id: "two" }));
    const store = await visit();
    store.deleteDocument("one");
    expect(store.newDocument("invoice").number).toBe("INV-0051");
    expect(store.duplicateDocument("two")?.copy.number).toBe("INV-0051");
  });
  test("a backup opened in both designs is one document", async () => {
    const store = await visit();
    store.importDocuments([own()]);
    classicSaves(own());
    expect((await visit()).getDocuments()).toHaveLength(1);
    expect((await visit()).getDocument("one")).toMatchObject({ template: "ledger", subject: own().subject });
  });
  test("a number comes over as what it was worth there", async () => {
    // 1,250.00 there is 1250,00 here, because this design was set to another way of writing numbers.
    const english = own({ items: [{ ...own().items[0], quantity: "1", unitPrice: "1,250.00" }] });
    classicSaves(english);
    const store = await visit();
    store.saveDocument(withCurrency(store.getDocument("one") as InvoiceDocument, { ...english.currency, numberFormat: "dot-comma" }));
    classicSaves(later(english, { items: [{ ...english.items[0], unitPrice: "1,750.50" }] }));
    const doc = (await visit()).getDocument("one") as InvoiceDocument;
    expect(doc.currency.numberFormat).toBe("dot-comma");
    // 1750.50 and 23 % on it: 402.615, which is 402.62.
    expect(computeTotals(doc).total.toFixed(2)).toBe("2153.12");
  });
  test("lakhs stay, although the classic design does not know them", async () => {
    const rupees = own({ currency: { code: "INR", symbol: "₹", decimals: 2, symbolPosition: "before", numberFormat: "lakh-dot" } });
    kept.set(CLASSIC, JSON.stringify([rupees]));
    expect((await visit()).getDocument("one")?.currency.numberFormat).toBe("lakh-dot");
    classicSaves(later(rupees, { notes: "Thank you" }));
    expect((await visit()).getDocument("one")).toMatchObject({ notes: "Thank you", currency: { numberFormat: "lakh-dot" } });
  });
  test("a full browser shows them all the same, and stores them when there is room", async () => {
    classicSaves(own());
    room = 10;
    expect((await visit()).getDocuments()).toHaveLength(1);
    expect(kept.has(KEY)).toBe(false);
    room = Infinity;
    expect((await visit()).getDocuments()).toHaveLength(1);
    expect(kept.has(KEY)).toBe(true);
  });
  test("defaults come over field by field and can be taken back", async () => {
    const theirs: Profile = { ...defaultProfile(), business: { ...defaultProfile().business, name: "Tick & Tock" }, notes: "Theirs" };
    const text = JSON.stringify(asClassic(theirs));
    kept.set(CLASSIC_PROFILE, text);
    const store = await visit();
    expect(store.savedProfile()).toMatchObject({ business: { name: "Tick & Tock" }, notes: "Theirs" });
    const undo = store.saveProfile({ ...(store.savedProfile() as Profile), accentColor: "#2563eb" });
    kept.set(CLASSIC_PROFILE, JSON.stringify(asClassic({ ...theirs, notes: "Theirs, newer" })));
    expect((await visit()).savedProfile()).toMatchObject({ accentColor: "#2563eb", notes: "Theirs, newer" });
    undo();
    expect(store.savedProfile()?.accentColor).toBe("#2563eb");
    expect(kept.get(CLASSIC_PROFILE)).toContain("Theirs, newer");
  });
  test("deleting everything means both designs", async () => {
    classicSaves(own());
    kept.set(CLASSIC_PROFILE, JSON.stringify(asClassic(defaultProfile())));
    kept.set("theme", "dark");
    const store = await visit();
    store.saveDocument(own({ id: "two" }));
    store.clearAllData();
    expect(store.getDocuments()).toEqual([]);
    expect([...kept.keys()]).toEqual(["theme"]);
    expect((await visit()).getDocuments()).toEqual([]);
  });
});

// The browser knows the country, and the app the language somebody reads.
test.each([
  ["de-DE", "de", "EUR", "1.234,50\u00a0€"],
  ["de-CH", "de", "CHF", "CHF\u00a01’234.50"],
  ["de-CH", "fr", "CHF", "1\u00a0234,50\u00a0CHF"],
  ["en-IE", "en", "EUR", "€1,234.50"],
  ["en-US", "de", "USD", "1.234,50\u00a0$"],
  ["ja-JP", "ja", "JPY", "¥1,235"],
])("a first document in %s, with the app in %s", async (language, app, code, amount) => {
  const store = await visit();
  vi.stubGlobal("navigator", { language });
  (await import("@/i18n")).setDictionary(app, {});
  const { currency } = store.startingProfile();
  expect([currency.code, formatMoney(exactly("1234.5"), currency)]).toEqual([code, amount]);
});

describe("one document leads to the next", () => {
  test("a quotation that becomes an invoice is accepted", async () => {
    const store = await visit();
    store.saveDocument(own({ type: "quote", number: "QUO-0001", status: "sent" }));
    const made = store.duplicateDocument("one", "invoice");
    expect(made).toMatchObject({ accepted: true, copy: { type: "invoice", number: "INV-0001", status: "draft", reference: "QUO-0001" } });
    expect(store.getDocument("one")?.status).toBe("accepted");
    made?.undo();
    expect(store.getDocuments().map((doc) => [doc.id, doc.status])).toEqual([["one", "sent"]]);
  });
  test("a copy is taken back, but not what happened to the original since", async () => {
    const store = await visit();
    store.saveDocument(own({ type: "quote", number: "QUO-0001" }));
    const made = store.duplicateDocument("one", "invoice");
    store.setDocumentStatus("one", "cancelled");
    expect(made?.undo()).toBe(true);
    expect(store.getDocuments().map((doc) => [doc.id, doc.status])).toEqual([["one", "cancelled"]]);
  });
  test("a copy that somebody has written on stays", async () => {
    const store = await visit();
    store.saveDocument(own());
    const made = store.duplicateDocument("one");
    await new Promise((later) => setTimeout(later, 5));
    store.saveDocument({ ...(made?.copy as InvoiceDocument), subject: "An hour of work" });
    expect(made?.undo()).toBe(false);
    expect(store.getDocuments().map((doc) => doc.number)).toEqual(["INV-0043", "INV-0042"]);
  });
  test("next month says whether the texts moved along", async () => {
    const store = await visit();
    store.saveDocument(own({ subject: "Rent for December 2026" }));
    expect(store.repeatNextMonth("one", "en")).toMatchObject({ moved: true, copy: { subject: "Rent for January 2027", number: "INV-0043" } });
    store.saveDocument(own({ id: "two", subject: "Rent" }));
    expect(store.repeatNextMonth("two", "en")?.moved).toBe(false);
  });
  test("paying can be taken back", async () => {
    const store = await visit();
    store.saveDocument(own());
    const undo = store.setDocumentStatus("one", "paid");
    expect(store.getDocument("one")).toMatchObject({ status: "paid", paidOn: expect.stringMatching(/^\d{4}-\d\d-\d\d$/) });
    undo();
    expect(store.getDocument("one")).toMatchObject({ status: "sent", paidOn: "" });
  });
  test("taking back an older change leaves a newer status alone", async () => {
    const store = await visit();
    store.saveDocument(own());
    const paid = store.setDocumentStatus("one", "paid");
    const cancelled = store.setDocumentStatus("one", "cancelled");
    paid();
    expect(store.getDocument("one")?.status).toBe("cancelled");
    cancelled();
    expect(store.getDocument("one")?.status).toBe("paid");
    paid();
    expect(store.getDocument("one")).toMatchObject({ status: "sent", paidOn: "" });
  });
  test("a new one starts with the details of the last, but never with those of the example", async () => {
    const store = await visit();
    store.saveDocument(own());
    expect(store.newDocument("invoice").business.name).toBe("");
    store.saveDocument(own({ id: "two", number: "INV-0050", business: { ...own().business, name: "Tick & Tock" } }));
    expect(store.newDocument("invoice")).toMatchObject({ number: "INV-0051", business: { name: "Tick & Tock" }, client: { name: "" } });
    expect(SAMPLE_BUSINESS).not.toBe("Tick & Tock");
  });
});

describe("a backup that is opened", () => {
  const newer = "2027-01-01T00:00:00.000Z";
  test("changes nothing the second time", async () => {
    const store = await visit();
    const file = [own(), own({ id: "two" })];
    expect(store.importDocuments(file)).toMatchObject({ added: 2, updated: 0, known: 0 });
    expect(store.importDocuments(file)).toMatchObject({ added: 0, updated: 0, known: 2 });
    expect(store.getDocuments()).toHaveLength(2);
  });
  test("brings newer versions and keeps the ones that are newer here", async () => {
    const store = await visit();
    store.importDocuments([own({ updatedAt: "2026-12-10T00:00:00.000Z" }), own({ id: "two", updatedAt: newer })]);
    const result = store.importDocuments([own({ number: "from the file", updatedAt: newer }), own({ id: "two", number: "old", updatedAt: "2026-12-10T00:00:00.000Z" })]);
    expect(result).toMatchObject({ added: 0, updated: 1, known: 1 });
    expect(store.getDocuments().map((doc) => doc.number)).toEqual(["from the file", "INV-0042"]);
    result.undo();
    expect(store.getDocument("one")?.number).toBe("INV-0042");
  });
  test("is undone without touching what was done since", async () => {
    const store = await visit();
    const { undo } = store.importDocuments([own(), own({ id: "two" })]);
    store.saveDocument(own({ id: "three", number: "mine" }));
    undo();
    expect(store.getDocuments().map((doc) => doc.number)).toEqual(["mine"]);
  });
  test("takes its defaults back as well, unless there are newer ones", async () => {
    const store = await visit();
    const profile = { ...store.startingProfile(), accentColor: "#2563eb" };
    store.saveProfile(profile)();
    expect(store.savedProfile()).toBeNull();
    expect((await visit()).savedProfile()).toBeNull();
    const undo = store.saveProfile(profile);
    store.saveProfile({ ...profile, notes: "Newer" });
    undo();
    expect(store.savedProfile()?.notes).toBe("Newer");
  });
  test("with the same id twice in one file keeps both", async () => {
    const store = await visit();
    expect(store.importDocuments([own(), own({ number: "INV-0099" }), own()])).toMatchObject({ added: 2, known: 1 });
    expect(new Set(store.getDocuments().map((doc) => doc.id)).size).toBe(2);
  });
});
