import { inDigitsOf, toLatin } from "./digits";

/**
 * What the next document is called. Everybody numbers in a way of their own, so the numbers so far are read as words
 * and groups of digits. A group that keeps saying the year, the month or the day of its document, as in "0042/26" or
 * "2026-12-007", follows the date of the new one. Of the others the last one that differs from number to number counts.
 */

export interface Numbered {
  number: string;
  /** YYYY-MM-DD, or empty. */
  issueDate?: string;
}

interface Day {
  y: string;
  m: string;
  d: string;
}
const dayOf = (iso: string): Day => ({ y: iso.slice(0, 4), m: iso.slice(5, 7), d: iso.slice(8, 10) });

/** The ways to write a day, a month or a year into one group. Those that say most come first. */
const STAMPS = ["yyyymmdd", "ddmmyyyy", "yymmdd", "ddmmyy", "yyyymm", "mmyyyy", "yymm", "mmyy", "yyyy", "yy"] as const;
/** Those that stand right in front of the count, as in 20261222001, and how many digits they leave for it at least. */
const JOINED = [["yyyymmdd", 1], ["yyyymm", 3], ["yymmdd", 1], ["yymm", 3], ["yyyy", 2]] as const;
type Stamp = (typeof STAMPS)[number] | "mm" | "dd";
/** What a group stands for: a stamp, the count or another part that stays (""), or a year that does not follow the calendar. */
type Role = Stamp | "" | "fixed";

const write = (stamp: Stamp, { y, m, d }: Day): string => stamp.replace("yyyy", y).replace("yy", y.slice(2)).replace("mm", m).replace("dd", d);

/** Whether a group says the same about this day as the stamp would. */
function says(group: string, stamp: Stamp, day: Day): boolean {
  if (stamp === "mm" || stamp === "dd") return group.length <= 2 && Number(group) === Number(stamp === "mm" ? day.m : day.d);
  if (group === write(stamp, day)) return true;
  // Around New Year the number is often a few days ahead of the date, or behind it.
  const other = day.m === "12" ? 1 : Number(day.m) <= 2 ? -1 : 0;
  return other !== 0 && /^y+$/.test(stamp) && group === write(stamp, { ...day, y: String(Number(day.y) + other) });
}

/** The year, the month or the day that is written in a group, or nothing. */
function part(group: string, role: Role, letter: "y" | "m" | "d"): string {
  const from = role === "fixed" ? -1 : role.indexOf(letter);
  if (from < 0) return "";
  const text = group.padStart(role.length, "0").slice(from, role.lastIndexOf(letter) + 1);
  return letter === "y" ? text.padStart(4, "20") : text;
}

interface Form {
  number: string;
  /** What stands before, between and behind the groups. */
  words: string[];
  groups: string[];
  day: Day;
}
function formOf({ number, issueDate }: Numbered, date: string): Form {
  const parts = toLatin(number.trim()).split(/(\d+)/);
  return { number, words: parts.filter((_, i) => i % 2 === 0), groups: parts.filter((_, i) => i % 2 === 1), day: dayOf(issueDate || date) };
}
const behind = ({ words }: Form): string => words[words.length - 1];
/** The same way of numbering. What stands behind the last group, as in 0042a, does not matter. */
const alike = (a: Form, b: Form): boolean => a.groups.length === b.groups.length && a.groups.every((_, i) => a.words[i] === b.words[i]);
/** The newest numbers decide together what a group means. */
const most = (series: readonly Form[], test: (one: Form) => boolean): boolean => {
  const recent = series.slice(0, 5);
  return recent.filter(test).length * 2 > recent.length;
};

function rolesOf(series: readonly Form[]): Role[] {
  const [{ words, groups, day }] = series;
  const last = groups.length - 1;
  const roles: Role[] = groups.map(() => "");
  const take = (i: number, stamp: Stamp): boolean => {
    // One group at least has to count.
    const free = roles.filter((role) => role === "").length > 1 && roles[i] === "";
    if (!free || !most(series, (one) => says(one.groups[i], stamp, one.day))) return false;
    roles[i] = stamp;
    return true;
  };
  // 2026-27/046 is a year that begins in the middle of another one. When it ends is not known here, so it stays.
  const pair = groups.findIndex((group, i) => {
    const year = group.length === 2 ? `20${group}` : group;
    return i < last && /^[-/]$/.test(words[i + 1]) && groups[i + 1] === String((Number(year) + 1) % 100).padStart(2, "0") && says(year, "yyyy", day);
  });
  if (pair >= 0 && last > 1) {
    roles[pair] = roles[pair + 1] = "fixed";
    return roles;
  }
  // At the very end 26 is the year after a slash, after a longer count, or when several numbers say so. In A7-26 it counts.
  const isYear = (i: number) => i < last || series.length > 1 || words[i].includes("/") || !/\p{L}$/u.test(words[i - 1] ?? "") || groups[i - 1].length > 2;
  let year = -1;
  for (const stamp of STAMPS) {
    for (let i = last; i >= 0 && year < 0; i -= 1) if ((stamp.length > 2 || isYear(i)) && take(i, stamp)) year = i;
  }
  if (year < 0 || roles[year].includes("m")) return roles;
  // The month stands beside the year. Behind the year the last group counts: 2026-12 is the twelfth of 2026.
  const month = [year - 1, year + 1].find((i) => i >= 0 && i <= last && (i < year || i < last) && !/\p{L}$/u.test(words[i]) && take(i, "mm"));
  if (month !== undefined && groups[2 * month - year] !== undefined) take(2 * month - year, "dd");
  return roles;
}

