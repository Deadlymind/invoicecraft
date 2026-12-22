// The rules for keeping work in progress, without React and without a browser,
// so that they can be tested. draft.ts connects them to a page.
//
// - A change is written after a short pause, and after five seconds at the latest.
// - A page that goes away writes what is still waiting. One without changes writes nothing.
// - The same app may be open in two tabs with different work. The later one counts, and
//   the other one is put aside instead of being overwritten. The next visit offers it.

export type Kept<T> = { version: number; at: number; value: T };

export type Shelf = {
  read: (key: string) => Promise<unknown>;
  /** Writes all entries, or none. It has to begin before it returns: the page may be closing. */
  write: (entries: readonly (readonly [key: string, value: unknown])[]) => Promise<unknown>;
  /** Moves what is stored under `key` to `aside`, then writes `value` under `key`. */
  replace: (key: string, value: unknown, aside: string) => Promise<unknown>;
  remove: (keys: readonly string[]) => Promise<unknown>;
};

export type News = { savedAt?: number | null; pending?: boolean; refused?: boolean };

export const asideOf = (name: string): string => `${name}~other`;
const longest = 5_000;
/** Changes this soon after opening come from the app itself, not from a person. */
const settling = 1_000;
const asideFor = 14 * 86_400_000;

type Options = {
  name: string;
  version: number;
  wait: number;
  shelf: Shelf;
  /** What the page shows: when it was saved, whether a change waits, whether storing works. */
  tell: (news: News) => void;
  /** Lets other tabs know that a person changed this draft here. */
  announce?: (name: string) => void;
  now?: () => number;
};

export class Keeper<T> {
  private value: T | null = null;
  /** When the oldest change was made that is not written yet. */
  private since: number | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private openedAt = Number.POSITIVE_INFINITY;
  /** Another tab has saved its own changes since this one last did. */
  private theirs = false;
  private readonly now: () => number;

  constructor(private readonly options: Options) {
    this.now = options.now ?? Date.now;
  }

  /** What was kept: the newest version, and the one of another tab if there was one. */
  async open(): Promise<{ newest?: Kept<T>; other?: Kept<T> }> {
    const { name, version, shelf } = this.options;
    const fitting = (one: unknown) => (one && (one as Kept<T>).version === version ? (one as Kept<T>) : undefined);
    try {
      const [first, second] = await Promise.all([shelf.read(name), shelf.read(asideOf(name))]);
      let newest = fitting(first);
      let other = fitting(second);
      if (other && this.now() - other.at > asideFor) {
        other = undefined;
        await shelf.remove([asideOf(name)]);
      }
      if (other && (!newest || other.at > newest.at)) {
        [newest, other] = [other, newest];
        if (other) await shelf.write([[name, newest], [asideOf(name), other]]);
        else await shelf.replace(asideOf(name), undefined, name).then(() => shelf.remove([asideOf(name)]));
      }
      return { newest, other };
    } finally {
      this.openedAt = this.now();
    }
  }

  /** The newest value, or null when there is nothing worth keeping. */
  change(value: T | null): void {
    clearTimeout(this.timer);
    this.value = value;
    if (value === null) {
      if (this.since !== null) this.options.tell({ pending: false });
      this.since = null;
      return;
    }
    const now = this.now();
    if (this.since === null) {
      this.since = now;
      if (this.byHand()) this.options.tell({ pending: true });
    }
    this.timer = setTimeout(() => void this.write(), Math.max(0, Math.min(this.options.wait, this.since + longest - now)));
  }

  /** Another tab has saved this draft. */
  heard(name: string): void {
    if (name === this.options.name) this.theirs = true;
  }

  async write(): Promise<void> {
    const saved = this.take();
    if (!saved) return;
    const { name, shelf, tell, announce } = this.options;
    const { theirs } = this;
    this.theirs = false;
    try {
      await (theirs ? shelf.replace(name, saved.kept, asideOf(name)) : shelf.write([[name, saved.kept]]));
      if (saved.byHand) announce?.(name);
      tell({ savedAt: saved.kept.at, pending: this.since !== null });
    } catch {
      tell({ refused: true, pending: false });
    }
  }

  /** The page goes away or to the back. There is no time to look at what is stored. */
  leave(): void {
    const saved = this.take();
    if (!saved) return;
    const { name, shelf, tell, announce } = this.options;
    shelf.write([[this.theirs ? asideOf(name) : name, saved.kept]]).then(
      () => tell({ savedAt: saved.kept.at, pending: this.since !== null }),
      () => tell({ refused: true, pending: false }),
    );
    if (saved.byHand && !this.theirs) announce?.(name);
  }

  async forget(): Promise<void> {
    clearTimeout(this.timer);
    this.since = null;
    this.theirs = false;
    await this.options.shelf.remove([this.options.name, asideOf(this.options.name)]).catch(() => undefined);
    this.options.tell({ savedAt: null, pending: false });
  }

  private byHand = (): boolean => (this.since ?? 0) > this.openedAt + settling;

  /** The change that waits, ready to be written. */
  private take(): { kept: Kept<T>; byHand: boolean } | undefined {
    clearTimeout(this.timer);
    if (this.value === null || this.since === null) return undefined;
    const byHand = this.byHand();
    this.since = null;
    return { kept: { version: this.options.version, at: this.now(), value: this.value }, byHand };
  }
}
