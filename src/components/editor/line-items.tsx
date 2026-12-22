"use client";

import { t as tr } from "@/i18n";
import { editFields } from "@/lib/builtins";
import { ArrowDown, ArrowUp, Check, Copy, ListPlus, MoreHorizontal, Plus, Receipt, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Textarea } from "@/components/ui/textarea";
import { newLineItem } from "@/lib/defaults";
import { newId } from "@/lib/ids";
import { formatMoney, type Totals } from "@/lib/money";
import type { InvoiceDocument, LineItem } from "@/lib/types";
import { cn } from "@/lib/utils";
import { DecimalInput, Section } from "./fields";

export type Updater = (fn: (d: InvoiceDocument) => InvoiceDocument) => void;

export function LineItemsSection({ doc, totals, update }: { doc: InvoiceDocument; totals: Totals; update: Updater }) {
  const setItem = (id: string, patch: Partial<LineItem>) =>
    update((d) => ({ ...d, items: d.items.map((it) => (it.id === id ? editFields(it, patch) : it)) }));

  const addItem = () =>
    update((d) => {
      const last = d.items[d.items.length - 1];
      const taxIds = last ? last.taxIds : d.taxes.map((t) => t.id);
      return { ...d, items: [...d.items, newLineItem(taxIds)] };
    });

  const removeItem = (id: string) => update((d) => ({ ...d, items: d.items.filter((it) => it.id !== id) }));

  const duplicateItem = (id: string) =>
    update((d) => {
      const idx = d.items.findIndex((it) => it.id === id);
      if (idx === -1) return d;
      const items = [...d.items];
      items.splice(idx + 1, 0, { ...d.items[idx], id: newId(), taxIds: [...d.items[idx].taxIds] });
      return { ...d, items };
    });

  const moveItem = (id: string, dir: -1 | 1) =>
    update((d) => {
      const idx = d.items.findIndex((it) => it.id === id);
      const target = idx + dir;
      if (idx === -1 || target < 0 || target >= d.items.length) return d;
      const items = [...d.items];
      [items[idx], items[target]] = [items[target], items[idx]];
      return { ...d, items };
    });

  return (
    <Section
      id="items"
      icon={<Receipt />}
      title="Products & services"
      description="Quantities and prices accept decimals. Amounts are rounded to the currency precision."
    >
      <div className="space-y-3">
        {doc.items.map((item, index) => {
          const line = totals.lines[index];
          return (
            <div key={item.id} className="group rounded-lg border bg-background/60 p-3 transition-colors focus-within:border-primary/40">
              <div className="flex items-start gap-2">
                <span className="mt-2 w-5 shrink-0 text-right text-xs tabular-nums text-muted-foreground">{index + 1}</span>
                <div className="min-w-0 flex-1 space-y-2">
                  <Input
                    aria-label={tr("Item {index} description", { index: index + 1 })}
                    placeholder="Item or service description"
                    value={item.description}
                    onChange={(e) => setItem(item.id, { description: e.target.value })}
                    className="font-medium"
                  />
                  <Textarea
                    aria-label={tr("Item {index} details", { index: index + 1 })}
                    placeholder="Additional details (optional)"
                    value={item.details}
                    rows={1}
                    onChange={(e) => setItem(item.id, { details: e.target.value })}
                    className="min-h-9 resize-y py-1.5 text-sm"
                  />
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-[repeat(4,minmax(0,1fr))_auto]">
                    <MiniField label="Qty">
                      <DecimalInput value={item.quantity} onValueChange={(v) => setItem(item.id, { quantity: v })} placeholder="1" />
                    </MiniField>
                    <MiniField label="Unit">
                      <Input value={item.unit} onChange={(e) => setItem(item.id, { unit: e.target.value })} placeholder="hrs, pcs…" />
                    </MiniField>
                    <MiniField label={<span translate="no">{tr("Price")} ({doc.currency.code})</span>}>
                      <DecimalInput value={item.unitPrice} onValueChange={(v) => setItem(item.id, { unitPrice: v })} placeholder="0.00" />
                    </MiniField>
                    <MiniField label="Discount %">
                      <DecimalInput value={item.discount} onValueChange={(v) => setItem(item.id, { discount: v })} placeholder="0" />
                    </MiniField>
                    <MiniField label="Tax" className="col-span-2 sm:col-span-1">
                      <TaxPicker doc={doc} item={item} onChange={(taxIds) => setItem(item.id, { taxIds })} />
                    </MiniField>
                  </div>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon-sm" aria-label={tr("Item {index} actions", { index: index + 1 })}>
                        <MoreHorizontal />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onSelect={() => duplicateItem(item.id)}>
                        <Copy /> Duplicate
                      </DropdownMenuItem>
                      <DropdownMenuItem disabled={index === 0} onSelect={() => moveItem(item.id, -1)}>
                        <ArrowUp /> Move up
                      </DropdownMenuItem>
                      <DropdownMenuItem disabled={index === doc.items.length - 1} onSelect={() => moveItem(item.id, 1)}>
                        <ArrowDown /> Move down
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem variant="destructive" onSelect={() => removeItem(item.id)}>
                        <Trash2 /> Remove
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-end gap-2 border-t pt-2 text-sm">
                {line && !line.discountAmount.isZero() && (
                  <span translate="no" className="text-xs text-muted-foreground">
                    {tr("{amount} discount", { amount: (line.discountAmount.isNegative() ? "" : "−") + formatMoney(line.discountAmount.abs(), doc.currency) })}
                  </span>
                )}
                <span className="text-muted-foreground">Amount</span>
                <span translate="no" dir="ltr" className="min-w-24 text-right font-semibold wrap-anywhere tabular-nums">{line ? formatMoney(line.net, doc.currency) : "—"}</span>
              </div>
            </div>
          );
        })}

        {doc.items.length === 0 && (
          <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed py-8 text-center text-sm text-muted-foreground">
            <ListPlus className="size-5" />
            No items yet. Add your first product or service.
          </div>
        )}

        <Button type="button" variant="outline" className="w-full border-dashed" onClick={addItem}>
          <Plus /> Add line item
        </Button>
      </div>
    </Section>
  );
}

