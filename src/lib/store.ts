"use client";

import { useSyncExternalStore } from "react";
import { type BackupState, NO_BACKUP, quietFor } from "./backup";
import { inheritText, markers, restoreMarkers } from "./builtins";
import { CLASSIC_DOCUMENTS, CLASSIC_PROFILE, classicDocuments, type Defaults, NO_DEFAULTS, takeDefaults, takeDocuments } from "./classic";
import { todayIso } from "./dates";
import { createDocument, defaultProfile, nextDocumentNumber, normalizeProfile, type Numbered } from "./defaults";
import { copyDocument, monthAfter, repeatDocument, withStatus } from "./documents";
import { newId } from "./ids";
import { place, put, StorageError, textAt, valueOf } from "./place";
import { SAMPLE_BUSINESS } from "./sample";
import { isObject, newestFirst, pack, type Shelf, takenOf, unpack } from "./shelf";
import type { DocumentStatus, DocumentType, InvoiceDocument, Profile } from "./types";

export { StorageError };

/**
 * Everything lives in localStorage — nothing ever leaves the browser.
 * A tiny external store keeps React components in sync (and syncs across tabs).
 */
const BACKUP_KEY = "invoicecraft.backup.v1";

const EMPTY: InvoiceDocument[] = [];
const listeners = new Set<() => void>();
function emit() {
  for (const l of listeners) l();
}
/** Tells when documents or defaults changed, here or in another tab. */
export function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Documents the browser did not store. Their newest state is only here, until there is room for it. */
const unsaved = new Set<string>();

const documents = place<Shelf>("invoicecraft.documents.v2", {
  classic: CLASSIC_DOCUMENTS,
  read: (stored, before) => {
    const shelf = unpack(stored);
    const mine = before?.documents.filter(({ id }) => unsaved.has(id)) ?? [];
    return mine.length ? { ...shelf, documents: newestFirst([...mine, ...shelf.documents.filter(({ id }) => !unsaved.has(id))]) } : shelf;
  },
  pack,
  takeOver: (shelf, text) => takeDocuments(shelf, text, textAt(`${CLASSIC_DOCUMENTS}.builtins`)),
});

const defaults = place<Defaults>("invoicecraft.profile.v2", {
  classic: CLASSIC_PROFILE,
  read: (stored) => {
    const { profile, builtIn, classic } = isObject(stored) ? stored : {};
    const mine = isObject(profile) ? normalizeProfile(profile) : null;
    if (mine) restoreMarkers(mine, builtIn);
    return { profile: mine, classic: { seen: takenOf(classic).seen, marks: isObject(classic) ? String(classic.marks ?? "") : NO_DEFAULTS.classic.marks } };
  },
  pack: ({ profile, classic }) => ({ profile, builtIn: profile && markers(profile), classic }),
  takeOver: (mine, text) => takeDefaults(mine, text, textAt(`${CLASSIC_PROFILE}.builtins`)),
});

let backupCache: BackupState | null = null;

/** Looks what other tabs and the classic design have done meanwhile. Before every change, or it would undo theirs. */
function catchUp(): void {
  const changed = [documents, defaults].map(({ look }) => look());
  // Somebody may ask in the middle of drawing the page.
  if (changed.includes(true)) queueMicrotask(emit);
}

// Always listening, also on pages that show no list. A page that was asleep has heard nothing of other tabs.
if (typeof window !== "undefined") {
  for (const event of ["storage", "pageshow", "visibilitychange"]) {
    window.addEventListener(event, () => {
      const before = backupCache;
      backupCache = null;
      catchUp();
      if (before && JSON.stringify(before) !== JSON.stringify(getBackupState())) emit();
    });
  }
}

/* ------------------------------------------------------------------ */
/* Documents                                                           */
/* ------------------------------------------------------------------ */

/** Newest first. */
export const getDocuments = (): InvoiceDocument[] => (typeof window === "undefined" ? EMPTY : documents.get().documents);
/** The same after a look at what others have saved since. */
function latest(): InvoiceDocument[] {
  catchUp();
  return getDocuments();
}

export function getDocument(id: string): InvoiceDocument | undefined {
  return getDocuments().find((d) => d.id === id);
}

/** The document somebody worked on last. */
export function lastDocument(): InvoiceDocument | undefined {
  return getDocuments().reduce<InvoiceDocument | undefined>((last, doc) => (!last || doc.updatedAt > last.updatedAt ? doc : last), undefined);
}

/**
 * Every number that has been given, newest first. A document that was deleted here can still be in the classic design,
 * which counts by itself.
 */
export function numbersInUse(): Numbered[] {
  const mine = latest();
  const here = new Set(mine.map(({ id }) => id));
  const others = classicDocuments(textAt(CLASSIC_DOCUMENTS)).filter(({ id }) => !here.has(id));
  return others.length ? newestFirst([...mine, ...others]) : mine;
}

/** Whether the classic design has this document too, and can open it. */
export const isInClassic = (id: string): boolean => classicDocuments(textAt(CLASSIC_DOCUMENTS)).some((doc) => doc.id === id);

