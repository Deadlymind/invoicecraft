import { expect, test } from "vitest";
import { backupNote, NO_BACKUP, quietFor } from "./backup";
import { openInvoice } from "./sample";
import type { InvoiceDocument } from "./types";

const now = new Date("2026-12-22T12:00:00Z");
const documents = (count: number, updated: string): InvoiceDocument[] => Array.from({ length: count }, (_, i) => ({ ...openInvoice("2026-12-01"), id: String(i), createdAt: updated, updatedAt: updated }));

test("nobody is reminded of an empty ledger or of a first invoice", () => {
  expect(backupNote([], NO_BACKUP, now)).toBeNull();
  expect(backupNote(documents(1, "2026-12-20T12:00:00Z"), NO_BACKUP, now)).toBeNull();
});
test("five new documents, or one that has waited for a month, are worth a copy", () => {
  expect(backupNote(documents(5, "2026-12-20T12:00:00Z"), NO_BACKUP, now)).toEqual({ changed: 5, at: "" });
  expect(backupNote(documents(1, "2026-11-20T12:00:00Z"), NO_BACKUP, now)).toEqual({ changed: 1, at: "" });
});
test("only what changed since the last backup counts", () => {
  const at = "2026-11-10T12:00:00.000Z";
  const mixed = [...documents(6, "2026-11-01T12:00:00Z"), ...documents(2, "2026-11-20T12:00:00Z")];
  expect(backupNote(mixed, { at, quietUntil: "" }, now)).toEqual({ changed: 2, at });
  expect(backupNote(documents(6, "2026-11-01T12:00:00Z"), { at, quietUntil: "" }, now)).toBeNull();
});
test("later means a week from now", () => {
  const state = { at: "", quietUntil: quietFor(now) };
  expect(backupNote(documents(9, "2026-12-01T12:00:00Z"), state, now)).toBeNull();
  expect(backupNote(documents(9, "2026-12-01T12:00:00Z"), state, new Date("2026-12-29T12:00:01Z"))).toMatchObject({ changed: 9 });
});
