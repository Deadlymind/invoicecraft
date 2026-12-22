"use client";

import { type CSSProperties, type KeyboardEvent, type ReactNode, use, useLayoutEffect, useRef, useState } from "react";
import type { Part } from "@/lib/checks";
import { ZERO, parseDecimal } from "@/lib/money";
import type { NumberFormat } from "@/lib/types";
import { breadthOf } from "@/parts/Rolling";
import { ToolsContext } from "./tools";

/** A part of the paper that opens its fields when it is clicked. On paper that is only read it is a plain box. */
export function Region({ part, label, style, children }: { part: Part; label: string; style?: CSSProperties; children: ReactNode }) {
  const tools = use(ToolsContext);
  if (!tools) return <div style={style}>{children}</div>;
  return (
    <div className="paper-region" data-open={tools.active === part || undefined} style={{ ...style, position: "relative" }}>
      {children}
      <button type="button" className="paper-open" data-part={part} aria-label={label} aria-haspopup="dialog" aria-expanded={tools.active === part} onClick={(event) => tools.open(part, event.currentTarget)} />
    </div>
  );
}

interface TypedTextProps {
  /** The text as it is printed. */
  children: string;
  /** Names the field for the keyboard and for tests. */
  field?: string;
  label: string;
  placeholder: string;
  onChange: (text: string) => void;
  onKeyDown?: (event: KeyboardEvent<HTMLTextAreaElement>) => void;
  /** Without line breaks: Enter does not add one, and pasted ones become spaces. */
  single?: boolean;
  /** An empty field stays out of sight until its line is in use. */
  quiet?: boolean;
  style?: CSSProperties;
}

/** Text that is typed on the paper. The field grows with the text, because a hidden copy of it holds the box open. */
export function TypedText({ children, field, label, placeholder, onChange, onKeyDown, single, quiet, style }: TypedTextProps) {
  return (
    <span className="paper-typed" data-quiet={(quiet && !children) || undefined} style={style} data-copy={`${children || placeholder}\u200b`}>
      <textarea
        rows={1}
        data-field={field}
        value={children}
        aria-label={label}
        placeholder={placeholder}
        spellCheck
        dir="auto"
        onKeyDown={(event) => {
          if (single && event.key === "Enter") event.preventDefault();
          onKeyDown?.(event);
        }}
        onChange={(event) => onChange(single ? event.target.value.replace(/\s*[\r\n]+\s*/g, " ") : event.target.value)}
      />
    </span>
  );
}

interface TypedNumberProps {
  /** The number as it was typed. */
  value: string;
  /** The number as it is printed. */
  shown: string;
  label: string;
  onChange: (value: string) => void;
  onKeyDown?: (event: KeyboardEvent<HTMLInputElement>) => void;
  format?: NumberFormat;
  field?: string;
  placeholder?: string;
  className?: string;
  id?: string;
  describedBy?: string;
  /** How much the arrow keys add. Shift adds ten times as much. */
  step?: number;
}

/**
 * A number on the paper. At rest it is printed like every other amount; in use it shows exactly what was
 * typed, all of it selected, so that the first key replaces it. The arrow keys count up and down.
 */
export function TypedNumber({ value, shown, label, onChange, onKeyDown, format, field: name, placeholder, className = "paper-number", id, describedBy, step = 1 }: TypedNumberProps) {
  const field = useRef<HTMLInputElement>(null);
  const [active, setActive] = useState(false);
  const unreadable = value.trim() !== "" && parseDecimal(value, format) === null;

  useLayoutEffect(() => {
    if (active) field.current?.select();
  }, [active]);

  const nudge = (by: number) => {
    const next = (parseDecimal(value, format) ?? ZERO).plus(by);
    const text = (next.isNegative() ? ZERO : next).toFixed();
    onChange(format === "dot-comma" || format === "space-comma" ? text.replace(".", ",") : text);
  };

  return (
    <input
      ref={field}
      id={id}
      data-field={name}
      className={className}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      dir="ltr"
      aria-label={label}
      aria-describedby={describedBy}
      aria-invalid={unreadable || undefined}
      placeholder={placeholder}
      style={breadthOf(active || unreadable ? value : shown)}
      value={active || unreadable ? value : shown}
      onPointerDown={(event) => {
        // The first click takes the whole number, the next one sets the cursor.
        if (event.pointerType !== "mouse" || document.activeElement === event.currentTarget) return;
        event.preventDefault();
        event.currentTarget.focus();
      }}
      onFocus={() => setActive(true)}
      onBlur={() => setActive(false)}
      onChange={(event) => onChange(event.target.value)}
      onKeyDown={(event) => {
        onKeyDown?.(event);
        if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
        if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
        event.preventDefault();
        nudge((event.key === "ArrowUp" ? 1 : -1) * step * (event.shiftKey ? 10 : 1));
      }}
    />
  );
}
