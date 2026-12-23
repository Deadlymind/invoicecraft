"use client";

import { FileCode2 } from "lucide-react";
import type { Part } from "@/lib/checks";
import type { InvoiceDocument } from "@/lib/types";
import { type UblProblem, ublProblem } from "@/lib/ubl";
import { Dialog } from "@/parts/Dialog";
import { downloadUbl } from "@/parts/files";

const MISSING: Record<UblProblem, { text: string; part: Part }> = {
  quote: { text: "A quotation has no e-invoice. Convert it to an invoice first.", part: "details" },
  cancelled: { text: "This invoice is cancelled, so there is nothing to send.", part: "details" },
  number: { text: "The number is missing.", part: "details" },
  date: { text: "The date is missing.", part: "details" },
  seller: { text: "Your name or company is missing.", part: "business" },
  buyer: { text: "The client is missing.", part: "client" },
  lines: { text: "There is nothing on it yet: add what you did and what it costs.", part: "items" },
};

/** The invoice as a file for accounting programs, with a plain account of what it is and is not. */
export function EInvoiceDialog({ doc, onOpen, onClose }: { doc: InvoiceDocument; onOpen: (part: Part) => void; onClose: () => void }) {
  const problem = ublProblem(doc);
  const missing = problem && MISSING[problem];
  /** Nothing that could be filled in. */
  const never = problem === "quote" || problem === "cancelled";
  return (
    <Dialog
      title="E-invoice"
      onClose={onClose}
      footer={
        missing ? (
          <button
            type="button"
            className="btn btn-main"
            onClick={() => {
              onClose();
              if (!never) onOpen(missing.part);
            }}
          >
            {never ? "Close" : "Fill it in"}
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-main"
            onClick={() => {
              void downloadUbl(doc);
              onClose();
            }}
          >
            <FileCode2 size={18} strokeWidth={1.9} aria-hidden="true" />
            Download the e-invoice
          </button>
        )
      }
    >
      <div className="prose">
        <p>The same invoice as an XML file in the format UBL 2.1, which accounting programs can read. It holds both parties, the dates, every line, discounts, taxes, totals and the bank account.</p>
        <p>It has not been checked against the extra rules of a country or network, such as XRechnung or Peppol. Ask your client whether they accept plain UBL before you send it.</p>
        {missing && <p className="problem">{missing.text}</p>}
      </div>
    </Dialog>
  );
}