/** False while the newest state of a document is only in memory, because the browser did not store it. */
export const isStored = (id: string): boolean => !unsaved.has(id);

function commitDocs(next: InvoiceDocument[], keep = false) {
  const shelf = documents.get();
  try {
    documents.set({ ...shelf, documents: next });
    unsaved.clear();
  } catch (error) {
    if (!keep) throw error;
    // Nothing typed may be lost on the way to another page. It is here until the last tab is closed.
    for (const doc of next) if (!shelf.documents.includes(doc)) unsaved.add(doc.id);
    documents.hold({ ...shelf, documents: next });
    emit();
    throw error;
  }
  emit();
}

export function saveDocument(doc: InvoiceDocument): InvoiceDocument {
  const saved = { ...doc, updatedAt: new Date().toISOString() };
  const docs = latest();
  const idx = docs.findIndex((d) => d.id === doc.id);
  commitDocs(idx === -1 ? [saved, ...docs] : docs.map((d, i) => (i === idx ? saved : d)), true);
  return saved;
}

/** Deletes a document and returns what brings it back. */
export function deleteDocument(id: string): () => void {
  const docs = latest();
  const at = docs.findIndex((d) => d.id === id);
  if (at < 0) return () => undefined;
  const gone = docs[at];
  commitDocs(docs.filter((d) => d.id !== id));
  return () => {
    const now = latest();
    if (!now.some((d) => d.id === id)) commitDocs([...now.slice(0, at), gone, ...now.slice(at)]);
  };
}

/** A document made from another one, and what takes that back. */
export interface Copied {
  copy: InvoiceDocument;
  /** Whether the quotation it was made from has just been noted as accepted. */
  accepted: boolean;
  /** Whether the months in its texts have moved on. */
  moved: boolean;
  /** False when somebody has written on the copy since then, which then stays. */
  undo: () => boolean;
}

function addCopy(source: InvoiceDocument, copy: InvoiceDocument, { accepted = false, moved = false } = {}): Copied {
  const after = { ...source, status: "accepted" as const, updatedAt: new Date().toISOString() };
  const docs = getDocuments();
  commitDocs([copy, ...(accepted ? docs.map((d) => (d.id === source.id ? after : d)) : docs)]);
  const undo = () => {
    const docs = latest();
    const made = docs.find((d) => d.id === copy.id);
    if (made && made.updatedAt !== copy.updatedAt) return false;
    const now = docs.filter((d) => d.id !== copy.id);
    commitDocs(accepted ? now.map((d) => (d.id === source.id && d.status === "accepted" ? { ...d, status: source.status } : d)) : now);
    return true;
  };
  return { copy, accepted, moved, undo };
}

/** A copy as a new draft. Turning a quotation into an invoice also notes that it was accepted. */
export function duplicateDocument(id: string, asType?: DocumentType): Copied | null {
  const numbers = numbersInUse();
  const source = getDocument(id);
  if (!source) return null;
  const type = asType ?? source.type;
  const today = todayIso();
  const copy = copyDocument(source, { type, number: nextDocumentNumber(type, numbers, today, source), today, profile: startingProfile() });
  return addCopy(source, copy, { accepted: source.type === "quote" && type === "invoice" && (source.status === "draft" || source.status === "sent") });
}

/** The same document a month later, as a new draft. */
export function repeatNextMonth(id: string, lang: string): Copied | null {
  const numbers = numbersInUse();
  const source = getDocument(id);
  if (!source) return null;
  const { copy, moved } = repeatDocument(source, nextDocumentNumber(source.type, numbers, monthAfter(source), source), source.language || lang);
  return addCopy(source, copy, { moved });
}

/** Changes the status and returns what undoes it. A status that has been changed again since then stays. */
export function setDocumentStatus(id: string, status: DocumentStatus): () => void {
  catchUp();
  const before = getDocument(id);
  if (!before) return () => undefined;
  const after = withStatus(before, status, todayIso());
  saveDocument(after);
  return () => {
    catchUp();
    const now = getDocument(id);
    if (now?.status === after.status) saveDocument({ ...now, status: before.status, paidOn: before.paidOn });
  };
}

export interface ImportResult {
  added: number;
  /** Older versions of documents that were replaced by the newer ones in the file. */
  updated: number;
  /** Already here, the same or newer. */
  known: number;
  undo: () => void;
}

const content = (doc: InvoiceDocument) => JSON.stringify({ ...doc, updatedAt: "" });
const version = (doc: InvoiceDocument) => `${doc.id} ${doc.updatedAt}`;

