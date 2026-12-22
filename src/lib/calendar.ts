import { addDaysIso, parseIsoDate } from "./dates";
import type { InvoiceDocument } from "./types";

/** A calendar file (iCalendar, RFC 5545) with the day a document is due. */

const escape = (text: string) => text.replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/([,;])/g, "\\$1");

/** Lines are at most 75 bytes long. Longer ones go on in the next line after a space. */
function fold(line: string): string {
  const encoder = new TextEncoder();
  const parts: string[] = [];
  let part = "";
  let size = 0;
  for (const letter of line) {
    const bytes = encoder.encode(letter).length;
    if (size + bytes > (parts.length ? 74 : 75)) {
      parts.push(part);
      part = "";
      size = 0;
    }
    part += letter;
    size += bytes;
  }
  return [...parts, part].join("\r\n ");
}

export interface CalendarText {
  title: string;
  description: string;
}

/** Null when the document has no due date. */
export function calendarFile(doc: Pick<InvoiceDocument, "id" | "dueDate">, { title, description }: CalendarText, now: Date): string | null {
  if (!parseIsoDate(doc.dueDate)) return null;
  const day = (iso: string) => iso.replaceAll("-", "");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//InvoiceCraft//Due dates//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${doc.id}@invoicecraft`,
    `DTSTAMP:${now.toISOString().replace(/[-:]|\.\d+/g, "")}`,
    `DTSTART;VALUE=DATE:${day(doc.dueDate)}`,
    `DTEND;VALUE=DATE:${day(addDaysIso(doc.dueDate, 1))}`,
    `SUMMARY:${escape(title)}`,
    `DESCRIPTION:${escape(description)}`,
    "TRANSP:TRANSPARENT",
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    `DESCRIPTION:${escape(title)}`,
    // Nine in the morning of that day.
    "TRIGGER:PT9H",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return `${lines.map(fold).join("\r\n")}\r\n`;
}
