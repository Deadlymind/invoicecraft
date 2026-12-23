import type { InvoiceDocument, Profile } from "./types";
import type { Words } from "./words";

// Only texts written by InvoiceCraft may follow the language of the document.
// Object spreads preserve symbols. JSON exports never include them.
const source = Symbol("built-in fields");
type Marked = { [source]?: string[] };
type RecordSet = InvoiceDocument | Profile;

function fields(value: object): string[] {
  return (value as Marked)[source] ?? [];
}

export function isBuiltIn(value: object, field: string): boolean {
  return fields(value).includes(field);
}

export function builtIn<T extends object>(value: T, ...keys: (keyof T & string)[]): T {
  return { ...value, [source]: keys };
}

export function editFields<T extends object>(value: T, patch: Partial<T>): T {
  return { ...value, ...patch, [source]: fields(value).filter((k) => !Object.hasOwn(patch, k)) };
}

/** Takes fields over from another version of the same thing, together with who wrote them. */
export function takeFields<T extends object>(value: T, from: T, keys: readonly string[]): T {
  const taken = Object.fromEntries(keys.map((key) => [key, from[key as keyof T]]));
  const own = fields(value).filter((key) => !keys.includes(key));
  return { ...value, ...taken, [source]: [...own, ...fields(from).filter((key) => keys.includes(key))] };
}

export function inheritText<T extends RecordSet>(target: T, notes: RecordSet, terms?: RecordSet): T {
  const keys: ("notes" | "terms")[] = [];
  if (fields(notes).includes("notes")) keys.push("notes");
  if (!terms || fields(terms).includes("terms")) keys.push("terms");
  return builtIn(target, ...keys);
}

export function markSample(doc: InvoiceDocument): InvoiceDocument {
  return {
    ...builtIn(doc, "subject", "notes", "terms"),
    business: builtIn(doc.business, "address", "taxId"),
    client: builtIn(doc.client, "contactName", "address"),
    payment: builtIn(doc.payment, "instructions"),
    taxes: doc.taxes.map((tax) => builtIn(tax, "name")),
    items: doc.items.map((item) => builtIn(item, "description", "details", "unit")),
  };
}

function display<T extends object>(value: T, t: Words["t"]): T {
  const keys = fields(value);
  if (!keys.length) return value;
  const result = { ...value };
  for (const key of keys) {
    const field = key as keyof T;
    const original = value[field];
    if (typeof original === "string") {
      result[field] = original.split("\n").map((line) => t(line)).join("\n") as T[keyof T];
    }
  }
  return result;
}

export function localizedProfile<T extends RecordSet>(value: T, { lang, t }: Words): T {
  if (lang === "en") return value;
  return { ...display(value, t), business: display(value.business, t), payment: display(value.payment, t), taxes: value.taxes.map((tax) => display(tax, t)) };
}

// Produce a presentation copy for display and export. Autosave keeps the original.
export function localizedDocument(doc: InvoiceDocument, words: Words): InvoiceDocument {
  if (words.lang === "en") return doc;
  return { ...localizedProfile(doc, words), client: display(doc.client, words.t), items: doc.items.map((item) => display(item, words.t)) };
}

// Keep provenance separate from the v1 document/profile schemas. Store only
// field names, never a second copy of invoice contents. Old files and imports
// without explicit provenance are always treated as user-authored.
function parts(value: RecordSet): object[] {
  return [value, value.business, value.payment, ...value.taxes, ...("client" in value ? [value.client, ...value.items] : [])];
}

export function markers(value: RecordSet) {
  return parts(value).map(fields);
}

export function restoreMarkers(value: RecordSet, saved: unknown) {
  if (!Array.isArray(saved)) return;
  const objects = parts(value);
  if (objects.length !== saved.length) return;
  objects.forEach((obj, i) => {
    const keys: unknown = saved[i];
    if (Array.isArray(keys)) {
      (obj as Marked)[source] = keys.filter((key) => typeof key === "string" && Object.hasOwn(obj, key));
    }
  });
}
