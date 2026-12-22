"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { withStatus } from "@/lib/documents";
import { type Entry, readEntry } from "@/lib/ledger";
import { sampleYear } from "@/lib/sample";
import { Overview } from "@/ledger/Overview";
import { Rows } from "@/ledger/Rows";
import { useToday } from "@/parts/hooks";

const out = ({ standing, doc }: Entry) => (standing === "late" || standing === "open") && doc.currency.code === "EUR";

/** A year of the made-up workshop, with the ledger of the app. Paying an invoice moves the sums. */
export function Year({ built }: { built: string }) {
  const today = useToday(built);
  const [paid, setPaid] = useState<ReadonlySet<string>>(new Set());
  const entries = useMemo(() => sampleYear(today).map((doc) => readEntry(paid.has(doc.id) ? withStatus(doc, "paid", today) : doc, today)), [today, paid]);
  const due = entries.filter(out);
  return (
    <section className="year" aria-labelledby="year-title">
      <div className="wrap">
        <div className="year-words">
          <h2 id="year-title">The year keeps its own books</h2>
          <p className="lead">Every invoice you write goes into the ledger. It knows what came in, what is still out and who is late. Mark one below as paid and watch the sums.</p>
        </div>
        <div className="ledger-sheet">
          <Overview entries={entries} today={today} />
          <div className="ledger-list">
            {due.length ? (
              <Rows entries={due} today={today} example onPaid={(entry) => setPaid((now) => new Set(now).add(entry.doc.id))} />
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
