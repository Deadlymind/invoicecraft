"use client";

import { Pipette } from "lucide-react";
import { useDeferredValue, useId, useState } from "react";
import { t } from "@/i18n";
import { ACCENT_PRESETS, TEMPLATES } from "@/lib/defaults";
import type { InvoiceDocument } from "@/lib/types";
import type { DocView } from "@/lib/view-model";
import { Paper } from "@/paper/Paper";
import type { Edits } from "./useDocument";

/** Design and colour. Each design is shown with the visitor's own document. */
export function Look({ doc, view, edits: { set } }: { doc: InvoiceDocument; view: DocView; edits: Edits }) {
  const id = useId();
  // The small sheets may be a moment behind while somebody is typing.
  const shown = useDeferredValue(view);
  return (
    <>
      <div className="designs" role="radiogroup" aria-label={t("Design")}>
        {TEMPLATES.map(({ value, label }) => (
          <div key={value} className="design">
            <div className="design-sheet" aria-hidden="true">
              <Paper view={{ ...shown, template: value }} />
            </div>
            <label className="design-name" htmlFor={`${id}-${value}`}>
              {label}
            </label>
            {/* Lies over the small sheet and its name, so that both can be pressed. */}
            <input type="radio" id={`${id}-${value}`} name="design" value={value} checked={doc.template === value} onChange={() => set({ template: value })} />
          </div>
        ))}
      </div>
      <Colours value={doc.accentColor} onChange={(accentColor, step) => set({ accentColor }, step)} />
    </>
  );
}

export function Colours({ value, onChange }: { value: string; onChange: (color: string, step?: string) => void }) {
  // What is typed only counts once it is a whole colour.
  const [typed, setTyped] = useState<string | null>(null);
  return (
    <div className="colours">
      {ACCENT_PRESETS.map((color) => (
        <button key={color} type="button" className="colour" style={{ background: color }} aria-label={t("Accent {color}", { color })} aria-pressed={value === color} onClick={() => onChange(color)} />
      ))}
      <label className="colour colour-own" title="Custom colour">
        <Pipette size={15} strokeWidth={2} aria-hidden="true" />
        <input type="color" value={value} aria-label="Custom accent colour" onChange={(event) => onChange(event.target.value, "accent")} />
      </label>
      <input
        className="control colour-code"
        aria-label="Accent hex"
        translate="no"
        dir="ltr"
        spellCheck={false}
        value={typed ?? value}
        onChange={(event) => {
          setTyped(event.target.value);
          const color = event.target.value.trim().replace(/^#?/, "#").toLowerCase();
          if (/^#[0-9a-f]{6}$/.test(color)) onChange(color, "accent");
        }}
        onBlur={() => setTyped(null)}
      />
    </div>
  );
}
