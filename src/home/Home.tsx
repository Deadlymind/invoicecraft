"use client";

import { useEffect, useRef, useState } from "react";
import { addDaysIso } from "@/lib/dates";
import { openInvoice } from "@/lib/sample";
import type { InvoiceDocument } from "@/lib/types";
import { useToday, useWords } from "@/parts/hooks";
import { OpenInvoice } from "./OpenInvoice";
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
  const doc = { ...draft, issueDate: today, dueDate: addDaysIso(today, 14) };

  useEffect(() => {
    const add = () => {
      if (touched.current) return;
      setShown("winding");
      setDraft((now) => ({ ...now, items: now.items.map((item) => (item.id === "winding" ? { ...item, quantity: "13" } : item)) }));
    };
    const first = window.setTimeout(add, 900);
    const then = window.setTimeout(() => setShown(null), 2300);
    return () => {
      window.clearTimeout(first);
      window.clearTimeout(then);
    };
  }, []);

  return (
    <div className="wrap">
      <OpenInvoice
        doc={doc}
        words={words}
        shown={shown}
        onChange={(next) => {
          touched.current = true;
          setDraft(next);
        }}
      />
    </div>
  );
}
