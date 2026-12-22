"use client";

import { useLocale } from "@/use-locale";
import { useMemo, useState } from "react";
import { DocumentHtml } from "@/components/document/html-templates";
import { ScaledPreview } from "@/components/document/scaled-preview";
import { ACCENT_PRESETS, TEMPLATES, sampleDocument } from "@/lib/defaults";
import type { TemplateId } from "@/lib/types";
import { cn } from "@/lib/utils";
import { buildDocView } from "@/lib/view-model";

export function TemplateShowcase() {
  const lang = useLocale();
  const [template, setTemplate] = useState<TemplateId>("modern");
  const [accent, setAccent] = useState("#4f46e5");
  const view = useMemo(() => buildDocView(sampleDocument(template, accent), lang), [template, accent, lang]);

  return (
    <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,20rem)_1fr]">
      <div className="space-y-6 lg:sticky lg:top-24">
        <div className="grid gap-2" role="radiogroup" aria-label="Template">
          {TEMPLATES.map((t) => (
            <button
              key={t.value}
              type="button"
              role="radio"
              aria-checked={template === t.value}
              onClick={() => setTemplate(t.value)}
              className={cn(
                "rounded-xl border p-4 text-start transition-all",
                template === t.value ? "border-primary bg-primary/5 ring-2 ring-primary/15" : "hover:bg-muted/60",
              )}
            >
              <div className="font-medium">{t.label}</div>
              <div className="text-sm text-muted-foreground">{t.description}</div>
            </button>
          ))}
        </div>
        <div>
          <div className="mb-2 text-sm font-medium">Accent colour</div>
          <div className="flex flex-wrap gap-2">
            {ACCENT_PRESETS.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Use accent ${c}`}
                onClick={() => setAccent(c)}
                className={cn("size-7 rounded-full border border-black/10 transition-transform hover:scale-110", accent === c && "ring-2 ring-offset-2 ring-offset-background")}
                style={{ backgroundColor: c, ["--tw-ring-color" as string]: c }}
              />
            ))}
          </div>
        </div>
      </div>
      <div className="rounded-2xl border bg-muted/40 p-4 sm:p-8">
        <ScaledPreview className="mx-auto max-w-[680px]">
          <DocumentHtml view={view} />
        </ScaledPreview>
      </div>
    </div>
  );
}

export function HeroPreview() {
  const lang = useLocale();
  const view = useMemo(() => buildDocView(sampleDocument("modern", "#4f46e5"), lang), [lang]);
  return (
    <ScaledPreview>
      <DocumentHtml view={view} />
    </ScaledPreview>
  );
}
