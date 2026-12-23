"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { t } from "@/i18n";
import { toast } from "@/kit";
import { localizedDocument } from "@/lib/builtins";
import { withStatus } from "@/lib/documents";
import { type Entry, readEntry } from "@/lib/ledger";
import { sampleYear } from "@/lib/sample";
import { Overview } from "@/ledger/Overview";
import { paidMessage, Rows } from "@/ledger/Rows";
import { useToday, useWords } from "@/parts/hooks";

const out = ({ standing, doc }: Entry) => (standing === "late" || standing === "open") && doc.currency.code === "EUR";

/** A year of the made-up workshop, with the ledger of the app. Paying an invoice moves the sums. */
export function Year({ built }: { built: string }) {
  const today = useToday(built);
  const words = useWords("");
  const [paid, setPaid] = useState<ReadonlySet<string>>(new Set());
  const [year, setYear] = useState("");
  const documents = useMemo(() => sampleYear(today, words.lang).map((doc) => localizedDocument(doc, words)), [today, words]);
  const entries = useMemo(() => documents.map((doc) => readEntry(paid.has(doc.id) ? withStatus(doc, "paid", today) : doc, today)), [documents, today, paid]);
  const due = entries.filter(out);
  const pay = (entry: Entry) => {
    const { id } = entry.doc;
    setPaid((now) => new Set(now).add(id));
    toast.success(paidMessage(entry), { action: { label: t("Undo"), onClick: () => setPaid((now) => new Set([...now].filter((one) => one !== id))) } });
  };
  return (
    <section className="year" aria-labelledby="year-title">
      <div className="wrap">
        <div className="year-words">
          <h2 id="year-title">The year keeps its own books</h2>
          <p className="lead">Every invoice you write goes into the ledger. It knows what came in, what is still out and who is late. Mark one below as paid and watch the sums.</p>
        </div>
        <div className="ledger-sheet">
          <Overview entries={entries} today={today} year={year} onYear={setYear} />
          <div className="ledger-list">
            {due.length ? (
              <Rows entries={due} today={today} example onPaid={pay} />
            ) : (
              <div className="nothing">
                <p>Everything is paid. Enjoy it while it lasts.</p>
                <button type="button" className="btn btn-small" onClick={() => setPaid(new Set())}>
                  Start again
                </button>
              </div>
            )}
          </div>
        </div>
        <Link href="/app/" className="btn year-more">
          Look through the whole ledger
        </Link>
      </div>
    </section>
  );
}
