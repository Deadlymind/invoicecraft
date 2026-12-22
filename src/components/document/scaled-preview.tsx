"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/** A4 width at 96 dpi. */
export const SHEET_PX = 793.7;

/**
 * Renders a full-size A4 sheet and scales it down to fit the available width.
 * The wrapper height follows the sheet so long documents scroll naturally.
 */
export function ScaledPreview({
  children,
  className,
  maxScale = 1,
}: {
  children: ReactNode;
  className?: string;
  maxScale?: number;
}) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ scale: number; height: number } | null>(null);

  useEffect(() => {
    const o = outer.current;
    const i = inner.current;
    if (!o || !i) return;
    const measure = () => {
      const scale = Math.min(maxScale, o.clientWidth / SHEET_PX);
      setSize({ scale, height: i.offsetHeight * scale });
    };
    const ro = new ResizeObserver(measure);
    ro.observe(o);
    ro.observe(i);
    return () => ro.disconnect();
  }, [maxScale]);

  return (
    <div ref={outer} dir="ltr" className={cn("w-full", className)}>
      <div
        style={{
          height: size ? size.height : undefined,
          width: size ? SHEET_PX * size.scale : "100%",
          margin: "0 auto",
          overflow: "hidden",
          visibility: size ? "visible" : "hidden",
        }}
        className="doc-paper rounded-[2px] bg-white"
      >
        <div ref={inner} style={{ width: SHEET_PX, transform: `scale(${size?.scale ?? 1})`, transformOrigin: "top left" }}>
          {children}
        </div>
      </div>
    </div>
  );
}
