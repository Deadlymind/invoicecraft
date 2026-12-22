import { beforeEach, describe, expect, test, vi } from "vitest";
import { openInvoice, SAMPLE_BUSINESS } from "./sample";
import type { InvoiceDocument } from "./types";

const KEY = "invoicecraft.documents.v1";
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
    expect(store.documentsAreStored()).toBe(false);
    expect((await visit()).getDocument("one")?.number).toBe("INV-0042");
  });
  test("are stored after all as soon as there is room again", async () => {
    const store = await visit();
    room = 10;
    expect(() => store.saveDocument(own())).toThrow();
    room = Infinity;
    store.saveDocument(own({ id: "two" }));
    expect(store.documentsAreStored()).toBe(true);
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
    kept.set(KEY, JSON.stringify([own(), 7, null, { hello: "world" }]));
    expect((await visit()).getDocuments()).toHaveLength(1);
    kept.set(KEY, "{ not json");
    expect((await visit()).getDocuments()).toEqual([]);
  });
});

describe("one document leads to the next", () => {
  test("a quotation that becomes an invoice is accepted", async () => {
    const store = await visit();
    store.saveDocument(own({ type: "quote", number: "QUO-0001", status: "sent" }));
    const invoice = store.duplicateDocument("one", "invoice");
    expect(invoice).toMatchObject({ type: "invoice", number: "INV-0001", status: "draft", reference: "QUO-0001" });
    expect(store.getDocument("one")?.status).toBe("accepted");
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
    store.saveProfile(profile);
    store.dropProfile(profile);
    expect(store.savedProfile()).toBeNull();
    expect((await visit()).savedProfile()).toBeNull();
    store.saveProfile(profile);
    store.saveProfile({ ...profile, notes: "Newer" });
    store.dropProfile(profile);
    expect(store.savedProfile()?.notes).toBe("Newer");
  });
  test("with the same id twice in one file keeps both", async () => {
    const store = await visit();
    expect(store.importDocuments([own(), own({ number: "INV-0099" }), own()])).toMatchObject({ added: 2, known: 1 });
    expect(new Set(store.getDocuments().map((doc) => doc.id)).size).toBe(2);
  });
});
