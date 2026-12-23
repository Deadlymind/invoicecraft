import { addDaysIso, addMonthsIso, parseIsoDate } from "./dates";
import { inDigitsOf, toLatin } from "./digits";

/**
 * Moves the months in the texts of an invoice that is repeated a month later: "November 2026" becomes
 * "December 2026", and "01.11.–30.11.2026" becomes "01.12.–31.12.2026". Only the months around the date of the
 * invoice move. A single day, such as "Order of 12 November 2026", is something that has happened and stays.
 */

const two = (n: number) => String(n).padStart(2, "0");
const lastDay = (first: string) => addDaysIso(addMonthsIso(first, 1), -1).slice(8);
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** A dash, or a short word such as "to", "bis", "au" and "до". */
const TO = "\\s*(?:[-\\u2013\\u2014]|\\p{L}{1,3})\\s*";
const DIGIT = "[\\d\\u0660-\\u0669\\u06f0-\\u06f9\\u0966-\\u096f\\u09e6-\\u09ef]";
/** A year behind a month, and what may stand between the two. */
const YEAR = `(?:([\\s.,/]*(?:(?:de|del|năm)\\s+)?)(${DIGIT}{4})(?!${DIGIT}))?`;
const NUMBER_ENDS = "(?![\\p{L}\\p{N}]|[./-]\\d)";
/** Months that are also a first name or another word. Without a year they only count where something ends. */
const DOUBTFUL = /^(march|april|may|june|august|mars|avril|mai|ocak|ekim)$/i;

/** What a month is called: in full, inside of a date, and short. */
function namesOf(first: string, lang: string): string[] {
  const parts = (month: "long" | "short", day?: "numeric") =>
    new Intl.DateTimeFormat(lang, { month, day, timeZone: "UTC", calendar: "gregory", numberingSystem: "latn" }).formatToParts(new Date(`${first}T12:00:00Z`));
  const whole = (month: "long" | "short") => parts(month).map(({ value }) => value).join("");
  const inside = (month: "long" | "short") => parts(month, "numeric").find(({ type }) => type === "month")?.value ?? "";
  return [whole("long"), inside("long"), whole("short"), inside("short")];
}

/** Names stand alone, except in scripts that write without spaces. */
function alone(name: string): string {
  const before = /^\d/.test(name) ? "(?<!\\d)" : "(?<![\\p{L}\\p{M}])";
  const after = /\d$/.test(name) ? "(?!\\d)" : /[月월]$/.test(name) ? "" : "(?![\\p{L}\\p{M}])";
  return before + escape(name) + after;
}

type Rule = [pattern: RegExp, by: (...found: string[]) => string | null];