function MiniField({ label, children, className }: { label: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("grid gap-1", className)}>
      <Label className="text-[11px] font-normal text-muted-foreground">{label}</Label>
      {children}
    </div>
  );
}

function TaxPicker({ doc, item, onChange }: { doc: InvoiceDocument; item: LineItem; onChange: (ids: string[]) => void }) {
  const selected = doc.taxes.filter((t) => item.taxIds.includes(t.id));
  const label =
    doc.taxes.length === 0
      ? "No taxes"
      : selected.length === 0
        ? "None"
        : selected.map((t) => `${t.rate || 0}%`).join(" + ");
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" className="h-9 w-full justify-between px-3 font-normal sm:w-28" disabled={doc.taxes.length === 0}>
          <span className="truncate">{label}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-60 p-1">
        <p className="px-2 py-1.5 text-xs text-muted-foreground">Apply taxes to this line</p>
        {doc.taxes.map((t) => {
          const on = item.taxIds.includes(t.id);
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => onChange(on ? item.taxIds.filter((x) => x !== t.id) : [...item.taxIds, t.id])}
              className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-start text-sm hover:bg-accent"
            >
              <span className={cn("flex size-4 items-center justify-center rounded border", on && "border-primary bg-primary text-primary-foreground")}>
                {on && <Check className="size-3" />}
              </span>
              <span translate="no" className="flex-1 truncate">{t.name || tr("Tax")}</span>
              <span translate="no" dir="ltr" className="tabular-nums text-muted-foreground">{t.rate || 0}%</span>
            </button>
          );
        })}
      </PopoverContent>
    </Popover>
  );
}
