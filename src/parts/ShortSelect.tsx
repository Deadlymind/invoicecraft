import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";

interface Props {
  label: string;
  /** The short text at rest, such as "EUR". The open list has the long names. */
  shown: string;
  value: string;
  onValue: (value: string) => void;
  children: ReactNode;
}

/** A choice that takes no more room than its short text. The real field lies invisibly on top of it. */
export function ShortSelect({ label, shown, value, onValue, children }: Props) {
  return (
    <span className="short-select">
      <span aria-hidden="true">{shown}</span>
      <ChevronDown size={15} strokeWidth={2.2} aria-hidden="true" />
      <select aria-label={label} value={value} onChange={(event) => onValue(event.target.value)}>
        {children}
      </select>
    </span>
  );
}
