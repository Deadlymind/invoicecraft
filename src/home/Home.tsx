"use client";

import { useEffect, useRef, useState } from "react";
import { currencyStyle } from "@/lib/currencies";
import { addDaysIso } from "@/lib/dates";
import { withCurrency } from "@/lib/documents";
import { openInvoice } from "@/lib/sample";
import type { InvoiceDocument } from "@/lib/types";
import { useToday, useWords } from "@/parts/hooks";
import { Designs } from "./Designs";
import { Journey } from "./Journey";
import { OpenInvoice } from "./OpenInvoice";
import { Year } from "./Year";
import "./home.css";

/** `built` is the day the page was built, for the first picture. */
export function Home({ built }: { built: string }) {
  const today = useToday(built);
  // It opens one visit short, so that the page can add the last one in front of everybody.
  const [draft, setDraft] = useState<InvoiceDocument>(() => {
    const doc = openInvoice(built);
    return { ...doc, items: doc.items.map((item, index) => (index ? item : { ...item, quantity: "12" })) };
  });
  const [shown, setShown] = useState<string | null>(null);
  const touched = useRef(false);
  const words = useWords(draft.language);
  // Until a language is chosen for it, the invoice is written in the one of the page, and so are its amounts.
  const written = draft.language ? draft : withCurrency(draft, currencyStyle(draft.currency.code, words.lang));
  const doc = { ...written, issueDate: today, dueDate: addDaysIso(today, 14) };

  useEffect(() => {
    const add = () => {
      if (touched.current) return;
      setShown("winding");
      setDraft((now) => ({ ...now, items: now.items.map((item) => (item.id === "winding" ? { ...item, quantity: "13" } : item)) }));
    };
    const first = window.setTimeout(add, 2600);
    const then = window.setTimeout(() => setShown(null), 4200);
    return () => {
      window.clearTimeout(first);
      window.clearTimeout(then);
    };
  }, []);

  const change = (next: InvoiceDocument) => {
    touched.current = true;
    setDraft(next);
  };

  return (
    <>
      <div className="wrap">
        <OpenInvoice doc={doc} words={words} shown={shown} onChange={change} />
      </div>
      <Journey built={built} />
      <Year built={built} />
      <Designs doc={doc} words={words} onChange={change} />
    </>
  );
}
