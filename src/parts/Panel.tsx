"use client";

import { X } from "lucide-react";
import { type ReactNode, useEffect, useId, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { Dialog } from "./Dialog";
import { usePhone } from "./hooks";

interface PanelProps {
  title: string;
  /** What it belongs to. The panel opens next to it. */
  anchor: HTMLElement;
  onClose: () => void;
  children: ReactNode;
}

/** Fields for one part of the paper: beside that part on a large screen, and as a sheet from below on a phone. */
export function Panel(props: PanelProps) {
  const phone = usePhone();
  return phone ? (
    <Dialog title={props.title} onClose={props.onClose}>
      {props.children}
    </Dialog>
  ) : (
    <Beside {...props} />
  );
}

const GAP = 10;
const EDGE = 12;

/** Next to the part, without covering it and without leaving the window, whichever side has the room. */
function place(panel: HTMLElement, anchor: HTMLElement): void {
  const at = anchor.getBoundingClientRect();
  const { offsetWidth: width, offsetHeight: height } = panel;
  const roomX = (left: number) => Math.max(EDGE, Math.min(left, innerWidth - width - EDGE));
  const roomY = (top: number) => Math.max(EDGE, Math.min(top, innerHeight - height - EDGE));
  const starts = document.documentElement.dir === "rtl" ? at.right - width : at.left;
  let left = roomX(starts);
  let top = at.bottom + GAP;
  if (top + height > innerHeight - EDGE) {
    if (at.top - GAP - height >= EDGE) top = at.top - GAP - height;
    else if (at.left - GAP - width >= EDGE) [left, top] = [at.left - GAP - width, roomY(at.top)];
    else if (at.right + GAP + width <= innerWidth - EDGE) [left, top] = [at.right + GAP, roomY(at.top)];
    else top = roomY(top);
  }
  // Measured from the page, so that it stays with the paper while the page scrolls.
  panel.style.left = `${left + scrollX}px`;
  panel.style.top = `${top + scrollY}px`;
}

function Beside({ title, anchor, onClose, children }: PanelProps) {
  const panel = useRef<HTMLDivElement>(null);
  const heading = useId();

  useLayoutEffect(() => {
    const element = panel.current;
    if (!element) return;
    element.showPopover();
    place(element, anchor);
    element.querySelector<HTMLElement>(".panel-body :is(input, select, textarea, button)")?.focus({ preventScroll: true });
  }, [anchor]);

  useEffect(() => {
    const element = panel.current;
    if (!element) return;
    const again = () => place(element, anchor);
    window.addEventListener("resize", again);
    return () => window.removeEventListener("resize", again);
  }, [anchor]);

  return createPortal(
    <div
      ref={panel}
      popover="auto"
      role="dialog"
      aria-labelledby={heading}
      className="panel"
      onToggle={(event) => {
        // A pop-up inside this one closes with the same event, which bubbles up in React.
        if (event.target === event.currentTarget && event.newState === "closed") onClose();
      }}
    >
      <div className="panel-head">
        <h2 id={heading}>{title}</h2>
        <button type="button" className="icon-button" aria-label="Close" onClick={() => panel.current?.hidePopover()}>
          <X size={19} strokeWidth={1.9} aria-hidden="true" />
        </button>
      </div>
      <div className="panel-body">{children}</div>
    </div>,
    document.body,
  );
}
