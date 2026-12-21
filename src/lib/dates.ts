import type { DateFormat } from "./types";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export const DATE_FORMATS: { value: DateFormat; label: string }[] = [
  { value: "D MMM YYYY", label: "17 Dec 2026" },
  { value: "MMM D, YYYY", label: "Dec 17, 2026" },
  { value: "DD/MM/YYYY", label: "17/12/2026" },
  { value: "MM/DD/YYYY", label: "12/17/2026" },
  { value: "YYYY-MM-DD", label: "2026-12-17" },
];

function pad(n: number) {
  return String(n).padStart(2, "0");
}

export function toIsoDate(d: Date): string {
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

export function parseIsoDate(iso: string): { y: number; m: number; d: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso?.trim() ?? "");
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  return { y, m, d };
}

export function formatDate(iso: string, format: DateFormat, lang = "en"): string {
  const p = parseIsoDate(iso);
  if (!p) return iso ?? "";
  const month = () => {
    if (lang === "en") return MONTHS[p.m - 1];
    const formatter = new Intl.DateTimeFormat(lang, {
      calendar: "gregory", numberingSystem: "latn", month: "short", day: "numeric", timeZone: "UTC",
    });
    const parts = formatter.formatToParts(Date.UTC(p.y, p.m - 1, p.d));
    const name = parts.find((part) => part.type === "month")?.value ?? MONTHS[p.m - 1];
    if (lang === "ko") return name.replace(/월?$/, "월");
    return lang === "ja" || lang === "zh" ? name.replace(/月?$/, "月") : name;
  };
  switch (format) {
    case "DD/MM/YYYY":
      return `${pad(p.d)}/${pad(p.m)}/${p.y}`;
    case "MM/DD/YYYY":
      return `${pad(p.m)}/${pad(p.d)}/${p.y}`;
    case "D MMM YYYY":
      return `${p.d} ${month()} ${p.y}`;
    case "MMM D, YYYY":
      return `${month()} ${p.d}, ${p.y}`;
    default:
      return `${p.y}-${pad(p.m)}-${pad(p.d)}`;
  }
}

/** Whole days between two ISO dates (b - a). */
export function daysBetween(a: string, b: string): number | null {
  const pa = parseIsoDate(a);
  const pb = parseIsoDate(b);
  if (!pa || !pb) return null;
  const ta = Date.UTC(pa.y, pa.m - 1, pa.d);
  const tb = Date.UTC(pb.y, pb.m - 1, pb.d);
  return Math.round((tb - ta) / 86_400_000);
}
