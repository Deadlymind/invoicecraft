import type { CSSProperties, ReactNode } from "react";
import type { DocView } from "@/lib/view-model";
import { DocumentSheet } from "./designs";
import "./paper.css";

/** A sheet of paper that is as wide as its place on the page. Text and lines grow and shrink with it. */
export function Paper({ view, className = "", style, children }: { view: DocView; className?: string; style?: CSSProperties; children?: ReactNode }) {
  return (
    <div className={`paper ${className}`} dir="ltr" style={style}>
      <DocumentSheet view={view} />
      {children}
    </div>
  );
}
