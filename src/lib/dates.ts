import type { DateFormat } from "./types";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export const DATE_FORMATS: { value: DateFormat; label: string }[] = [
  { value: "D MMM YYYY", label: "17 Dec 2026" },
  { value: "MMM D, YYYY", label: "Dec 17, 2026" },
  { value: "DD.MM.YYYY", label: "17.12.2026" },
  { value: "DD/MM/YYYY", label: "17/12/2026" },
  { value: "MM/DD/YYYY", label: "12/17/2026" },
  { value: "YYYY-MM-DD", label: "2026-12-17" },
];

function pad(n: number) {
  return String(n).padStart(2, "0");
}

function toIsoDate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function todayIso(): string {
  return toIsoDate(new Date());
}

export function addDaysIso(iso: string, days: number): string {
  const parsed = parseIsoDate(iso);
  const base = parsed ? new Date(parsed.y, parsed.m - 1, parsed.d) : new Date();
  base.setDate(base.getDate() + days);
  return toIsoDate(base);
}

const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/** The same day some months later. The 31st becomes the last day of a shorter month. */
export function addMonthsIso(iso: string, months: number): string {
  const parsed = parseIsoDate(iso);
  if (!parsed) return iso;
  const index = parsed.y * 12 + (parsed.m - 1) + months;
  const y = Math.floor(index / 12);
  const m = (index % 12 + 12) % 12 + 1;
  return `${y}-${pad(m)}-${pad(Math.min(parsed.d, daysInMonth(y, m)))}`;
}

export function parseIsoDate(iso: string): { y: number; m: number; d: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso?.trim() ?? "");
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  // Dates that no calendar has, such as 31 February, are not dates.
  if (m < 1 || m > 12 || d < 1 || d > daysInMonth(y, m)) return null;
  return { y, m, d };
}

export function formatDate(iso: string, format: DateFormat, lang = "en"): string {
  const p = parseIsoDate(iso);
  if (!p) return iso ?? "";
  const options: Intl.DateTimeFormatOptions = {
    calendar: "gregory", numberingSystem: "latn", month: "short", day: "numeric", timeZone: "UTC",
  };
  const date = Date.UTC(p.y, p.m - 1, p.d);
  switch (format) {
    case "DD/MM/YYYY":
      return `${pad(p.d)}/${pad(p.m)}/${p.y}`;
    case "DD.MM.YYYY":
      return `${pad(p.d)}.${pad(p.m)}.${p.y}`;
    case "MM/DD/YYYY":
      return `${pad(p.m)}/${pad(p.d)}/${p.y}`;
    case "D MMM YYYY":
      // Use the locale's usual written date, including year and day suffixes.
      if (lang === "en") return `${p.d} ${MONTHS[p.m - 1]} ${p.y}`;
      return new Intl.DateTimeFormat(lang, { ...options, year: "numeric" }).format(date);
    case "MMM D, YYYY": {
      if (lang === "ja" || lang === "zh") return `${p.m}月${p.d}日（${p.y}年）`;
      if (lang === "ko") return `${p.m}월 ${p.d}일 (${p.y}년)`;
      const month = lang === "en" ? MONTHS[p.m - 1] : new Intl.DateTimeFormat(lang, options)
        .formatToParts(date).find((part) => part.type === "month")?.value ?? MONTHS[p.m - 1];
      return `${month} ${p.d}${lang === "ar" || lang === "ur" ? "،" : ","} ${p.y}`;
    }
    default:
      return `${p.y}-${pad(p.m)}-${pad(p.d)}`;
  }
}

/** "2026-12" for a day in December 2026, or nothing for something that is not a date. */
export const monthOf = (iso: string): string => (parseIsoDate(iso) ? iso.slice(0, 7) : "");

/** Whole days between two ISO dates (b - a). */
export function daysBetween(a: string, b: string): number | null {
  const pa = parseIsoDate(a);
  const pb = parseIsoDate(b);
  if (!pa || !pb) return null;
  const ta = Date.UTC(pa.y, pa.m - 1, pa.d);
  const tb = Date.UTC(pb.y, pb.m - 1, pb.d);
  return Math.round((tb - ta) / 86_400_000);
}
