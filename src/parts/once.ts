let last = { about: "", at: 0 };

/**
 * True for the second click of a double click, and for a key that is held down: the same wish again before the page
 * has had the time to answer. Every one of them would make another document.
 */
export function isRepeated(about: string): boolean {
  const at = performance.now();
  const again = last.about === about && at - last.at < 700;
  last = { about, at };
  return again;
}
