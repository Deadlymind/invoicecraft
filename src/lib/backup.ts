import type { InvoiceDocument } from "./types";

/** Documents live in this browser only, so somebody has to say when it is time for a copy. */

export interface BackupState {
  /** When the last backup was downloaded, ISO, or empty. */
  at: string;
  /** Do not ask again before this moment, ISO, or empty. */
  quietUntil: string;
}
export const NO_BACKUP: BackupState = { at: "", quietUntil: "" };

const DAY = 86_400_000;
/** Ask when this many documents are new or changed, or when this many days have passed. */
const MANY = 5;
const LONG = 30 * DAY;

export interface BackupNote {
  /** Documents that are new or changed since the last backup. */
  changed: number;
  at: string;
}

export function changedSince(documents: readonly InvoiceDocument[], at: string): number {
  return at ? documents.filter((doc) => doc.updatedAt > at).length : documents.length;
}

/** What to remind of, or null when everything is fine. */
export function backupNote(documents: readonly InvoiceDocument[], state: BackupState, now: Date): BackupNote | null {
  const changed = changedSince(documents, state.at);
  if (!changed || (state.quietUntil && now.toISOString() < state.quietUntil)) return null;
  // Counted from the last backup, or from the oldest document that has never been in one.
  const since = state.at || documents.reduce((first, doc) => (doc.createdAt < first ? doc.createdAt : first), now.toISOString());
  return changed >= MANY || now.getTime() - Date.parse(since) >= LONG ? { changed, at: state.at } : null;
}

export const quietFor = (now: Date, days = 7): string => new Date(now.getTime() + days * DAY).toISOString();
