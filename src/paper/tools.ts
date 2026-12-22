import { createContext } from "react";
import type { Part } from "@/lib/checks";
import type { InvoiceDocument, LineItem } from "@/lib/types";

/** What the editor lends to the paper. Without it the paper is only read, printed and turned into a PDF. */
export interface PaperTools {
  /** The document as it was typed, with the words of InvoiceCraft in the language of the document. */
  doc: InvoiceDocument;
  /** The part whose fields are open. */
  active: Part | null;
  open: (part: Part, anchor: HTMLElement) => void;
  set: (patch: Partial<InvoiceDocument>, step: string) => void;
  setLine: (id: string, patch: Partial<LineItem>, step: string) => void;
  addLine: (after?: string) => void;
  moveLine: (id: string, by: -1 | 1) => void;
  /** Unit, discount and taxes of one line, and what can be done with it. */
  openLine: (id: string, anchor: HTMLElement) => void;
}

export const ToolsContext = createContext<PaperTools | null>(null);
