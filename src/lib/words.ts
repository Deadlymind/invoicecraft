import { locale, normalizeKey, plural as pluralNow, t as tNow } from "@/i18n";

/**
 * The words of one language. The app speaks one language at a time (see `@/i18n`), but a document may
 * be written in another: a workshop in Lisbon bills a hotel in Lyon in French.
 */
export interface Words {
  lang: string;
  t: (key: string, values?: Record<string, string | number>) => string;
  plural: (count: number, one: string, other: string, values?: Record<string, string | number>) => string;
}

type Dictionary = Record<string, string>;
type Values = Record<string, string | number>;

const fill = (text: string, values?: Values): string =>
  values ? text.replace(/\{([a-zA-Z_0-9]+)\}/g, (token, name: string) => (Object.hasOwn(values, name) ? String(values[name]) : token)) : text;

/** A translation can hold several forms: "{count} Dokumente||one={count} Dokument". */
function form(value: string, category: string): string {
  const [base, ...forms] = value.split(/\|\|(?=(?:zero|one|two|few|many|other)=)/);
  return forms.find((entry) => entry.startsWith(`${category}=`))?.slice(category.length + 1) || base;
}

export function wordsFrom(lang: string, dictionary: Dictionary): Words {
  const words: Dictionary = Object.assign(Object.create(null), dictionary);
  const rules = new Intl.PluralRules(lang);
  return {
    lang,
    t: (key, values) => {
      const found = words[normalizeKey(key)];
      return fill(found ? form(found, "other") : key, values);
    },
    plural: (count, one, other, values) => {
      const category = rules.select(count);
      const found = words[normalizeKey(category === "one" ? one : other)];
      return fill(found ? form(found, category) : Math.abs(count) === 1 ? one : other, { ...values, count });
    },
  };
}

export const english: Words = wordsFrom("en", {});
const loaded = new Map<string, Words>([["en", english]]);

let current: Words = english;
/** The words of the language the app shows right now. The same object as long as the language stays. */
export function appWords(): Words {
  const lang = locale();
  if (lang === "en") return english;
  if (current.lang !== lang) current = { lang, t: tNow, plural: pluralNow };
  return current;
}

const listeners = new Set<() => void>();
/** Tells when the words of another language have arrived. */
export function onWords(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The words of a language if they are at hand, without waiting. An empty code means the language of the app. */
export function wordsAtHand(lang: string): Words | undefined {
  return !lang || lang === locale() ? appWords() : loaded.get(lang);
}

/** The classic design has a file of the same name, so the address says whose is meant. */
async function fetchWords(lang: string): Promise<Words> {
  const response = await fetch(`/locales/${encodeURIComponent(lang)}.json?look=new`, { credentials: "omit" });
  if (!response.ok) throw new Error("The words of this language could not be loaded.");
  const words = wordsFrom(lang, (await response.json()) as Dictionary);
  loaded.set(lang, words);
  for (const listener of listeners) listener();
  return words;
}

const coming = new Map<string, Promise<Words>>();
/** Fetches the words of a language once, however many parts of the page ask for them. After a failure the next one tries again. */
export async function loadWords(lang: string): Promise<Words> {
  const ready = wordsAtHand(lang) ?? coming.get(lang);
  if (ready) return ready;
  const asked = fetchWords(lang).finally(() => coming.delete(lang));
  coming.set(lang, asked);
  return asked;
}

export const isRtl = (lang: string): boolean => lang === "ar" || lang === "ur";
