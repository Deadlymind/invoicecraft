// Finds words and numbers that do not fit into their place.
import type { Page } from "@playwright/test";

/** Words that are taken apart at the end of a line. */
export const torn = (page: Page, scope: string): Promise<string[]> =>
  page.evaluate((scope) => {
    const found = new Set<string>();
    for (const root of document.querySelectorAll<HTMLElement>(scope)) {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        let at = 0;
        for (const word of (node.nodeValue ?? "").split(/(\s+)/)) {
          const range = document.createRange();
          range.setStart(node, at);
          range.setEnd(node, at + word.length);
          at += word.length;
          if (word.trim() && new Set([...range.getClientRects()].map((box) => Math.round(box.top))).size > 1) found.add(word);
        }
      }
    }
    return [...found];
  }, scope);

/** Texts that are wider than the box they stand in, fields and lists that show only a part of what is chosen, and parts that have to be moved sideways. */
export const cut = (page: Page, scope: string): Promise<string[]> =>
  page.evaluate((scope) => {
    const found = new Set<string>();
    const pen = document.createElement("canvas").getContext("2d");
    /** Only there for screen readers, such as the head of a table that is a list on a phone. */
    const unseen = (element: HTMLElement): boolean => {
      for (let up: HTMLElement | null = element; up; up = up.parentElement) if (up.offsetWidth <= 1 && getComputedStyle(up).overflowX !== "visible") return true;
      return false;
    };
    for (const root of document.querySelectorAll<HTMLElement>(scope)) {
      for (const field of root.querySelectorAll("input")) {
        if (field.clientWidth && field.scrollWidth > field.clientWidth + 1) found.add(`${field.getAttribute("aria-label") ?? field.labels?.[0]?.textContent}: ${field.value}`);
      }
      for (const element of [root, ...root.querySelectorAll<HTMLElement>("*")]) {
        if (element.clientWidth && element.scrollWidth > element.clientWidth + 1 && /^(auto|scroll)$/.test(getComputedStyle(element).overflowX)) found.add(`${element.className || element.tagName} moves sideways`);
      }
      for (const list of root.querySelectorAll("select")) {
        const style = getComputedStyle(list);
        const chosen = list.selectedOptions[0]?.text ?? "";
        if (!pen || !list.clientWidth || style.opacity === "0") continue;
        pen.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
        const needed = pen.measureText(chosen).width + parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
        if (needed > list.clientWidth + 1) found.add(`${chosen} in a list`);
      }
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (!node.nodeValue?.trim() || !(node.parentElement instanceof HTMLElement) || node.parentElement.closest("select, textarea, .visually-hidden, .reel") || unseen(node.parentElement)) continue;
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
