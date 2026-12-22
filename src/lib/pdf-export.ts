"use client";

import { isCovered } from "@/paper/letters";
import type { PrintJob } from "@/paper/press";
import type { Delivery, Order } from "@/paper/press.worker";
import type { Letter } from "./letter";
import type { InvoiceDocument } from "./types";
import { buildDocView } from "./view-model";
import { appWords, type Words } from "./words";

function measureImage(src: string): Promise<{ width: number; height: number } | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

let press: Worker | null = null;
let last = 0;
const waiting = new Map<number, { done: (file: Blob) => void; fail: (why: Error) => void }>();

/** Everybody who waits is told, and the next PDF tries a new worker. */
function giveUp(): void {
  press?.terminate();
  press = null;
  for (const { fail } of waiting.values()) fail(new Error("The worker did not start."));
  waiting.clear();
}

/** The worker brings the large PDF library along, so that the page never has to load it. */
function start(): Worker {
  if (press) return press;
  press = new Worker(new URL("../paper/press.worker.ts", import.meta.url), { type: "module" });
  press.onerror = giveUp;
  press.onmessage = ({ data }: MessageEvent<Delivery>) => {
    const one = waiting.get(data.id);
    waiting.delete(data.id);
    if ("file" in data) one?.done(data.file);
    else one?.fail(new Error(data.problem));
  };
  return press;
}

/** Gets everything ready ahead of time, for example when the pointer reaches the button. */
export function warmUpPdf(): void {
  try {
    start();
  } catch {
    // A browser without workers makes the PDF on the page.
  }
}

async function make(job: PrintJob): Promise<Blob> {
  // Letters that none of the embedded fonts has are drawn by the browser, and only the page itself can do that.
  if (isCovered(JSON.stringify({ ...job, view: { ...job.view, logo: "" } }))) {
    try {
      const worker = start();
      return await new Promise<Blob>((done, fail) => {
        last += 1;
        waiting.set(last, { done, fail });
        worker.postMessage({ id: last, job } satisfies Order);
      });
    } catch {
      // Once more on the page. If it cannot be done at all, that says why.
    }
  } else {
    await document.fonts.load('16px "Loadout Script"', "عہअক").catch(() => []);
  }
  const { print } = await import("@/paper/press");
  return print(job);
}

async function jobFor(doc: InvoiceDocument, words: Words): Promise<PrintJob> {
  const view = buildDocView(doc, words);
  return { view, logo: view.logo ? await measureImage(view.logo) : null, fonts: `${window.location.origin}/fonts` };
}

/** Builds the PDF of a document entirely in the browser. */
export const documentPdf = async (doc: InvoiceDocument, words: Words = appWords()): Promise<Blob> => make(await jobFor(doc, words));

export const letterPdf = async (doc: InvoiceDocument, letter: Letter, date: string, words: Words = appWords()): Promise<Blob> => make({ ...(await jobFor(doc, words)), letter: { letter, date } });