/** Takes documents over from a file. A backup that is opened twice changes nothing the second time. */
export function importDocuments(incoming: readonly InvoiceDocument[]): ImportResult {
  const next = [...latest()];
  const fresh: InvoiceDocument[] = [];
  /** What each updated document was before. */
  const replaced = new Map<string, InvoiceDocument>();
  let known = 0;
  for (const doc of incoming) {
    const at = next.findIndex((d) => d.id === doc.id);
    if (at < 0) {
      // Two documents with the same id inside one file: each gets an id of its own.
      const twin = fresh.find((d) => d.id === doc.id);
      if (twin && content(twin) === content(doc)) known += 1;
      else fresh.push(twin ? { ...doc, id: newId() } : doc);
    } else if (content(next[at]) === content(doc) || next[at].updatedAt >= doc.updatedAt) known += 1;
    else {
      replaced.set(version(doc), next[at]);
      next[at] = doc;
    }
  }
  // The newest document shows how the next number goes on, wherever it came from.
  if (fresh.length || replaced.size) commitDocs(fresh.length ? newestFirst([...fresh, ...next]) : next);
  const undo = () => {
    // What somebody has done since then stays: only documents that are still as they came from the file go back.
    const added = new Set(fresh.map(version));
    commitDocs(latest().filter((doc) => !added.has(version(doc))).map((doc) => replaced.get(version(doc)) ?? doc));
  };
  return { added: fresh.length, updated: replaced.size, known, undo };
}

export function newDocument(type: DocumentType): InvoiceDocument {
  const numbers = numbersInUse();
  return createDocument(type, startingProfile(), numbers);
}

/* ------------------------------------------------------------------ */
/* Defaults for new documents                                          */
/* ------------------------------------------------------------------ */

/** What the visitor saved as defaults, or null. */
export const savedProfile = (): Profile | null => (typeof window === "undefined" ? null : defaults.get().profile);

function profileOf(doc: InvoiceDocument, fallback: Profile): Profile {
  const quote = doc.type === "quote";
  return inheritText<Profile>({
    business: { ...doc.business },
    payment: { ...doc.payment },
    currency: { ...doc.currency },
    taxes: doc.taxes.map((t) => ({ ...t })),
    notes: doc.notes,
    // A quote's terms ("valid until…") must not become the default terms of every new invoice.
    terms: quote ? fallback.terms : doc.terms,
    template: doc.template,
    accentColor: doc.accentColor,
    options: { ...doc.options, showStamp: false },
  }, doc, quote ? fallback : doc);
}

/**
 * What a new document starts with: the saved defaults, or else the details of the last document,
 * so that nobody has to type their own address twice.
 */
export function startingProfile(): Profile {
  const saved = savedProfile();
  if (saved) return saved;
  const last = getDocuments().find((doc) => doc.business.name.trim() && doc.business.name !== SAMPLE_BUSINESS);
  return last ? profileOf(last, defaultProfile()) : defaultProfile();
}

function setProfile(profile: Profile | null) {
  defaults.set({ ...defaults.get(), profile });
  emit();
}

/** Saves the defaults and returns what brings the ones before back. Newer ones stay. */
export function saveProfile(profile: Profile): () => void {
  catchUp();
  const before = savedProfile();
  setProfile(profile);
  return () => {
    catchUp();
    if (JSON.stringify(savedProfile()) === JSON.stringify(profile)) setProfile(before);
  };
}

export function saveProfileFromDocument(doc: InvoiceDocument): () => void {
  return saveProfile(profileOf(doc, startingProfile()));
}

/* ------------------------------------------------------------------ */
/* Backups and clearing                                                */
/* ------------------------------------------------------------------ */

function getBackupState(): BackupState {
  if (typeof window === "undefined") return NO_BACKUP;
  if (backupCache === null) {
    const raw = valueOf(textAt(BACKUP_KEY));
    const { at, quietUntil } = isObject(raw) ? raw : {};
    backupCache = { at: typeof at === "string" ? at : "", quietUntil: typeof quietUntil === "string" ? quietUntil : "" };
  }
  return backupCache;
}

function setBackupState(state: BackupState) {
  try {
    put(BACKUP_KEY, state);
  } catch {
    // Only the reminder is lost, never a document.
  }
  backupCache = state;
  emit();
}
export const noteBackup = (): void => setBackupState({ at: new Date().toISOString(), quietUntil: "" });
export const remindOfBackupLater = (): void => setBackupState({ ...getBackupState(), quietUntil: quietFor(new Date()) });

/** Deletes everything this browser keeps for InvoiceCraft, in both designs, because the button says so. */
export function clearAllData() {
  unsaved.clear();
  try {
    documents.clear();
    defaults.clear();
    window.localStorage.removeItem(BACKUP_KEY);
  } catch {
    // Without storage there is nothing to delete either.
  }
  backupCache = null;
  emit();
}

/* ------------------------------------------------------------------ */
/* Hooks                                                               */
/* ------------------------------------------------------------------ */

export function useDocuments(): InvoiceDocument[] {
  return useSyncExternalStore(subscribe, getDocuments, () => EMPTY);
}

/** The saved defaults for new documents, or null. */
export function useSavedProfile(): Profile | null {
  return useSyncExternalStore(subscribe, savedProfile, () => null);
}

export function useBackupState(): BackupState {
  return useSyncExternalStore(subscribe, getBackupState, () => NO_BACKUP);
}

const noopSubscribe = () => () => {};
/** False during SSR/prerender and the hydration pass, true afterwards. */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
}