/** For all texts of one invoice, by the day it was issued and the language it is written in. */
export function monthMover(issued: string, lang: string): (text: string) => string {
  if (!parseIsoDate(issued)) return (text) => text;
  const months = [-1, 0, 1].map((by) => addMonthsIso(`${issued.slice(0, 7)}-01`, by));

  /** From what a month is called to the month itself and what the next one is called. */
  const known = new Map<string, { first: string; next: string; long: boolean }>();
  for (const language of new Set([lang || "en", "en"])) {
    for (const first of months) {
      const next = namesOf(addMonthsIso(first, 1), language);
      namesOf(first, language).forEach((name, i) => {
        if (/\D/.test(name) && !known.has(name)) known.set(name, { first, next: next[i], long: i < 2 });
      });
    }
  }
  const NAME = `(${[...known.keys()].sort((a, b) => b.length - a.length).map(alone).join("|")})`;
  const monthOf = (name: string) => known.get(name) ?? { first: "", next: name, long: false };

  /** A name with what belongs to it, one month on. Null when its year, or the last day in front of it, is another one. */
  const named = (name: string, of: string, year: string, day = ""): { name: string; year: string; day: string } | null => {
    const { first, next } = monthOf(name);
    const later = addMonthsIso(first, 1);
    if ((year && toLatin(year) !== first.slice(0, 4)) || (day && day !== lastDay(first))) return null;
    return { name: next, year: year && of + inDigitsOf(year, later.slice(0, 4)), day: day && lastDay(later) };
  };
  /** From one day to the last one before the same day of the next month. */
  const range = (start: string, end: string): [string, string] | null => {
    if (!parseIsoDate(start) || addDaysIso(addMonthsIso(start, 1), -1) !== end || !months.includes(`${start.slice(0, 7)}-01`)) return null;
    const next = addMonthsIso(start, 1);
    return [next, addDaysIso(addMonthsIso(next, 1), -1)];
  };
  const byNumber = new Map(months.map((first) => [first.slice(0, 7), addMonthsIso(first, 1)]));

  const rule = (pattern: string, by: Rule[1]): Rule => [new RegExp(pattern, "gu"), by];
  const rules: Rule[] = [
    rule(`(?<![\\d-])(\\d{4}-\\d\\d-\\d\\d)(${TO})(\\d{4}-\\d\\d-\\d\\d)(?![\\d-])`, (_, start, to, end) => range(start, end)?.join(to) ?? null),
    // 01.11.2026 – 30.11.2026, 1.11.–30.11.2026, 11/01/2026 to 11/30/2026
    rule(`(?<![\\d./-])(\\d{1,2})([./-])(\\d{1,2})(\\2\\d{4}|\\.?)(${TO})(\\d{1,2})\\2(\\d{1,2})\\2(\\d{4})(?!\\d)`, (all, a, mark, b, year, to, c, d, y) => {
      const print = (n: string) => ([a, b, c, d].some((part) => part.length === 1) ? String(Number(n)) : n);
      for (const dayFirst of [true, false]) {
        const iso = (of: string, one: string, other: string) => `${of}-${two(Number(dayFirst ? other : one))}-${two(Number(dayFirst ? one : other))}`;
        const write = (date: string) => (dayFirst ? [date.slice(8), date.slice(5, 7)] : [date.slice(5, 7), date.slice(8)]).map(print).join(mark);
        const end = iso(y, c, d);
        const start = iso(year.slice(1) || y, a, b);
        // 15.12.–14.1.2027 begins in the year before.
        const moved = range(year.length < 2 && start > end ? iso(String(Number(y) - 1), a, b) : start, end);
        if (moved) return `${write(moved[0])}${year.length > 1 ? mark + moved[0].slice(0, 4) : year}${to}${write(moved[1])}${mark}${moved[1].slice(0, 4)}`;
      }
      return all;
    }),
    // 1–30 November 2026, du 1er au 30 novembre, November 1–30, 2026
    rule(`(?<!\\d)(1(?:\\.|st|er)?${TO})(\\d\\d)((?:\\.|st|th)?\\s+(?:de\\s+)?)${NAME}${YEAR}`, (_, start, day, gap, name, of, year) => {
      const next = named(name, of, year, day);
      return next && start + next.day + gap + next.name + next.year;
    }),
    rule(`${NAME}(\\s+1(?:st)?${TO})(\\d\\d)((?:st|th)?)${YEAR}`, (_, name, start, day, th, of, year) => {
      const next = named(name, of, year, day);
      return next && next.name + start + next.day + th + next.year;
    }),
    // Any other number beside a name belongs to a date or to something else, and that stays.
    rule(`\\d{1,2}(?:\\.|st|nd|rd|th|er)?\\s+(?:de\\s+)?${NAME}|${NAME}\\s*(?:${DIGIT}{1,3}|${DIGIT}{5,})(?!${DIGIT})`, (all) => all),
    rule(`(${DIGIT}{4})(年|년\\s*)${NAME}`, (_, year, of, name) => {
      const next = named(name, "", year);
      return next && next.year + of + next.name;
    }),
    ...([[`(?=\\s*(?:$|[\\n,.;:!?)\\u2013-]))`, true], ["", false]] as const).map(([behind, ends]) =>
      rule(NAME + YEAR + behind, (_, name, of, year) => {
        if (!year && (!monthOf(name).long || (!ends && DOUBTFUL.test(name)))) return null;
        const next = named(name, of, year);
        return next && next.name + next.year;
      }),
    ),
    // 11/2026, 11.2026 and 2026-11
    rule(`(?<![\\p{L}\\p{N}./-])(\\d{1,2})([./-])(\\d{4})${NUMBER_ENDS}`, (_, month, mark, year) => {
      const next = byNumber.get(`${year}-${two(Number(month))}`);
      return next ? `${month.length === 1 ? Number(next.slice(5, 7)) : next.slice(5, 7)}${mark}${next.slice(0, 4)}` : null;
    }),
    rule(`(?<![\\p{L}\\p{N}./-])(\\d{4}-\\d\\d)${NUMBER_ENDS}`, (_, month) => byNumber.get(month)?.slice(0, 7) ?? null),
  ];

  return (text) => {
    if (!text.trim()) return text;
    // What has been dealt with waits outside of the text, so that nothing moves twice.
    const done: string[] = [];
    for (const [pattern, by] of rules) {
      text = text.replace(pattern, (...found) => {
        const next = by(...found.map((part) => (typeof part === "string" ? part : "")));
        return next === null ? found[0] : `\ue000${String.fromCharCode(0xe100 + done.push(next) - 1)}`;
      });
    }
    return text.replace(/\ue000(.)/gu, (_, at: string) => done[at.charCodeAt(0) - 0xe100]);
  };
}
