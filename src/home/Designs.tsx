"use client";

import { type ReactNode, useId, useMemo } from "react";
import { t } from "@/i18n";
import { ACCENT_PRESETS, TEMPLATES } from "@/lib/defaults";
import type { InvoiceDocument } from "@/lib/types";
import { buildDocView } from "@/lib/view-model";
import type { Words } from "@/lib/words";
import { Paper } from "@/paper/Paper";
import { useTake } from "./take";

/** The invoice from the top of the page, with everything that was changed on it, in the four designs. */
export function Designs({ doc, words, onChange }: { doc: InvoiceDocument; words: Words; onChange: (doc: InvoiceDocument) => void }) {
  const take = useTake();
  const view = useMemo(() => buildDocView(doc, words), [doc, words]);
  return (
    <section id="templates" className="looks" aria-labelledby="looks-title">
      <div className="wrap">
        <div className="looks-head">
          <h2 id="looks-title">Your invoice from above, in four designs</h2>
          <div className="looks-colours" role="group" aria-label={t("Accent colour")}>
            {ACCENT_PRESETS.map((color) => (
              <button key={color} type="button" className="colour" style={{ background: color }} aria-label={t("Accent {color}", { color })} aria-pressed={doc.accentColor === color} onClick={() => onChange({ ...doc, accentColor: color })} />
            ))}
          </div>
        </div>
        <ul>
          {TEMPLATES.map(({ value, label }) => (
            <Look key={value} name={label} onTake={() => take({ ...doc, template: value })}>
              <Paper view={{ ...view, template: value }} />
            </Look>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Look({ name, onTake, children }: { name: string; onTake: () => void; children: ReactNode }) {
  const id = useId();
  return (
    <li>
      <div className="look-sheet" aria-hidden="true">
        {children}
      </div>
      <div className="look-foot">
        <h3 id={`${id}-name`}>{name}</h3>
        <button type="button" className="text-button" id={`${id}-use`} aria-labelledby={`${id}-use ${id}-name`} onClick={onTake}>
          Use this design
        </button>
      </div>
    </li>
  );
}
