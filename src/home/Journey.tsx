"use client";

import { ArrowDownToLine, FileOutput, RotateCcw } from "lucide-react";
import { useMemo, useState } from "react";
import { t } from "@/i18n";
import { defaultProfile, nextDocumentNumber } from "@/lib/defaults";
import { copyDocument, withStatus } from "@/lib/documents";
import { sampleYear } from "@/lib/sample";
import { buildDocView } from "@/lib/view-model";
import { useToday, useWords } from "@/parts/hooks";
import { Paper } from "@/paper/Paper";

const STEPS = [
  { title: "The quotation", text: "It says what the work will cost and until when that holds.", action: "Convert to invoice", icon: FileOutput },
  { title: "The invoice", text: "Every line came along, under the next free number and with a date to pay by. The quotation is noted as accepted.", action: "Mark as paid", icon: ArrowDownToLine },
  { title: "Paid", text: "Down comes the stamp, with the day on it. In the ledger the amount moves from open to paid.", action: "Start again", icon: RotateCcw },
] as const;

/** One document on its way from the offer to the money, moved on by the same functions the editor uses. */
export function Journey({ built }: { built: string }) {
  const today = useToday(built);
  const words = useWords("");
  const [step, setStep] = useState(0);
  const [moved, setMoved] = useState(false);
  const stages = useMemo(() => {
    const year = sampleYear(today, words.lang);
    const found = year.find((doc) => doc.type === "quote" && doc.status === "sent") ?? year[0];
    const quote = { ...found, subject: "Clock repairs before opening night", options: { ...found.options, showStamp: true } };
    const invoice = withStatus(copyDocument(quote, { type: "invoice", number: nextDocumentNumber("invoice", year, today), today, profile: defaultProfile() }), "sent", today);
    return [quote, invoice, withStatus(invoice, "paid", today)];
  }, [today, words.lang]);
  const view = useMemo(() => buildDocView(stages[step], words), [stages, step, words]);
  const go = (to: number) => {
    setMoved(true);
    setStep(to);
  };

  return (
    <section id="features" className="journey" aria-labelledby="journey-title">
      <div className="wrap">
        <div className="journey-words">
          <h2 id="journey-title">One document, from the first offer to the last cent</h2>
          <ol>
            {STEPS.map(({ title, text, action, icon: Icon }, i) => (
              <li key={title} aria-current={i === step ? "step" : undefined}>
                {i === step ? (
                  <>
                    <h3>{title}</h3>
                    <p>{text}</p>
                    <button type="button" className="btn" onClick={() => go((step + 1) % STEPS.length)}>
                      <Icon size={18} strokeWidth={1.9} aria-hidden="true" />
                      {action}
                    </button>
                  </>
                ) : (
                  <button type="button" className="journey-step" onClick={() => go(i)}>
                    {title}
                  </button>
                )}
              </li>
            ))}
          </ol>
        </div>
        <div className="journey-paper" data-moved={moved || undefined} role="img" aria-label={t("{title} {number}, {total}, stamped {stamp}", { title: view.title, number: view.number, total: view.total, stamp: view.stamp?.word ?? "" })}>
          <div aria-hidden="true">
            <Paper view={view} />
          </div>
        </div>
        <p className="visually-hidden" role="status">
          {moved ? `${view.title} ${view.number}: ${view.stamp?.word ?? ""}` : ""}
        </p>
      </div>
    </section>
  );
}
