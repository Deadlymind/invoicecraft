"use client";

import { useLocale } from "@/use-locale";
import { t } from "@/i18n";
import { localizedDocument } from "@/lib/builtins";
import { LanguageMenu } from "../../app/language";
import {
  ArrowLeft,
  Check,
  CloudOff,
  Copy,
  Download,
  Eye,
  FileJson,
  FileOutput,
  Loader2,
  MoreVertical,
  PencilLine,
  Printer,
  Save,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { LogoMark } from "@/components/brand";
import { DocumentHtml } from "@/components/document/html-templates";
import { ScaledPreview } from "@/components/document/scaled-preview";
import { ThemeToggle } from "@/components/theme-toggle";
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
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { docTypeLabel } from "@/lib/defaults";
import { buildExport, downloadJson, exportFileName } from "@/lib/json-io";
import { computeTotals } from "@/lib/money";
import { downloadPdf } from "@/lib/pdf-export";
import {
  StorageError,
  deleteDocument,
  duplicateDocument,
  getDocument,
  saveDocument,
  saveProfileFromDocument,
} from "@/lib/store";
import type { InvoiceDocument } from "@/lib/types";
import { cn } from "@/lib/utils";
import { buildDocView } from "@/lib/view-model";
import { LineItemsSection } from "./line-items";
import {
  AccentPicker,
  BusinessSection,
  ClientSection,
  DesignSection,
  DocumentSection,
  FormatSection,
  NotesSection,
  PaymentSection,
  TotalsSection,
} from "./sections";

type SaveState = "saved" | "pending" | "error";

export default function Editor({ id }: { id: string }) {
  const [doc] = useState<InvoiceDocument | null>(() => getDocument(id) ?? null);
  if (!doc) return <MissingDocument />;
  return <EditorInner initial={doc} />;
}

function MissingDocument() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
      <LogoMark className="size-10" />
      <h1 className="text-xl font-semibold">Document not found</h1>
      <p className="max-w-sm text-sm text-muted-foreground">
        It may have been deleted, or it was created in another browser. Documents are stored only on the device where you made them.
      </p>
      <Button asChild>
        <Link href="/app">Go to my documents</Link>
      </Button>
    </div>
  );
}