const largest = (counts: readonly bigint[]): bigint => counts.reduce((a, b) => (b > a ? b : a));
const smallest = (counts: readonly bigint[]): bigint => counts.reduce((a, b) => (b < a ? b : a));

/**
 * The number for a document of the given date. `existing` are those of the same kind, newest first. The newest shows
 * how to go on. For a copy that is the one it was made from, unless its way of numbering has been given up since then.
 */
export function nextNumber(existing: readonly Numbered[], prefix: string, date: string, like?: Numbered): string {
  const all = existing.map((one) => formOf(one, date)).filter(({ groups }) => groups.length > 0);
  if (!all.length) return `${prefix}0001`;
  const source = like && all.find((one) => one.number === like.number);
  const current = source && all.findIndex((one) => alike(one, source)) <= all.findLastIndex((one) => alike(one, all[0]));
  const model = current ? source : all[0];
  let series = [model, ...all.filter((one) => one !== model && alike(one, model))];

  // One long group may hold a date and the count.
  const joined = model.groups.length === 1 && JOINED.find(([stamp, rest]) => most(series, ({ groups: [group], day }) => group.length >= stamp.length + rest && says(group.slice(0, stamp.length), stamp, day)));
  if (joined) {
    const [{ length }, rest] = joined;
    series = series
      .filter(({ groups: [group] }) => group.length >= length + rest)
      .map((one) => ({ ...one, words: [one.words[0], "", behind(one)], groups: [one.groups[0].slice(0, length), one.groups[0].slice(length)] }));
  }

  const roles = rolesOf(series);
  const [first] = series;
  // In 124/1/1 after 123/1/1 it is the first group. A single number does not tell, so there it is the last one.
  const free = roles.flatMap((role, i) => (role === "" ? [i] : []));
  const counter = free.findLast((i) => series.some((one) => one.groups[i] !== first.groups[i])) ?? free[free.length - 1];
  series = series.filter((one) => one.groups.every((group, i) => i === counter || (roles[i] !== "" && roles[i] !== "fixed") || group === first.groups[i]));

  // The count belongs to a year, a month or a day.
  const letters = ["y", "m", "d"] as const;
  const periodOf = (one: Form) => letters.map((letter) => roles.map((role, i) => part(one.groups[i], role, letter)).join("")).join("");
  const spoken = (day: Day) => letters.map((letter) => (roles.some((role) => role !== "fixed" && role.includes(letter)) ? day[letter] : "")).join("");
  const day = dayOf(date);
  // Somebody who has begun with the numbers of the next year goes on with them.
  const ahead = periodOf(first) > spoken(first.day) && periodOf(first) > spoken(day);
  const period = ahead ? periodOf(first) : spoken(day);
  const counts = new Map<string, bigint[]>();
  for (const one of series) counts.set(periodOf(one), [...(counts.get(periodOf(one)) ?? []), BigInt(one.groups[counter])]);
  const at = (key: string) => counts.get(key) ?? [];
  const periods = [...counts.keys()].sort();
  // Most begin with 1 again in a new year. Those who went on the last time do so this time, too.
  const through = periods.length > 1 && periods.every((key, i) => i === 0 || smallest(at(key)) > largest(at(periods[i - 1])));
  const last = counts.has(period) ? largest(at(period)) : through ? largest(periods.flatMap(at)) : null;

  const written = series.map((one) => one.groups[counter]);
  const padded = Boolean(joined) || written.some((group) => /^0\d/.test(group)) || written.every((group) => group.length > 2);
  const width = last !== null ? (written.find((group) => BigInt(group) === last)?.length ?? 1) : padded ? first.groups[counter].length : 1;
  const end = series.every((one) => behind(one) === behind(first)) ? behind(first) : "";
  const build = (count: bigint): string => {
    const groups = first.groups.map((group, i) => {
      const role = roles[i];
      if (i === counter) return String(count).padStart(width, "0");
      if (role === "" || role === "fixed" || ahead) return group;
      // The third month is 3 for some and 03 for others.
      const short = role.length === 2 && role !== "yy" && series.some((one) => one.groups[i].length === 1);
      return short ? String(Number(write(role, day))) : write(role, day);
    });
    return groups.map((group, i) => first.words[i] + inDigitsOf(existing[0].number, group)).join("") + end;
  };
  const taken = new Set(existing.map(({ number }) => toLatin(number.trim())));
  const one = BigInt(1);
  let count = (last ?? BigInt(0)) + one;
  while (taken.has(toLatin(build(count)))) count += one;
  return build(count);
}
