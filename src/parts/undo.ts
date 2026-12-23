"use client";

import { useSyncExternalStore } from "react";
import { t } from "@/i18n";
import { toast } from "@/kit";
import { sayWhy } from "./files";

/** A change outside of the editor, such as a deleted document, and the way back from exactly that change. */
interface Step {
  message: string;
  about?: string;
  back: () => void;
}

let steps: readonly Step[] = [];
const listeners = new Set<() => void>();
const keep = (next: readonly Step[]) => {
  steps = next;
  for (const tell of listeners) tell();
};
const listen = (tell: () => void) => {
  listeners.add(tell);
  return () => {
    listeners.delete(tell);
  };
};

interface Details {
  description?: string;
  /** The document it is about. A newer message about the same one takes the place of the older. */
  about?: string;
}

/** Says what happened. The message offers the way back for some seconds, and the keyboard as long as the app is open. */
export function sayWithUndo(text: string, back: () => void, { description, about }: Details = {}): void {
  const step: Step = {
    message: "",
    about,
    back: () => {
      toast.dismiss(step.message);
      try {
        back();
        keep(steps.filter((one) => one !== step));
      } catch (error) {
        sayWhy(error, "Could not save the document.");
      }
    },
  };
  step.message = toast.success(text, { id: about ? `undo-${about}` : undefined, description, action: { label: t("Undo"), onClick: step.back } });
  keep([...steps, step]);
}

/**
 * After everything has been deleted on purpose, nothing of it may come back. And once somebody works on with a
 * document, what was done to it before that stays.
 */
export function forgetUndo(about?: string): void {
  const gone = steps.filter((step) => about === undefined || step.about === about);
  if (!gone.length) return;
  for (const { message } of gone) toast.dismiss(message);
  keep(steps.filter((step) => !gone.includes(step)));
}

/** Takes back the newest change, or undefined when there is none. */
export const useLastUndo = (): (() => void) | undefined =>
  useSyncExternalStore(
    listen,
    () => steps.at(-1),
    () => undefined,
  )?.back;
