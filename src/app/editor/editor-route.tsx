"use client";

import { t } from "@/i18n";
import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { LogoMark } from "@/components/brand";
import { addDaysIso, todayIso } from "@/lib/dates";
import { nextDocumentNumber, sampleDocument } from "@/lib/defaults";
import { newId } from "@/lib/ids";
import { StorageError, getDocuments, getProfile, newDocument, saveDocument } from "@/lib/store";
import type { DocumentType, InvoiceDocument } from "@/lib/types";

// The editor reads localStorage on first render, so it only ever renders in the browser.
const Editor = dynamic(() => import("@/components/editor/editor"), {
  ssr: false,
  loading: () => <EditorSkeleton />,
});

export function EditorSkeleton() {
  return (
    <div className="flex min-h-dvh items-center justify-center">
      <LogoMark className="size-10 animate-pulse" />
    </div>
  );
}

export function EditorRoute() {
  const params = useSearchParams();
  const id = params.get("id");
  if (!id) return <CreateDocument kind={params.get("new")} />;
  return <Editor key={id} id={id} />;
}

function buildNew(kind: string | null): InvoiceDocument {
  if (kind === "sample") {
    const profile = getProfile();
    const issueDate = todayIso();
    const sample = sampleDocument(profile.template, profile.accentColor);
    const now = new Date().toISOString();
    return {
      ...sample,
      id: newId(),
      status: "draft",
      number: nextDocumentNumber("invoice", getDocuments()),
      issueDate,
      dueDate: addDaysIso(issueDate, 14),
      items: sample.items.map((it) => ({ ...it, id: newId() })),
      createdAt: now,
      updatedAt: now,
    };
  }
  const type: DocumentType = kind === "quote" || kind === "proforma" ? kind : "invoice";
  return newDocument(type);
}

/** Creates a document (e.g. from a landing-page link) and opens it. */
function CreateDocument({ kind }: { kind: string | null }) {
  const router = useRouter();
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    try {
      const doc = saveDocument(buildNew(kind));
      router.replace(`/editor?id=${encodeURIComponent(doc.id)}`);
    } catch (err) {
      toast.error(t(err instanceof StorageError ? err.message : "Could not create the document."));
      router.replace("/app");
    }
  }, [kind, router]);
  return <EditorSkeleton />;
}
