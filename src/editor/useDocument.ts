"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useHistory } from "@/kit";
import { editFields } from "@/lib/builtins";
import { newLineItem, nextDocumentNumber } from "@/lib/defaults";
import { newId } from "@/lib/ids";
import { getDocument, numbersInUse, saveDocument, subscribe } from "@/lib/store";
import type { InvoiceDocument, LineItem } from "@/lib/types";
import { sayWhy } from "@/parts/files";
import { forgetUndo } from "@/parts/undo";

/** `untouched` is a new document or an example nobody has changed yet. It is not in the list of documents. */
export type SaveState = "untouched" | "saving" | "saved" | "failed";

const PAUSE = 450;

/** A document in the editor: every change can be undone, and all of them are kept in this browser. */
export function useDocument(initial: InvoiceDocument, stored: boolean) {
  const { value: doc, set: change, undo, redo, canUndo, canRedo, reset } = useHistory(initial);
  const [kept, setKept] = useState<InvoiceDocument | null>(stored ? initial : null);
  const [failed, setFailed] = useState(false);
  /** What it looks like as long as nobody has written on it. */
  const [start, setStart] = useState(initial);
  // For everything that happens outside of a render: a timer, leaving the page, another tab.
  const now = useRef({ doc, kept, start, stamp: initial.updatedAt, failed: false });

  /** Writes what has not been written yet. `always` also keeps an untouched document. */
  const flush = useCallback((always = false): boolean => {
    const { doc, kept, start } = now.current;
    if (doc === kept || (kept === null && doc === start && !always)) return true;
    try {
      const saved = saveDocument(doc);
      now.current = { ...now.current, kept: doc, stamp: saved.updatedAt, failed: false };
      setKept(doc);
      setFailed(false);
      // From now on a reload finds this document again.
      const address = `/editor/?id=${encodeURIComponent(doc.id)}`;
      if (`${location.pathname}${location.search}` !== address && location.pathname.startsWith("/editor")) window.history.replaceState(null, "", address);
      return true;
    } catch (error) {
      // Said once. After that the line under the title says it, and not a message with every letter.
      if (always || !now.current.failed) sayWhy(error, "Could not save the document.");
      now.current.failed = true;
      setFailed(true);
      return false;
    }
  }, []);

  useEffect(() => {
    now.current.doc = doc;
    const timer = window.setTimeout(() => flush(), PAUSE);
    return () => window.clearTimeout(timer);
  }, [doc, flush]);

  useEffect(() => {
    // The last letters are kept too, also when a phone puts the page away.
    const leave = () => flush();
    const hide = () => document.visibilityState === "hidden" && flush();
    window.addEventListener("pagehide", leave);
    document.addEventListener("visibilitychange", hide);
    return () => {
      window.removeEventListener("pagehide", leave);
      document.removeEventListener("visibilitychange", hide);
      flush();
    };
  }, [flush]);

  useEffect(
    () =>
      subscribe(() => {
        const { doc, kept, start, stamp } = now.current;
        if (kept === null && doc === start) {
          // Nobody has written on this one yet, and another tab has given its number away.
          const numbers = numbersInUse();
          if (getDocument(doc.id) || !numbers.some(({ type, number }) => type === doc.type && number === doc.number)) return;
          const next = { ...doc, number: nextDocumentNumber(doc.type, numbers, doc.issueDate) };
          now.current = { ...now.current, doc: next, start: next };
          setStart(next);
          reset(next);
          return;
        }
        // The same document can be open in another tab. Its changes come over unless there are newer ones here.
        const theirs = getDocument(initial.id);
        if (!theirs || theirs.updatedAt === stamp || doc !== kept) return;
        now.current = { ...now.current, doc: theirs, kept: theirs, stamp: theirs.updatedAt, failed: false };
        setKept(theirs);
        reset(theirs);
      }),
    [initial.id, reset],
  );

  const edits = useMemo(() => {
    const update = (next: (doc: InvoiceDocument) => InvoiceDocument, step?: string) => {
      forgetUndo(initial.id);
      change(next, step);
    };
    const lines = (next: (items: LineItem[]) => LineItem[], step?: string) => update((doc) => ({ ...doc, items: next(doc.items) }), step);
    return {
      /** Changes sharing a step within a second are undone together, such as the letters of a word. */
      update,
      set: (patch: Partial<InvoiceDocument>, step?: string) => update((doc) => editFields(doc, patch), step),
      setBusiness: (patch: Partial<InvoiceDocument["business"]>, step?: string) => update((doc) => ({ ...doc, business: editFields(doc.business, patch) }), step),
      setClient: (patch: Partial<InvoiceDocument["client"]>, step?: string) => update((doc) => ({ ...doc, client: editFields(doc.client, patch) }), step),
      setPayment: (patch: Partial<InvoiceDocument["payment"]>, step?: string) => update((doc) => ({ ...doc, payment: editFields(doc.payment, patch) }), step),
      setOptions: (patch: Partial<InvoiceDocument["options"]>) => update((doc) => ({ ...doc, options: { ...doc.options, ...patch } })),
      setLine: (id: string, patch: Partial<LineItem>, step?: string) => lines((items) => items.map((item) => (item.id === id ? editFields(item, patch) : item)), step),
      /** Returns the id of the new line, so that the cursor can go there. */
      addLine: (after?: string): string => {
        const id = newId();
        update((doc) => {
          const at = after ? doc.items.findIndex((item) => item.id === after) + 1 : doc.items.length;
          // Taxed like the line before it.
          const taxIds = doc.items[at - 1]?.taxIds ?? doc.taxes.map((tax) => tax.id);
          return { ...doc, items: [...doc.items.slice(0, at), { ...newLineItem([...taxIds]), id }, ...doc.items.slice(at)] };
        });
        return id;
      },
      copyLine: (id: string) => lines((items) => items.flatMap((item) => (item.id === id ? [item, { ...item, id: newId(), taxIds: [...item.taxIds] }] : [item]))),
      moveLine: (id: string, by: -1 | 1) =>
        lines((items) => {
          const from = items.findIndex((item) => item.id === id);
          const to = from + by;
          if (from < 0 || to < 0 || to >= items.length) return items;
          const moved = [...items];
          [moved[from], moved[to]] = [moved[to], moved[from]];
          return moved;
        }),
      removeLine: (id: string) => lines((items) => items.filter((item) => item.id !== id)),
    };
  }, [change, initial.id]);

  const state: SaveState = failed ? "failed" : doc === kept ? "saved" : kept === null && doc === start ? "untouched" : "saving";
  return { doc, state, flush, undo, redo, canUndo, canRedo, ...edits };
}
export type Edits = Omit<ReturnType<typeof useDocument>, "doc" | "state" | "flush" | "undo" | "redo" | "canUndo" | "canRedo">;
