"use client";

import { t, plural } from "@/i18n";
import { useLocale } from "@/use-locale";
import {
  ChevronDown,
  Copy,
  Download,
  FileJson,
  FilePlus2,
  FileText,
  Loader2,
  MoreHorizontal,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { formatDate } from "@/lib/dates";
import { DOC_TYPES, STATUSES, docTypeLabel } from "@/lib/defaults";
import { buildExport, downloadJson, exportFileName, parseImport, readFileText } from "@/lib/json-io";
import { computeTotals, formatMoney } from "@/lib/money";
import { downloadPdf } from "@/lib/pdf-export";
import {
  StorageError,
  deleteDocument,
  duplicateDocument,
  importDocuments,
  newDocument,
  saveDocument,
  useDocuments,
  useHydrated,
} from "@/lib/store";
import type { DocumentStatus, DocumentType, InvoiceDocument } from "@/lib/types";
import { cn } from "@/lib/utils";

type Filter = "all" | DocumentType;

const STATUS_STYLES: Record<DocumentStatus, string> = {
  draft: "bg-muted text-muted-foreground",
  sent: "bg-blue-500/10 text-blue-700 dark:text-blue-300",
  accepted: "bg-violet-500/10 text-violet-700 dark:text-violet-300",
  paid: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  cancelled: "bg-red-500/10 text-red-700 dark:text-red-300",
};

export function Dashboard() {
  const router = useRouter();
  const lang = useLocale();
  const hydrated = useHydrated();
  const documents = useDocuments();
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [toDelete, setToDelete] = useState<InvoiceDocument | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...documents]
      .filter((d) => filter === "all" || d.type === filter)
      .filter((d) => !q || [d.number, d.client.name, d.reference, d.business.name].some((s) => s.toLowerCase().includes(q)))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map((d) => ({ doc: d, total: formatMoney(computeTotals(d).total, d.currency) }));
  }, [documents, filter, query]);

  const create = (type: DocumentType) => {
    try {
      const doc = saveDocument(newDocument(type));
      router.push(`/editor?id=${encodeURIComponent(doc.id)}`);
    } catch (err) {
      toast.error(t(err instanceof StorageError ? err.message : "Could not create the document."));
    }
  };

  const onImport = async (file: File | undefined) => {
    if (!file) return;
    try {
      const { documents: docs, skipped } = parseImport(await readFileText(file));
      const n = importDocuments(docs);
      toast.success(plural(n, "Imported {count} document", "Imported {count} documents"), {
        description: skipped ? plural(skipped, "{count} item was not recognised and skipped.", "{count} items were not recognised and skipped.") : undefined,
      });
    } catch (err) {
      toast.error(t(err instanceof Error ? err.message : "Import failed."));
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const onDuplicate = (doc: InvoiceDocument) => {
    try {
      const copy = duplicateDocument(doc.id);
      if (copy) toast.success(t("Duplicated as {number}", { number: copy.number }));
    } catch (err) {
      toast.error(t(err instanceof StorageError ? err.message : "Could not duplicate."));
    }
  };

  const onPdf = async (doc: InvoiceDocument) => {
    setBusyId(doc.id);
    try {
      await downloadPdf(doc);
    } catch {
      toast.error(t("Could not generate the PDF."));
    } finally {
      setBusyId(null);
    }
  };

  const counts = useMemo(() => {
    const c: Record<Filter, number> = { all: documents.length, invoice: 0, quote: 0, proforma: 0 };
    for (const d of documents) c[d.type]++;
    return c;
  }, [documents]);

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">My documents</h1>
          <p className="mt-1 text-sm text-muted-foreground">Stored privately in this browser. Export a JSON backup to move them to another device.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => void onImport(e.target.files?.[0])} />
          <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()}>
            <Upload /> Import JSON
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={documents.length === 0}
            onClick={() => downloadJson(buildExport(documents), exportFileName(documents))}
          >
            <FileJson /> Export all
          </Button>
          <div className="flex">
            <Button size="sm" className="rounded-r-none" onClick={() => create("invoice")}>
              <FilePlus2 /> New invoice
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="sm" className="rounded-l-none border-l border-primary-foreground/20 px-2" aria-label="More document types">
                  <ChevronDown />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {DOC_TYPES.map((t) => (
                  <DropdownMenuItem key={t.value} onSelect={() => create(t.value)}>
                    <FileText /> {`New ${t.label.toLowerCase()}`}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex max-w-full gap-1 overflow-x-auto rounded-lg bg-muted p-1">
          {(["all", "invoice", "quote", "proforma"] as Filter[]).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={cn(
                "shrink-0 rounded-md px-1 py-1 text-sm font-medium transition-colors min-[360px]:px-2 sm:px-3",
                filter === f ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {f === "all" ? "All" : f === "quote" ? "Quotes" : f === "proforma" ? "Proforma" : "Invoices"}
              <span className="ms-1.5 text-xs text-muted-foreground tabular-nums">{hydrated ? counts[f] : ""}</span>
            </button>
          ))}
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute top-1/2 start-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search number or client…" className="ps-8" aria-label="Search documents" />
        </div>
      </div>

      <div className="mt-4 overflow-hidden rounded-xl border bg-card">
        {!hydrated ? (
          <div className="flex h-40 items-center justify-center">
            <Loader2 className="size-5 animate-spin text-muted-foreground" />
          </div>
        ) : documents.length === 0 ? (
          <EmptyState onCreate={() => create("invoice")} onImport={() => fileRef.current?.click()} />
        ) : rows.length === 0 ? (
          <p className="p-10 text-center text-sm text-muted-foreground">No documents match your filters.</p>
        ) : (
          <ul className="divide-y" role="list">
            {rows.map(({ doc, total }) => (
              <li key={doc.id} className="group relative flex items-center gap-2 px-2 py-3 hover:bg-muted/40 sm:gap-4 sm:px-4">
                <div className="hidden size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary sm:flex">
                  <FileText className="size-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <Link href={`/editor?id=${encodeURIComponent(doc.id)}`} className="font-medium wrap-anywhere after:absolute after:inset-0">
                    {doc.number ? <bdi translate="no">{doc.number}</bdi> : "Untitled"}
                  </Link>
                  <div className="truncate text-sm text-muted-foreground">{doc.client.name ? <bdi translate="no">{doc.client.name}</bdi> : "No client"}</div>
                </div>
                <div className="hidden w-28 md:block">
                  <Badge variant="outline" className="max-w-full text-center whitespace-normal wrap-anywhere font-normal">
                    {docTypeLabel(doc.type)}
                  </Badge>
                </div>
                <div className="hidden w-24 sm:block">
                  <span className={cn("inline-block max-w-full rounded-xl px-2 py-0.5 text-center text-xs font-medium wrap-anywhere", STATUS_STYLES[doc.status])}>
                    {STATUSES.find((s) => s.value === doc.status)?.label}
                  </span>
                </div>
                <div className="hidden w-28 text-sm text-muted-foreground lg:block">{formatDate(doc.issueDate, doc.options.dateFormat, lang)}</div>
                <div translate="no" dir="ltr" className="max-w-32 text-right font-medium wrap-anywhere tabular-nums sm:w-32">{total}</div>
                <div className="relative z-10">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon-sm" translate="no" aria-label={t("Actions for {number}", { number: doc.number })}>
                        {busyId === doc.id ? <Loader2 className="animate-spin" /> : <MoreHorizontal />}
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onSelect={() => void onPdf(doc)}>
                        <Download /> Download PDF
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => onDuplicate(doc)}>
                        <Copy /> Duplicate
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => downloadJson(buildExport([doc]), exportFileName([doc]))}>
                        <FileJson /> Export JSON
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem variant="destructive" onSelect={() => setToDelete(doc)}>
                        <Trash2 /> Delete
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <AlertDialog open={toDelete !== null} onOpenChange={(o) => !o && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle translate="no">
              {toDelete && t("Delete {type} {number}?", { type: t(docTypeLabel(toDelete.type).toLowerCase()), number: toDelete.number })}
            </AlertDialogTitle>
            <AlertDialogDescription>This permanently removes it from this browser.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={() => {
                if (toDelete) deleteDocument(toDelete.id);
                setToDelete(null);
                toast.success(t("Document deleted"));
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </main>
  );
}

function EmptyState({ onCreate, onImport }: { onCreate: () => void; onImport: () => void }) {
  return (
    <div className="flex flex-col items-center px-6 py-16 text-center">
      <div className="flex size-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
        <FilePlus2 className="size-6" />
      </div>
      <h2 className="mt-4 text-lg font-semibold">No documents yet</h2>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">
        Create your first invoice, quotation or proforma. Everything is saved automatically in this browser.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <Button onClick={onCreate}>
          <FilePlus2 /> Create invoice
        </Button>
        <Button variant="outline" asChild>
          <Link href="/editor?new=sample">
            <Sparkles /> Try with sample data
          </Link>
        </Button>
        <Button variant="ghost" onClick={onImport}>
          <Upload /> Import JSON
        </Button>
      </div>
    </div>
  );
}
