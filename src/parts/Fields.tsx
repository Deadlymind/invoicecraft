"use client";

import { type ComponentProps, type ReactNode, useId } from "react";
import { t } from "@/i18n";
import { formatQuantity, isValidDecimal, parseDecimal } from "@/lib/money";
import type { NumberFormat } from "@/lib/types";

interface FieldProps {
  label: string;
  hint?: ReactNode;
  /** Says what is wrong and how to put it right. */
  problem?: string | null;
  /** Takes the whole width of its group. */
  full?: boolean;
}

function Frame({ label, hint, problem, full, id, children }: FieldProps & { id: string; children: ReactNode }) {
  return (
    <div className={full ? "field full" : "field"}>
      <label htmlFor={id}>{label}</label>
      {children}
      {problem ? (
        <span id={`${id}-note`} className="problem" role="status">
          {problem}
        </span>
      ) : (
        hint && (
          <span id={`${id}-note`} className="hint">
            {hint}
          </span>
        )
      )}
    </div>
  );
}

type TextFieldProps = FieldProps & Omit<ComponentProps<"input">, "onChange" | "value"> & { value: string; onValue: (value: string) => void };
export function TextField({ label, hint, problem, full, value, onValue, ...input }: TextFieldProps) {
  const id = useId();
  return (
    <Frame {...{ label, hint, problem, full, id }}>
      <input {...input} id={id} className="control" value={value} onChange={(event) => onValue(event.target.value)} aria-invalid={problem ? true : undefined} aria-describedby={problem || hint ? `${id}-note` : undefined} />
    </Frame>
  );
}

/** Says when a number does not count as it may be meant: nothing for "ten", and 1234 for "1,23,4". */
function doubtOf(typed: string, format?: NumberFormat): string | null {
  if (isValidDecimal(typed, format)) return null;
  const value = parseDecimal(typed, format);
  return value ? t("This counts as {number}.", { number: formatQuantity(value, format ?? "comma-dot") }) : t("This is not a number.");
}

/** A number as people type it. */
export function NumberField({ format, problem, ...field }: TextFieldProps & { format?: NumberFormat }) {
  return <TextField inputMode="decimal" autoComplete="off" dir="ltr" placeholder="0" {...field} problem={doubtOf(field.value, format) ?? problem} />;
}

type AreaFieldProps = FieldProps & Omit<ComponentProps<"textarea">, "onChange" | "value"> & { value: string; onValue: (value: string) => void };
export function AreaField({ label, hint, problem, full = true, value, onValue, ...input }: AreaFieldProps) {
  const id = useId();
  return (
    <Frame {...{ label, hint, problem, full, id }}>
      <textarea {...input} id={id} className="control" value={value} onChange={(event) => onValue(event.target.value)} aria-describedby={problem || hint ? `${id}-note` : undefined} />
    </Frame>
  );
}

type SelectFieldProps<T extends string> = FieldProps & { value: T; onValue: (value: T) => void; options: readonly { value: T; label: string }[]; /** The labels are names or are translated already. */ asWritten?: boolean };
export function SelectField<T extends string>({ label, hint, problem, full, value, onValue, options, asWritten }: SelectFieldProps<T>) {
  const id = useId();
  return (
    <Frame {...{ label, hint, problem, full, id }}>
      <select id={id} className="control" value={value} translate={asWritten ? "no" : undefined} aria-describedby={problem || hint ? `${id}-note` : undefined} onChange={(event) => onValue(event.target.value as T)}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </Frame>
  );
}

export function Switch({ label, checked, onValue, disabled }: { label: string; checked: boolean; onValue: (checked: boolean) => void; disabled?: boolean }) {
  return (
    <label className="switch">
      <span>{label}</span>
      <input type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={(event) => onValue(event.target.checked)} />
    </label>
  );
}

export function Segments<T extends string>({ label, value, onValue, options }: { label: string; value: T; onValue: (value: T) => void; options: readonly { value: T; label: string }[] }) {
  const name = useId();
  return (
    <fieldset className="segments">
      <legend className="visually-hidden">{label}</legend>
      {options.map((option) => (
        <label key={option.value}>
          <input type="radio" name={name} value={option.value} checked={option.value === value} onChange={() => onValue(option.value)} />
          <span>{option.label}</span>
        </label>
      ))}
    </fieldset>
  );
}
