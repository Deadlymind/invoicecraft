"use client";

import { Trash2 } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { plural, t } from "@/i18n";
import { toast } from "@/kit";
import { clearAllData, numbersInUse, useDocuments, useHydrated, useSavedProfile } from "@/lib/store";
import { Dialog } from "@/parts/Dialog";
import { forgetUndo } from "@/parts/undo";
import { useLocale } from "@/use-locale";

/** Deletes the documents and defaults of this browser, after asking. Those of the classic design as well, and it says so. */
export function ClearWork() {
  useLocale();
  // A document that was deleted here can still be in the classic design.
  const mine = useDocuments().length;
  const count = useHydrated() ? numbersInUse().length : mine;
  const defaults = useSavedProfile();
  const nothing = !count && !defaults;
  const [asking, setAsking] = useState(false);
  const after = useRef<HTMLAnchorElement>(null);
  return (
    <>
      {nothing ? (
        <p>Nothing is saved in this browser.</p>
      ) : (
        <>
          <p translate="no">{count ? plural(count, "There is {count} document in this browser.", "There are {count} documents in this browser.") : t("There are no documents in this browser.")}</p>
          <p>This deletes them in both designs, together with your saved defaults. It cannot be undone, so download a backup first if you may need them.</p>
        </>
      )}
      <div className="article-actions" style={{ marginTop: 16 }}>
        <button type="button" className="btn btn-small" disabled={nothing} onClick={() => setAsking(true)}>
          <Trash2 size={18} strokeWidth={1.9} aria-hidden="true" />
          Clear saved work
        </button>
        <Link href="/app/" className="btn btn-small" ref={after}>
          My documents
        </Link>
      </div>
      {asking && (
        <Dialog
          title="Clear saved work"
          onClose={() => setAsking(false)}
          footer={
            <>
              <button
                type="button"
                className="btn btn-main"
                onClick={() => {
                  clearAllData();
                  forgetUndo();
                  setAsking(false);
                  toast.success(t("Cleared the saved work"));
                  // The button that opened this has nothing left to do and cannot take the keyboard back.
                  window.setTimeout(() => after.current?.focus());
                }}
              >
                Delete everything
              </button>
              <button type="button" className="btn" onClick={() => setAsking(false)}>
                Keep it
              </button>
            </>
          }
        >
          <p translate="no">{count ? plural(count, "{count} document and your saved defaults will be deleted from this browser.", "{count} documents and your saved defaults will be deleted from this browser.") : t("Your saved defaults will be deleted from this browser.")}</p>
          <p>The classic design loses them as well.</p>
        </Dialog>
      )}
    </>
  );
}
