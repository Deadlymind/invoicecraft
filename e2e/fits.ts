// Finds words and numbers that do not fit into their place.
import type { Page } from "@playwright/test";

/** Texts that are wider than the box they stand in, and fields that show only a part of their number. */
export const cut = (page: Page, scope: string): Promise<string[]> =>
  page.evaluate((scope) => {
    const found = new Set<string>();
    for (const root of document.querySelectorAll<HTMLElement>(scope)) {
      for (const field of root.querySelectorAll("input")) {
        if (field.clientWidth && field.scrollWidth > field.clientWidth + 1) found.add(`${field.getAttribute("aria-label")}: ${field.value}`);
      }
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (!node.nodeValue?.trim() || !(node.parentElement instanceof HTMLElement) || node.parentElement.closest("select, textarea, .visually-hidden, .reel")) continue;
        let box: HTMLElement = node.parentElement;
        while (box !== root && box.parentElement && /^(inline|contents)$/.test(getComputedStyle(box).display)) box = box.parentElement;
        const range = document.createRange();
        range.selectNodeContents(node);
        const text = range.getBoundingClientRect();
        const room = box.getBoundingClientRect();
        if (text.width && (text.left < room.left - 1.5 || text.right > room.right + 1.5)) found.add(node.nodeValue.trim().slice(0, 60));
      }
      // Rolling digits stand in boxes of their own, so the whole number is compared with its place.
      for (const number of root.querySelectorAll<HTMLElement>(".rolling")) {
        const place = number.parentElement?.getBoundingClientRect();
        const { left, right, width } = number.getBoundingClientRect();
        if (place && width && (left < place.left - 1.5 || right > place.right + 1.5)) found.add(number.querySelector(".visually-hidden")?.textContent ?? "a number");
      }
    }
    return [...found].slice(0, 12);
  }, scope);
