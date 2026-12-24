"use client";

import { type RefCallback, type RefObject, useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { appWords, english, loadWords, onWords, wordsAtHand, type Words } from "@/lib/words";
import { todayIso } from "@/lib/dates";
import { useLocale } from "@/use-locale";

/** Whether a media query matches. Always false in the first picture that comes from the server. */
function useMedia(query: string): boolean {
  const subscribe = useCallback(
    (tell: () => void) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", tell);
      return () => list.removeEventListener("change", tell);
    },
    [query],
  );
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => false);
}

export const usePhone = (): boolean => useMedia("(max-width: 860px)");

/** Tells whether an element has become taller than its width times `ratio`, such as a sheet that no longer fits a page. */
export function useTallerThan(ratio: number): [RefCallback<HTMLElement>, boolean] {
  const [taller, setTaller] = useState(false);
  const watch = useCallback(
    (element: HTMLElement | null) => {
      if (!element) return;
      const observer = new ResizeObserver(() => {
        const sheet = element.firstElementChild ?? element;
        setTaller(sheet.scrollHeight > sheet.clientWidth * ratio + 4);
      });
      observer.observe(element);
      return () => observer.disconnect();
    },
    [ratio],
  );
  return [watch, taller];
}

/** What helps a table that is too wide, the mildest first. 1: closer together, 2: dates on two lines as well, 3: very long words are taken apart. */
const TIGHT = ["1", "1 2", "3", "1 3", "1 2 3"];

/** For the box of a table. While the table is wider than its place, the box gets `data-tight` with the first of TIGHT that is enough. */
export function useTight(): RefObject<HTMLDivElement | null> {
  const box = useRef<HTMLDivElement>(null);
  const look = useCallback(() => {
    const element = box.current;
    if (!element) return;
    delete element.dataset.tight;
    for (const step of TIGHT) {
      if (element.scrollWidth <= element.clientWidth) return;
      element.dataset.tight = step;
    }
  }, []);
  // After every change of the rows, and when the window or the letters change.
  useLayoutEffect(() => {
    look();
  });
  useEffect(() => {
    addEventListener("resize", look);
    void document.fonts.ready.then(look);
    return () => removeEventListener("resize", look);
  }, [look]);
  return box;
}

/** Whether an element is still below the lower edge of the window. */
export function useStillBelow(): [RefCallback<HTMLElement>, boolean] {
  const [below, setBelow] = useState(false);
  const watch = useCallback((element: HTMLElement | null) => {
    if (!element) return;
    const observer = new IntersectionObserver((entries) => {
      // While a page starts, several reports can arrive at once, and only the last one is true.
      const entry = entries[entries.length - 1];
      setBelow(!entry.isIntersecting && entry.boundingClientRect.top > 0);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [watch, below];
}

function everyMinute(tell: () => void) {
  const timer = window.setInterval(tell, 60_000);
  return () => window.clearInterval(timer);
}
/** Today on the clock of the visitor. The page from the server was built on another day, so it starts with that one. */
export function useToday(built = ""): string {
  return useSyncExternalStore(everyMinute, todayIso, () => built);
}

const listen = (tell: () => void) => {
  const stop = onWords(tell);
  window.addEventListener("loadout-language", tell);
  return () => {
    stop();
    window.removeEventListener("loadout-language", tell);
  };
};
/**
 * The words for a document in the given language, and those of the app until they have arrived.
 * An empty language means the document speaks the language of the app.
 */
export function useWords(lang: string): Words {
  // Loading is repeated after the language of the app has changed, because then other words may be missing.
  const appLanguage = useLocale();
  useEffect(() => {
    if (lang && !wordsAtHand(lang)) loadWords(lang).catch(() => undefined);
  }, [lang, appLanguage]);
  return useSyncExternalStore(listen, () => wordsAtHand(lang) ?? appWords(), () => english);
}
