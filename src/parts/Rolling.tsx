import type { CSSProperties } from "react";
import { breadth } from "@/paper/measure";

/** How wide a number is, in parts of its size. The style sheet makes a long one smaller with it: see .fits. */
export const breadthOf = (number: string) => ({ "--breadth": Math.max(0.68, breadth(number)).toFixed(2) }) as CSSProperties;

/** An amount in a line or table. It is read from left to right, also where the words run the other way. */
export const Amount = ({ children }: { children: string }) => <bdi dir="ltr">{children}</bdi>;

const DIGITS = "0\n1\n2\n3\n4\n5\n6\n7\n8\n9";

/**
 * An amount whose digits roll to their new value, like the wheels of a till. Places are counted from the right,
 * so when 99 becomes 100 the ones and tens stay where they are and a hundred joins them.
 */
export function Rolling({ value, className = "" }: { value: string; className?: string }) {
  const letters = Array.from(value);
  return (
    <span className={`rolling ${className}`} style={breadthOf(value)} dir="ltr" translate="no">
      <span className="visually-hidden">{value}</span>
      <span className="rolling-face" aria-hidden="true">
        {letters.map((letter, i) => {
          const place = letters.length - i;
          if (!/^\d$/.test(letter)) return <span key={`${place}${letter}`}>{letter}</span>;
          return (
            <span key={place} className="reel">
              <span style={{ "--digit": letter } as CSSProperties}>{DIGITS}</span>
            </span>
          );
        })}
      </span>
    </span>
  );
}
