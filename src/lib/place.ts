/** A value in the storage of this browser. Other tabs write there too, and so does the classic design of this app. */

/** Something could not be stored. `advice` says what to do about it. */
export class StorageError extends Error {
  readonly advice: string;
  constructor(message: string, advice = "") {
    super(message);
    this.advice = advice;
  }
}

/** The text under a name, or null when there is none or the browser forbids storage altogether. */
export function textAt(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** What a stored text says, or null when it cannot be read. */
export function valueOf(text: string | null): unknown {
  try {
    return JSON.parse(text ?? "null");
  } catch {
    return null;
  }
}

/** Stores a value and returns the text it was stored as. */
export function put(key: string, value: unknown): string {
  const text = JSON.stringify(value);
  try {
    window.localStorage.setItem(key, text);
  } catch (error) {
    const full = error instanceof DOMException && (error.name === "QuotaExceededError" || error.name === "NS_ERROR_DOM_QUOTA_REACHED");
    if (full) throw new StorageError("Browser storage is full. Try removing old documents or using a smaller logo.");
    throw new StorageError("Could not save to browser storage.", "Download your document before you close this page, or allow this site to store data in the settings of your browser.");
  }
  return text;
}

interface Shape<T> {
  /** The name the classic design uses for the same thing. */
  classic: string;
  /** `before` is what this tab knew until now. */
  read: (stored: unknown, before: T | undefined) => T;
  pack: (value: T) => unknown;
  /** Adds what the classic design has saved since the last time. The very same value when there is nothing new. */
  takeOver: (value: T, classic: string) => T;
}

export interface Place<T> {
  get: () => T;
  /** Reads again what somebody else has written since. True when that changed something. Nothing happens before the first `get`. */
  look: () => boolean;
  set: (value: T) => void;
  /** Keeps a value in the memory of this tab, because the browser did not take it. */
  hold: (value: T) => void;
  clear: () => void;
}

export function place<T>(key: string, { classic, read, pack, takeOver }: Shape<T>): Place<T> {
  let now: { value: T; text: string | null; classic: string | null } | undefined;
  const refresh = (): boolean => {
    const text = textAt(key);
    const other = textAt(classic);
    if (now && now.text === text && now.classic === other) return false;
    const before = now?.value;
    const own = now && now.text === text ? now.value : read(valueOf(text), before);
    const value = other === null ? own : takeOver(own, other);
    now = { value, text, classic: other };
    if (value !== own) {
      try {
        now.text = put(key, pack(value));
      } catch {
        // It is still in the classic design, and comes again with the next visit.
      }
    }
    return value !== before;
  };
  const get = (): T => {
    if (!now) refresh();
    return (now as NonNullable<typeof now>).value;
  };
  return {
    get,
    look: () => now !== undefined && refresh(),
    set: (value) => {
      get();
      now = { value, text: put(key, pack(value)), classic: now?.classic ?? null };
    },
    hold: (value) => {
      get();
      now = { value, text: now?.text ?? null, classic: now?.classic ?? null };
    },
    clear: () => {
      for (const name of [key, classic, `${classic}.builtins`]) window.localStorage.removeItem(name);
      now = undefined;
    },
  };
}
