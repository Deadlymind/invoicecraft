"use client";

import { useSyncExternalStore } from "react";
import { NO_BACKUP, quietFor, type BackupState } from "./backup";
import { inheritText, markers, restoreMarkers } from "./builtins";
import { todayIso } from "./dates";
import { createDocument, defaultProfile, nextDocumentNumber, normalizeDocument, normalizeProfile } from "./defaults";
import { copyDocument, repeatDocument, withStatus } from "./documents";
import { newId } from "./ids";
import { SAMPLE_BUSINESS } from "./sample";
import type { DocumentStatus, DocumentType, InvoiceDocument, Profile } from "./types";

/**
 * Everything lives in localStorage — nothing ever leaves the browser.
 * A tiny external store keeps React components in sync (and syncs across tabs).
 */
const DOCS_KEY = "invoicecraft.documents.v1";
const PROFILE_KEY = "invoicecraft.profile.v1";
const BACKUP_KEY = "invoicecraft.backup.v1";
const KEYS = [DOCS_KEY, PROFILE_KEY, BACKUP_KEY];

const EMPTY: InvoiceDocument[] = [];
let docsCache: InvoiceDocument[] | null = null;
let profileCache: { saved: boolean; profile: Profile } | null = null;
let backupCache: BackupState | null = null;
const listeners = new Set<() => void>();

/** Something could not be stored. `advice` says what to do about it. */
export class StorageError extends Error {
  readonly advice: string;
  constructor(message: string, advice = "") {
    super(message);
    this.advice = advice;
  }
}

function emit() {
  for (const l of listeners) l();
}

/** What is stored under a key, or null when there is nothing readable or the browser forbids storage altogether. */
function read(key: string): unknown {
  try {
    return JSON.parse(window.localStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
}

function readDocs(): InvoiceDocument[] {
  if (typeof window === "undefined") return EMPTY;
  const parsed = read(DOCS_KEY);
  if (!Array.isArray(parsed)) return [];
  const docs = parsed.map(normalizeDocument).filter((d): d is InvoiceDocument => d !== null);
  const saved = read(DOCS_KEY + ".builtins");
  if (Array.isArray(saved)) {
    docs.forEach((doc, i) => {
      const entry = saved[i];
      if (entry?.id === doc.id && entry.updatedAt === doc.updatedAt) restoreMarkers(doc, entry.fields);
    });
  }
  return docs;
}

function write(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    const quota = err instanceof DOMException && (err.name === "QuotaExceededError" || err.name === "NS_ERROR_DOM_QUOTA_REACHED");
    if (quota) throw new StorageError("Browser storage is full. Try removing old documents or using a smaller logo.");
    throw new StorageError("Could not save to browser storage.", "Download your document before you close this page, or allow this site to store data in the settings of your browser.");
  }
}

// A full quota must never cause the auxiliary markers to block a document save.
function saveMarkers(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key + ".builtins", JSON.stringify(value));
  } catch {
    window.localStorage.removeItem(key + ".builtins");
  }
}

/** Tells when documents or defaults changed, here or in another tab. */
export function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

// Always listening, also on pages that show no document list: a change made in another tab must clear
// the cache, or the next save here would write an old list over that tab's work.
if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => {
    if (e.key === DOCS_KEY || e.key === null) docsCache = null;
    if (e.key === PROFILE_KEY || e.key === null) profileCache = null;
    if (e.key === BACKUP_KEY || e.key === null) backupCache = null;
    if (e.key === null || KEYS.includes(e.key)) emit();
  });
}

/* ------------------------------------------------------------------ */
/* Documents                                                           */
/* ------------------------------------------------------------------ */

/** Newest first. */
export function getDocuments(): InvoiceDocument[] {
  if (typeof window === "undefined") return EMPTY;
  if (docsCache === null) docsCache = readDocs();
  return docsCache;
}

export function getDocument(id: string): InvoiceDocument | undefined {
  return getDocuments().find((d) => d.id === id);
}

/** The document somebody worked on last. */
export function lastDocument(): InvoiceDocument | undefined {
  return getDocuments().reduce<InvoiceDocument | undefined>((last, doc) => (!last || doc.updatedAt > last.updatedAt ? doc : last), undefined);
}

/** False while the newest state of a document is only in memory, because the browser did not store it. */
let stored = true;
export const documentsAreStored = (): boolean => stored;

function commitDocs(next: InvoiceDocument[], keep = false) {
  try {
    write(DOCS_KEY, next);
    saveMarkers(DOCS_KEY, next.map((doc) => ({ id: doc.id, updatedAt: doc.updatedAt, fields: markers(doc) })));
    stored = true;
  } catch (error) {
    if (!keep) throw error;
    // Nothing typed may be lost on the way to another page. It is here until the last tab is closed.
    stored = false;
    docsCache = next;
    emit();
    throw error;
  }
  docsCache = next;
  emit();
}

export function saveDocument(doc: InvoiceDocument): InvoiceDocument {
  const saved = { ...doc, updatedAt: new Date().toISOString() };
  const docs = getDocuments();
  const idx = docs.findIndex((d) => d.id === doc.id);
  commitDocs(idx === -1 ? [saved, ...docs] : docs.map((d, i) => (i === idx ? saved : d)), true);
  return saved;
}