function EditorInner({ initial }: { initial: InvoiceDocument }) {
  const router = useRouter();
  const lang = useLocale();
  const [rawDoc, setDoc] = useState(initial);
  const doc = useMemo(() => localizedDocument(rawDoc, lang), [rawDoc, lang]);
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [mobileView, setMobileView] = useState<"edit" | "preview">("edit");
  const [downloading, setDownloading] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const dirty = useRef(false);
  const latest = useRef(rawDoc);

  const update = useCallback((fn: (d: InvoiceDocument) => InvoiceDocument) => {
    dirty.current = true;
    setSaveState("pending");
    setDoc((d) => fn(d));
  }, []);

  const flush = useCallback(() => {
    if (!dirty.current) return true;
    try {
      saveDocument(latest.current);
      dirty.current = false;
      setSaveState("saved");
      return true;
    } catch (err) {
      setSaveState("error");
      toast.error(t(err instanceof StorageError ? err.message : "Could not save the document."));
      return false;
    }
  }, []);

  // Debounced autosave to localStorage.
  useEffect(() => {
    latest.current = rawDoc;
    if (!dirty.current) return;
    const t = setTimeout(flush, 450);
    return () => clearTimeout(t);
  }, [rawDoc, flush]);

  // Never lose the last keystrokes when leaving the page.
  useEffect(() => {
    const onHide = () => flush();
    window.addEventListener("pagehide", onHide);
    window.addEventListener("beforeunload", onHide);
    return () => {
      window.removeEventListener("pagehide", onHide);
      window.removeEventListener("beforeunload", onHide);
      flush();
    };
  }, [flush]);

  const totals = useMemo(() => computeTotals(doc), [doc]);
  const deferredDoc = useDeferredValue(rawDoc);
  const view = useMemo(() => buildDocView(deferredDoc, lang), [deferredDoc, lang]);
  const printView = useMemo(() => buildDocView(rawDoc, lang), [rawDoc, lang]);

  const onDownload = async () => {
    setDownloading(true);
    try {
      flush();
      await downloadPdf(rawDoc);
      toast.success(t("PDF downloaded"));
    } catch (err) {
      console.error(err);
      toast.error(t("Could not generate the PDF. Please try again."));
    } finally {
      setDownloading(false);
    }
  };

  const onPrint = () => {
    flush();
    window.print();
  };

  const onDuplicate = (asType?: InvoiceDocument["type"]) => {
    if (!flush()) return;
    try {
      const copy = duplicateDocument(doc.id, asType);
      if (!copy) return;
      toast.success(asType
        ? t("Converted to invoice {number}", { number: copy.number })
        : t("Duplicated as {number}", { number: copy.number }));
      router.push(`/editor?id=${encodeURIComponent(copy.id)}`);
    } catch (err) {
      toast.error(t(err instanceof StorageError ? err.message : "Could not duplicate the document."));
    }
  };

  const onExport = () => {
    flush();
    downloadJson(buildExport([rawDoc]), exportFileName([rawDoc]));
  };

  const onSaveDefaults = () => {
    try {
      saveProfileFromDocument(rawDoc);
      toast.success(t("Saved as defaults"), {
        description: t("New documents will start with these business, payment, tax, currency and design settings."),
      });
    } catch (err) {
      toast.error(t(err instanceof StorageError ? err.message : "Could not save defaults."));
    }
  };

  const onDelete = () => {
    dirty.current = false;
    deleteDocument(doc.id);
    toast.success(t("Document deleted"));
    router.push("/app");
  };

  return (
    <div className="flex h-dvh flex-col bg-muted/30 print:hidden">
      {/* Top bar */}
      <header className="z-20 flex h-14 shrink-0 items-center gap-2 border-b bg-background/95 px-2 backdrop-blur sm:px-4">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost" size="icon" asChild>
              <Link href="/app" aria-label="Back to documents">
                <ArrowLeft className="rtl:rotate-180" />
              </Link>
            </Button>
          </TooltipTrigger>
          <TooltipContent>All documents</TooltipContent>
        </Tooltip>
        <Link href="/" className="hidden items-center sm:flex" aria-label="InvoiceCraft home">
          <LogoMark className="size-6" />
        </Link>
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold leading-tight">
              {docTypeLabel(doc.type)} <bdi translate="no">{doc.number}</bdi>
            </div>
            <div className="truncate text-xs text-muted-foreground">{doc.client.name ? <bdi translate="no">{doc.client.name}</bdi> : "No client yet"}</div>
          </div>
          <SaveIndicator state={saveState} />
        </div>
        {/* On a phone the number of the invoice needs the room. The button for the design is on the page before. */}
        <div className="flex items-center gap-1 max-[429px]:[&_.ld-design]:hidden!">
          <LanguageMenu />

          <ThemeToggle />
          <Button variant="outline" size="sm" onClick={onPrint} className="hidden sm:inline-flex">
            <Printer /> Print
          </Button>
          <Button size="sm" onClick={onDownload} disabled={downloading}>
            {downloading ? <Loader2 className="animate-spin" /> : <Download />}
            <span className="hidden sm:inline">Download PDF</span>
            <span className="sm:hidden">PDF</span>
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="More actions">
                <MoreVertical />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60">
              <DropdownMenuItem onSelect={onPrint} className="sm:hidden">
                <Printer /> Print
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => onDuplicate()}>
                <Copy /> Duplicate
              </DropdownMenuItem>
              {doc.type !== "invoice" && (
                <DropdownMenuItem onSelect={() => onDuplicate("invoice")}>
                  <FileOutput /> Convert to invoice
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onSelect={onExport}>
                <FileJson /> Export as JSON
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={onSaveDefaults}>
                <Save /> Save as defaults for new documents
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={() => setConfirmDelete(true)}>
                <Trash2 /> Delete document
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      {/* Mobile edit / preview switch */}
      <div className="flex shrink-0 gap-1 border-b bg-background p-1.5 lg:hidden">
        {(["edit", "preview"] as const).map((v) => (
          <button
            key={v}
            type="button"
            onClick={() => setMobileView(v)}
            className={cn(
              "flex flex-1 items-center justify-center gap-1.5 rounded-md py-1.5 text-sm font-medium",
              mobileView === v ? "bg-muted text-foreground" : "text-muted-foreground",
            )}
          >
            {v === "edit" ? <PencilLine className="size-4" /> : <Eye className="size-4" />}
            {v === "edit" ? "Edit" : "Preview"}
          </button>
        ))}
      </div>

      <div className="flex min-h-0 flex-1">
        {/* Form */}
        <main
          className={cn(
            "min-h-0 w-full overflow-y-auto lg:block lg:w-[min(46rem,50%)] lg:shrink-0 lg:border-e",
            mobileView === "edit" ? "block" : "hidden",
          )}
        >
          <div className="mx-auto max-w-2xl space-y-4 p-3 pb-24 sm:p-5">
            <DocumentSection doc={doc} update={update} />
            <BusinessSection doc={doc} update={update} />
            <ClientSection doc={doc} update={update} />
            <LineItemsSection doc={doc} totals={totals} update={update} />
            <TotalsSection doc={doc} totals={totals} update={update} />
            <PaymentSection doc={doc} update={update} />
            <NotesSection doc={doc} update={update} />
            <DesignSection doc={doc} update={update} />
            <FormatSection doc={doc} update={update} />
            <p className="px-1 text-center text-xs text-muted-foreground">
              Saved automatically in this browser only. Nothing is uploaded.
            </p>
          </div>
        </main>

        {/* Preview */}
        <aside
          className={cn(
            "bg-grid min-h-0 flex-1 flex-col overflow-y-auto bg-muted/40 lg:flex",
            mobileView === "preview" ? "flex" : "hidden",
          )}
          aria-label="Document preview"
        >
          <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 border-b bg-background/80 px-4 py-2 backdrop-blur">
            <div className="w-full max-w-xs">
              <TemplatePickerCompact doc={doc} update={update} />
            </div>
            <AccentPicker compact value={doc.accentColor} onChange={(c) => update((d) => ({ ...d, accentColor: c }))} />
          </div>
          <div className="p-4 sm:p-8">
            <ScaledPreview className="mx-auto max-w-[820px]">
              <DocumentHtml view={view} />
            </ScaledPreview>
            <p className="mt-4 text-center text-xs text-muted-foreground">
              A4 preview · the PDF adds page numbers and splits long documents across pages automatically.
            </p>
          </div>
        </aside>
      </div>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle translate="no">
              {t("Delete {type} {number}?", { type: t(docTypeLabel(doc.type).toLowerCase()), number: doc.number })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              This removes it from this browser permanently. Export it as JSON first if you might need it later.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={onDelete} className="bg-destructive text-white hover:bg-destructive/90">
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {createPortal(
        <div id="print-portal" translate="no" dir={printView.rtl ? "rtl" : "ltr"} lang={lang}>
          <div id="print-area">
            <DocumentHtml view={printView} />
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}

function TemplatePickerCompact({ doc, update }: { doc: InvoiceDocument; update: (fn: (d: InvoiceDocument) => InvoiceDocument) => void }) {
  return (
    <div className="grid grid-cols-3 gap-1 rounded-lg bg-muted p-1" role="radiogroup" aria-label="Template">
      {(["modern", "classic", "minimal"] as const).map((t) => (
        <button
          key={t}
          type="button"
          role="radio"
          aria-checked={doc.template === t}
          onClick={() => update((d) => ({ ...d, template: t }))}
          className={cn(
            "min-w-0 rounded-md px-2 py-1 text-xs font-medium wrap-anywhere capitalize transition-colors",
            doc.template === t ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {t}
        </button>
      ))}
    </div>
  );
}

function SaveIndicator({ state }: { state: SaveState }) {
  if (state === "error")
    return (
      <Badge variant="destructive" className="hidden shrink-0 gap-1 sm:inline-flex">
        <CloudOff className="size-3" /> Not saved
      </Badge>
    );
  return (
    <span className="hidden shrink-0 items-center gap-1 text-xs text-muted-foreground sm:inline-flex" aria-live="polite">
      {state === "pending" ? <Loader2 className="size-3 animate-spin" /> : <Check className="size-3" />}
      {state === "pending" ? "Saving…" : "Saved"}
    </span>
  );
}
