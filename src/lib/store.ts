"use client";

import { inheritText, isBuiltIn, markers, restoreMarkers } from "./builtins";
import { useSyncExternalStore } from "react";
import { addDaysIso, daysBetween, todayIso } from "./dates";
import { QUOTE_TERMS, createDocument, defaultProfile, nextDocumentNumber, normalizeDocument, normalizeProfile } from "./defaults";
import { newId } from "./ids";
import type { DocumentType, InvoiceDocument, Profile } from "./types";

/**
 * Everything lives in localStorage — nothing ever leaves the browser.
 * A tiny external store keeps React components in sync (and syncs across tabs).
 */
const DOCS_KEY = "invoicecraft.documents.v1";
const PROFILE_KEY = "invoicecraft.profile.v1";

const EMPTY: InvoiceDocument[] = [];
let docsCache: InvoiceDocument[] | null = null;
let profileCache: Profile | null = null;
const listeners = new Set<() => void>();

export class StorageError extends Error {}

function emit() {
  for (const l of listeners) l();
}

function safeParse(raw: string | null): unknown {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function readDocs(): InvoiceDocument[] {
  if (typeof window === "undefined") return EMPTY;
  const parsed = safeParse(window.localStorage.getItem(DOCS_KEY));
  if (!Array.isArray(parsed)) return [];
  const docs = parsed.map(normalizeDocument).filter((d): d is InvoiceDocument => d !== null);
  const saved = safeParse(window.localStorage.getItem(DOCS_KEY + ".builtins"));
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
    const quota =
      err instanceof DOMException && (err.name === "QuotaExceededError" || err.name === "NS_ERROR_DOM_QUOTA_REACHED");
    throw new StorageError(
      quota
        ? "Browser storage is full. Try removing old documents or using a smaller logo."
        : "Could not save to browser storage.",
    );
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

function subscribe(listener: () => void) {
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
    if (e.key === DOCS_KEY || e.key === PROFILE_KEY || e.key === null) emit();
  });
}

export function getDocuments(): InvoiceDocument[] {
  if (typeof window === "undefined") return EMPTY;
  if (docsCache === null) docsCache = readDocs();
  return docsCache;
}

export function getDocument(id: string): InvoiceDocument | undefined {
  return getDocuments().find((d) => d.id === id);
}

function commitDocs(next: InvoiceDocument[]) {
  write(DOCS_KEY, next);
  saveMarkers(DOCS_KEY, next.map((doc) => ({ id: doc.id, updatedAt: doc.updatedAt, fields: markers(doc) })));
  docsCache = next;
  emit();
}

export function saveDocument(doc: InvoiceDocument): InvoiceDocument {
  const saved = { ...doc, updatedAt: new Date().toISOString() };
  const docs = getDocuments();
  const idx = docs.findIndex((d) => d.id === doc.id);
  const next = idx === -1 ? [saved, ...docs] : docs.map((d, i) => (i === idx ? saved : d));
  commitDocs(next);
  return saved;
}

export function deleteDocument(id: string) {
  commitDocs(getDocuments().filter((d) => d.id !== id));
}

export function duplicateDocument(id: string, asType?: DocumentType): InvoiceDocument | null {
  const docs = getDocuments();
  const src = docs.find((d) => d.id === id);
  if (!src) return null;
  const type = asType ?? src.type;
  const now = new Date().toISOString();
  const converted = type !== src.type;
  const resetTerms = converted && src.type === "quote" && src.terms === QUOTE_TERMS && isBuiltIn(src, "terms");
  // A copy is a new, unpaid document dated today; the due date keeps the same distance from the issue date.
  const today = todayIso();
  const span = converted ? null : daysBetween(src.issueDate, src.dueDate);
  const copy: InvoiceDocument = {
    ...structuredClone(src),
    id: newId(),
    type,
    status: "draft",
    number: nextDocumentNumber(type, docs),
    reference: asType && asType !== src.type ? src.number : src.reference,
    issueDate: today,
    dueDate: !converted && !src.dueDate ? "" : addDaysIso(today, span !== null && span >= 0 ? span : type === "quote" ? 30 : 14),
    amountPaid: "",
    terms: resetTerms ? getProfile().terms : src.terms,
    createdAt: now,
    updatedAt: now,
  };
  restoreMarkers(copy, markers(src));
  if (resetTerms) Object.assign(copy, inheritText(copy, src, getProfile()));
  copy.items = copy.items.map((it) => ({ ...it, id: newId() }));
  commitDocs([copy, ...docs]);
  return copy;
}

/** Imports documents; ids that already exist are re-issued so nothing is overwritten. */
export function importDocuments(incoming: InvoiceDocument[]): number {
  const docs = getDocuments();
  const ids = new Set(docs.map((d) => d.id));
  // Also two documents with the same id inside one file: each keeps or gets an id of its own.
  const fresh = incoming.map((d) => {
    const doc = ids.has(d.id) ? { ...d, id: newId() } : d;
    ids.add(doc.id);
    return doc;
  });
  commitDocs([...fresh, ...docs]);
  return fresh.length;
}

export function newDocument(type: DocumentType): InvoiceDocument {
  return createDocument(type, getProfile(), getDocuments());
}

export function getProfile(): Profile {
  if (typeof window === "undefined") return defaultProfile();
  if (profileCache === null) {
    const raw = safeParse(window.localStorage.getItem(PROFILE_KEY));
    profileCache = raw ? normalizeProfile(raw) : defaultProfile();
    if (raw) restoreMarkers(profileCache, safeParse(window.localStorage.getItem(PROFILE_KEY + ".builtins")));
  }
  return profileCache;
}

export function saveProfileFromDocument(doc: InvoiceDocument) {
  const profile = inheritText<Profile>({
    business: { ...doc.business },
    payment: { ...doc.payment },
    currency: { ...doc.currency },
    taxes: doc.taxes.map((t) => ({ ...t })),
    notes: doc.notes,
    // A quote's terms ("valid until…") must not become the default terms of every new invoice.
    terms: doc.type === "quote" ? getProfile().terms : doc.terms,
    template: doc.template,
    accentColor: doc.accentColor,
    options: { ...doc.options },
  }, doc, doc.type === "quote" ? getProfile() : doc);
  write(PROFILE_KEY, profile);
  saveMarkers(PROFILE_KEY, markers(profile));
  profileCache = profile;
  emit();
}

export function clearAllData() {
  window.localStorage.removeItem(DOCS_KEY);
  window.localStorage.removeItem(PROFILE_KEY);
  window.localStorage.removeItem(DOCS_KEY + ".builtins");
  window.localStorage.removeItem(PROFILE_KEY + ".builtins");
  docsCache = null;
  profileCache = null;
  emit();
}

export function useDocuments(): InvoiceDocument[] {
  return useSyncExternalStore(subscribe, getDocuments, () => EMPTY);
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