/** Deletes a document and returns what brings it back. */
export function deleteDocument(id: string): () => void {
  const docs = getDocuments();
  const at = docs.findIndex((d) => d.id === id);
  if (at < 0) return () => undefined;
  const gone = docs[at];
  commitDocs(docs.filter((d) => d.id !== id));
  return () => {
    const now = getDocuments();
    if (!now.some((d) => d.id === id)) commitDocs([...now.slice(0, at), gone, ...now.slice(at)]);
  };
}

/** A copy as a new draft. Turning a quotation into an invoice also notes that it was accepted. */
export function duplicateDocument(id: string, asType?: DocumentType): InvoiceDocument | null {
  const docs = getDocuments();
  const source = docs.find((d) => d.id === id);
  if (!source) return null;
  const type = asType ?? source.type;
  const copy = copyDocument(source, { type, number: nextDocumentNumber(type, docs), today: todayIso(), profile: startingProfile() });
  const won = source.type === "quote" && type === "invoice" && (source.status === "draft" || source.status === "sent");
  const rest = won ? docs.map((d) => (d.id === id ? { ...d, status: "accepted" as const, updatedAt: new Date().toISOString() } : d)) : docs;
  commitDocs([copy, ...rest]);
  return copy;
}

/** The same document a month later, as a new draft. */
export function repeatNextMonth(id: string, lang: string): InvoiceDocument | null {
  const docs = getDocuments();
  const source = docs.find((d) => d.id === id);
  if (!source) return null;
  const copy = repeatDocument(source, nextDocumentNumber(source.type, docs), source.language || lang);
  commitDocs([copy, ...docs]);
  return copy;
}

/** Changes the status and returns what undoes it. A status that has been changed again since then stays. */
export function setDocumentStatus(id: string, status: DocumentStatus): () => void {
  const before = getDocument(id);
  if (!before) return () => undefined;
  const after = withStatus(before, status, todayIso());
  saveDocument(after);
  return () => {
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
  const next = [...getDocuments()];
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
  if (fresh.length || replaced.size) commitDocs([...fresh, ...next]);
  const undo = () => {
    // What somebody has done since then stays: only documents that are still as they came from the file go back.
    const added = new Set(fresh.map(version));
    commitDocs(getDocuments().filter((doc) => !added.has(version(doc))).map((doc) => replaced.get(version(doc)) ?? doc));
  };
  return { added: fresh.length, updated: replaced.size, known, undo };
}

export function newDocument(type: DocumentType): InvoiceDocument {
  return createDocument(type, startingProfile(), getDocuments());
}

/* ------------------------------------------------------------------ */
/* Defaults for new documents                                          */
/* ------------------------------------------------------------------ */

function readProfile(): { saved: boolean; profile: Profile } {
  if (profileCache === null) {
    const raw = read(PROFILE_KEY);
    const profile = raw ? normalizeProfile(raw) : defaultProfile();
    if (raw) restoreMarkers(profile, read(PROFILE_KEY + ".builtins"));
    profileCache = { saved: Boolean(raw), profile };
  }
  return profileCache;
}

/** What the visitor saved as defaults, or null. */
export function savedProfile(): Profile | null {
  if (typeof window === "undefined") return null;
  const { saved, profile } = readProfile();
  return saved ? profile : null;
}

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
  if (typeof window === "undefined") return defaultProfile();
  const { saved, profile } = readProfile();
  if (saved) return profile;
  const last = getDocuments().find((doc) => doc.business.name.trim() && doc.business.name !== SAMPLE_BUSINESS);
  return last ? profileOf(last, profile) : profile;
}

export function saveProfile(profile: Profile) {
  write(PROFILE_KEY, profile);
  saveMarkers(PROFILE_KEY, markers(profile));
  profileCache = { saved: true, profile };
  emit();
}

/** Takes back defaults that have just been saved. Newer ones stay. */
export function dropProfile(profile: Profile) {
  if (savedProfile() !== profile) return;
  window.localStorage.removeItem(PROFILE_KEY);
  window.localStorage.removeItem(PROFILE_KEY + ".builtins");
  profileCache = null;
  emit();
}

export function saveProfileFromDocument(doc: InvoiceDocument) {
  saveProfile(profileOf(doc, startingProfile()));
}

/* ------------------------------------------------------------------ */
/* Backups and clearing                                                */
/* ------------------------------------------------------------------ */

function getBackupState(): BackupState {
  if (typeof window === "undefined") return NO_BACKUP;
  if (backupCache === null) {
    const raw = read(BACKUP_KEY);
    const { at, quietUntil } = raw && typeof raw === "object" ? (raw as Partial<BackupState>) : {};
    backupCache = { at: typeof at === "string" ? at : "", quietUntil: typeof quietUntil === "string" ? quietUntil : "" };
  }
  return backupCache;
}

function setBackupState(state: BackupState) {
  try {
    write(BACKUP_KEY, state);
  } catch {
    // Only the reminder is lost, never a document.
  }
  backupCache = state;
  emit();
}
export const noteBackup = (): void => setBackupState({ at: new Date().toISOString(), quietUntil: "" });
export const remindOfBackupLater = (): void => setBackupState({ ...getBackupState(), quietUntil: quietFor(new Date()) });

export function clearAllData() {
  try {
    for (const key of KEYS) {
      window.localStorage.removeItem(key);
      window.localStorage.removeItem(key + ".builtins");
    }
  } catch {
    // Without storage there is nothing to delete either.
  }
  docsCache = null;
  profileCache = null;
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
