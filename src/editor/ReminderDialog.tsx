"use client";

import { Copy, Download, Mail } from "lucide-react";
import { useMemo, useState } from "react";
import { languages } from "@/app/language";
import { t } from "@/i18n";
import { copy, fileName, save, toast } from "@/kit";
import { formatDate } from "@/lib/dates";
import { type Tone, TONES, letterText, reminderLetter, suggestedPayBy, suggestedTone } from "@/lib/letter";
import { letterPdf } from "@/lib/pdf-export";
import type { InvoiceDocument } from "@/lib/types";
import { buildDocView } from "@/lib/view-model";
import type { Words } from "@/lib/words";
import { LetterSheet } from "@/paper/LetterSheet";
import { Dialog } from "@/parts/Dialog";
import { Segments, TextField } from "@/parts/Fields";

interface Props {
  doc: InvoiceDocument;
  /** The language of the document, which is also the one of the letter. */
  words: Words;
  today: string;
  /** The letter went out in one way or another. */
  onSent: () => void;
  onClose: () => void;
}

/** Writes the letter for an invoice that has not been paid. */
export function ReminderDialog({ doc, words, today, onSent, onClose }: Props) {
  // The suggestion looks at the letters sent before this one, so it is made once, when the dialog opens.
  const [before] = useState(doc.reminders);
  const [tone, setTone] = useState<Tone>(() => suggestedTone(before.length));
  const [payBy, setPayBy] = useState(() => suggestedPayBy(today, suggestedTone(before.length)));
  const [making, setMaking] = useState(false);
  const view = useMemo(() => buildDocView(doc, words), [doc, words]);
  const letter = useMemo(() => reminderLetter(doc, { tone, today, payBy: payBy || today, words }), [doc, tone, today, payBy, words]);
  const day = (iso: string) => formatDate(iso, doc.options.dateFormat, words.lang);
  const last = before.at(-1);

  const download = async () => {
    setMaking(true);
    try {
      save(await letterPdf(doc, letter, day(today), words), fileName(`${letter.subject} ${doc.client.name}`, "pdf"));
      onSent();
    } catch (error) {
      console.error(error);
      toast.error(t("The PDF could not be made."), { description: t("Check your connection and try again. The part that draws it has to be loaded once.") });
    } finally {
      setMaking(false);
    }
  };
  const mail = `mailto:${encodeURIComponent(doc.client.email.trim())}?subject=${encodeURIComponent(letter.subject)}&body=${encodeURIComponent(letterText(letter))}`;

  return (
    <Dialog
      wide
      title="Write a reminder"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-main" aria-disabled={making} onClick={() => !making && download()}>
            <Download size={18} strokeWidth={2} aria-hidden="true" />
            {making ? "Making the PDF" : "Download the letter"}
          </button>
          <a className="btn" href={mail} onClick={onSent}>
            <Mail size={18} strokeWidth={1.9} aria-hidden="true" />
            Open in your mail program
          </a>
          <button
            type="button"
            className="btn"
            onClick={() => {
              void copy(`${letter.subject}\n\n${letterText(letter)}`, t("Copied the letter"));
              onSent();
            }}
          >
            <Copy size={18} strokeWidth={1.9} aria-hidden="true" />
            Copy the text
          </button>
        </>
      }
    >
      <div className="reminder-parts">
        <div className="reminder-choices">
          <div className="field">
            <span className="label">How it sounds</span>
            <Segments
              label="How it sounds"
              value={tone}
              onValue={(next: Tone) => {
                setTone(next);
                setPayBy(suggestedPayBy(today, next));
              }}
              options={TONES}
            />
          </div>
          <TextField label="To be paid by" type="date" value={payBy} min={today} onValue={setPayBy} />
          <p className="hint">{last ? t("The last reminder was written on {date}.", { date: day(last) }) : t("This is the first reminder for this invoice.")}</p>
          <p className="hint">{t("Written in {language}, like the invoice.", { language: languages[words.lang as keyof typeof languages] ?? words.lang })}</p>
        </div>
        <LetterSheet view={view} letter={letter} date={day(today)} className="reminder-sheet" />
      </div>
    </Dialog>
  );
}
