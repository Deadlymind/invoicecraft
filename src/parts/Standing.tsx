import { Ban, CircleAlert, CircleCheck, Clock3, Hourglass, type LucideIcon, PencilLine, ThumbsUp, TimerOff } from "lucide-react";
import { plural, t } from "@/i18n";
import { daysBetween, formatDate } from "@/lib/dates";
import type { Entry, Standing } from "@/lib/ledger";

export const STANDING_ICONS: Record<Standing, LucideIcon> = { late: CircleAlert, open: Clock3, waiting: Hourglass, draft: PencilLine, accepted: ThumbsUp, expired: TimerOff, paid: CircleCheck, cancelled: Ban };

/** Where a document stands today, in a few words. */
export function standingText({ doc, standing, daysLate }: Entry, today: string, lang: string): string {
  const days = daysBetween(today, doc.dueDate);
  switch (standing) {
    case "late":
      return plural(daysLate, "{count} day late", "{count} days late");
    case "open":
      return days === null ? t("Open") : days ? plural(days, "Due in {count} day", "Due in {count} days") : t("Due today");
    case "waiting":
      return days === null ? t("Sent") : days ? plural(days, "Valid for {count} more day", "Valid for {count} more days") : t("Valid until today");
    case "expired":
      return t("No longer valid");
    case "paid":
      return doc.paidOn ? t("Paid on {date}", { date: formatDate(doc.paidOn, "D MMM YYYY", lang) }) : t("Paid");
    case "accepted":
      return t("Accepted");
    case "cancelled":
      return t("Cancelled");
    default:
      return t("Draft");
  }
}

export function StandingMark({ entry, today, lang }: { entry: Entry; today: string; lang: string }) {
  const Icon = STANDING_ICONS[entry.standing];
  return (
    <span className={`standing is-${entry.standing}`} translate="no">
      <Icon size={17} strokeWidth={2} aria-hidden="true" />
      {standingText(entry, today, lang)}
    </span>
  );
}
