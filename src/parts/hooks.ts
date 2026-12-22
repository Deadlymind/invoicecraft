"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import { appWords, english, loadWords, onWords, wordsAtHand, type Words } from "@/lib/words";
import { todayIso } from "@/lib/dates";
import { useLocale } from "@/use-locale";

/** Whether a media query matches. Always false in the first picture that comes from the server. */
export function useMedia(query: string): boolean {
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
