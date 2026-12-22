import type { CSSProperties } from "react";
import type { Letter } from "@/lib/letter";
import type { DocView } from "@/lib/view-model";
import { DISPLAY, Label, Lines, Logo, PaymentCode, pt, Sheet } from "./blocks";
import { CODE, INK, MUTED } from "./tokens";
import "./paper.css";

/** The reminder letter as a sheet on screen. Its PDF is `LetterPdf` in pdf.tsx. */
export function LetterSheet({ view, letter, date, className = "" }: { view: DocView; letter: Letter; date: string; className?: string }) {
  const ledger = view.template === "ledger";
  const ink = INK[view.template];
  const body: CSSProperties = { fontSize: pt(10), lineHeight: 1.55, color: ink };
  const heading: CSSProperties = ledger ? { fontFamily: DISPLAY, fontWeight: 700, fontSize: pt(15), lineHeight: 1.25, color: ink } : { fontWeight: 700, fontSize: pt(13), lineHeight: 1.25, color: ink };
  const quiet: CSSProperties = { fontSize: pt(8.5), color: MUTED };
  return (
    <div className={`paper ${className}`} dir="ltr">
      <Sheet view={view}>
        <Logo src={view.logo} maxHeight={52} maxWidth={170} />
        <div style={{ ...heading, marginTop: view.logo ? pt(8) : 0, marginBottom: pt(2) }}>
          <bdi>{view.business.name}</bdi>
        </div>
        <Lines lines={view.business.lines} style={quiet} />
        <div style={{ display: "flex", justifyContent: "space-between", gap: pt(24), marginTop: pt(34), borderTop: ledger ? `${pt(1.2)} solid ${ink}` : undefined, paddingTop: ledger ? pt(9) : 0 }}>
          <div>
            <div style={{ fontWeight: 600, fontSize: pt(10.5), color: ink }}>
              <bdi>{view.client.name}</bdi>
            </div>
            <Lines lines={view.client.lines} style={{ ...quiet, fontSize: pt(9) }} />
          </div>
          <div style={{ color: ink, flex: "none" }}>{date}</div>
        </div>
        <div style={{ ...heading, marginTop: pt(34) }}>{letter.subject}</div>
        <div style={{ ...body, marginTop: pt(14) }}>{letter.greeting}</div>
        {letter.paragraphs.map((paragraph) => (
          <div key={paragraph} style={{ ...body, marginTop: pt(10) }}>
            {paragraph}
          </div>
        ))}
        <div style={{ ...body, marginTop: pt(20) }}>{letter.closing}</div>
        <Lines lines={letter.sender.split("\n")} style={body} />
        {view.code && (
          <div style={{ display: "flex", gap: pt(14), marginTop: pt(34) }}>
            <div style={{ width: pt(CODE), flex: "none" }}>
              <PaymentCode code={view.code} />
              <div style={{ fontSize: pt(7.5), color: MUTED, textAlign: "center", marginTop: pt(4) }}>{view.copy.scan}</div>
            </div>
            <div style={{ minWidth: 0 }}>
              <Label view={view}>{view.copy.payment}</Label>
              {view.payment.map((entry) => (
                <div key={entry.label} style={{ fontSize: pt(8.5), lineHeight: 1.5 }}>
                  <span style={{ color: MUTED }}>{entry.label}</span> <bdi>{entry.value}</bdi>
                </div>
              ))}
            </div>
          </div>
        )}
      </Sheet>
    </div>
  );
}
