/* eslint-disable @next/next/no-img-element -- logos are local data URLs */
import type { CSSProperties, ReactNode } from "react";
import { onAccent, tint, type DocView } from "@/lib/view-model";
import { BORDER, COLS, FONT_SANS, FONT_SERIF, HAIRLINE, INK, MARGIN, MUTED, SUBTLE, TEXT } from "./tokens";

const pt = (n: number) => `${n}pt`;
const fontStack = (f: string) => `"${f}", ${f.includes("Serif") ? "Georgia, serif" : "system-ui, sans-serif"}`;

type Variant = "modern" | "classic" | "minimal";

/* ------------------------------------------------------------------ */
/* Shared building blocks                                              */
/* ------------------------------------------------------------------ */

function Lines({ lines, style }: { lines: string[]; style?: CSSProperties }) {
  return (
    <>
      {lines.map((l, i) => (
        <div key={i} style={style}>
          {l}
        </div>
      ))}
    </>
  );
}

function MultiLine({ text, style }: { text: string; style?: CSSProperties }) {
  return <div style={{ whiteSpace: "pre-wrap", ...style }}>{text}</div>;
}

function ItemsTable({ view, variant }: { view: DocView; variant: Variant }) {
  const { columns } = view;
  const accent = view.accent;
  const headerStyle: CSSProperties =
    variant === "modern"
      ? { background: accent, color: onAccent(accent), borderRadius: pt(3) }
      : variant === "classic"
        ? { borderTop: `1pt solid ${INK}`, borderBottom: `1pt solid ${INK}`, color: INK }
        : { borderBottom: `1pt solid ${INK}`, color: MUTED };
  const cell = (w: number | undefined, align: "left" | "right" = "right"): CSSProperties => ({
    width: w ? pt(w) : undefined,
    flex: w ? "none" : 1,
    textAlign: view.rtl && align === "left" ? "right" : align,
    direction: align === "right" ? "ltr" : undefined,
    paddingLeft: pt(6),
    paddingRight: pt(6),
    minWidth: 0,
  });
  const headCellText: CSSProperties = {
    fontSize: pt(view.lang === "en" ? 7.5 : 7),
    fontWeight: 600,
    textTransform: "uppercase",
    letterSpacing: view.lang === "en" ? pt(variant === "classic" ? 1 : 0.6) : "normal",
  };
  return (
    <div className="doc-table" style={{ marginTop: pt(22) }}>
      <div style={{ display: "flex", padding: `${pt(7)} 0`, ...headerStyle, ...headCellText }}>
        <div style={cell(undefined, "left")}>{view.copy.description}</div>
        <div style={cell(COLS.qty)}>{view.copy.quantity}</div>
        {columns.unit && <div style={cell(COLS.unit, "left")}>{view.copy.unit}</div>}
        <div style={cell(COLS.price)}>{view.copy.price}</div>
        {columns.discount && <div style={cell(COLS.discount)}>{view.copy.discount}</div>}
        {columns.tax && <div style={cell(COLS.tax)}>{view.copy.tax}</div>}
        <div style={cell(COLS.amount)}>{view.copy.amount}</div>
      </div>
      {view.items.map((it, i) => (
        <div
          key={it.id}
          className="doc-row"
          style={{
            display: "flex",
            padding: `${pt(8)} 0`,
            borderBottom: `${variant === "minimal" ? 0.75 : 0.75}pt solid ${variant === "classic" ? BORDER : HAIRLINE}`,
            background: variant === "modern" && i % 2 === 1 ? "#fafafa" : undefined,
            fontSize: pt(9),
            color: TEXT,
          }}
        >
          <div style={cell(undefined, "left")}>
            <div style={{ fontWeight: 500, color: INK, overflowWrap: "anywhere" }}>{it.description || " "}</div>
            {it.details && (
              <MultiLine text={it.details} style={{ color: MUTED, fontSize: pt(8), marginTop: pt(2), overflowWrap: "anywhere" }} />
            )}
          </div>
          <div style={cell(COLS.qty)}>{it.quantity}</div>
          {columns.unit && <div style={{ ...cell(COLS.unit, "left"), color: MUTED }}>{it.unit}</div>}
          <div style={cell(COLS.price)}>{it.unitPrice}</div>
          {columns.discount && <div style={cell(COLS.discount)}>{it.discount}</div>}
          {columns.tax && <div style={cell(COLS.tax)}>{it.tax}</div>}
          <div style={{ ...cell(COLS.amount), fontWeight: 500, color: INK }}>{it.amount}</div>
        </div>
      ))}
      {view.items.length === 0 && (
        <div style={{ padding: `${pt(14)} ${pt(6)}`, color: SUBTLE, fontSize: pt(9) }}>{view.copy.empty}</div>
      )}
    </div>
  );
}

function Summary({ view, variant }: { view: DocView; variant: Variant }) {
  const accent = view.accent;
  return (
    <div className="doc-keep" style={{ display: "flex", justifyContent: "flex-end", marginTop: pt(14) }}>
      <div style={{ width: pt(236) }}>
        {view.summary.map((row, i) => {
          const isTotal = row.kind === "total";
          const isBalance = row.kind === "balance";
          let style: CSSProperties = {
            display: "flex",
            justifyContent: "space-between",
            gap: pt(12),
            padding: `${pt(4)} ${pt(6)}`,
            fontSize: pt(9),
            color: row.kind === "muted" ? MUTED : TEXT,
          };
          if (isTotal && variant === "modern") {
            style = { ...style, background: accent, color: onAccent(accent), fontWeight: 700, fontSize: pt(11), padding: `${pt(8)} ${pt(8)}`, borderRadius: pt(3), marginTop: pt(6) };
          } else if (isTotal && variant === "classic") {
            style = { ...style, borderTop: `1pt solid ${INK}`, borderBottom: `2.5pt double ${INK}`, fontWeight: 700, fontSize: pt(11), color: INK, padding: `${pt(7)} ${pt(6)}`, marginTop: pt(6) };
          } else if (isTotal) {
            style = { ...style, borderTop: `1pt solid ${INK}`, fontWeight: 600, fontSize: pt(10), color: INK, padding: `${pt(9)} ${pt(6)} ${pt(4)}`, marginTop: pt(6) };
          } else if (isBalance) {
            style = { ...style, fontWeight: 700, fontSize: pt(10.5), color: variant === "classic" ? INK : accent, paddingTop: pt(6) };
          }
          return (
            <div key={i} style={style}>
              <span>{row.label}</span>
              <span style={isTotal && variant === "minimal" ? { color: accent, fontSize: pt(15), fontWeight: 600 } : undefined}>
                <bdi dir="ltr">{row.value}</bdi>
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function SectionLabel({ children, variant, accent }: { children: ReactNode; variant: Variant; accent: string }) {
  const style: CSSProperties =
    variant === "classic"
      ? { fontSize: pt(8), fontStyle: "italic", color: accent, marginBottom: pt(4), letterSpacing: pt(0.3) }
      : {
          fontSize: pt(7),
          fontWeight: 600,
          textTransform: "uppercase",
          letterSpacing: pt(1),
          color: variant === "modern" ? accent : SUBTLE,
          marginBottom: pt(5),
        };
  return <div style={style}>{children}</div>;
}

function Footnotes({ view, variant }: { view: DocView; variant: Variant }) {
  const hasPayment = view.payment.length > 0 || view.paymentInstructions || view.paymentLink;
  if (!hasPayment && !view.notes && !view.terms) return null;
  const small: CSSProperties = { fontSize: pt(8.5), color: TEXT, lineHeight: 1.5 };
  return (
    <div className="doc-keep" style={{ marginTop: pt(28) }}>
      <div style={{ display: "flex", gap: pt(28) }}>
        {hasPayment && (
          <div style={{ flex: 1, minWidth: 0 }}>
            <SectionLabel variant={variant} accent={view.accent}>{view.copy.payment}</SectionLabel>
            {view.payment.map((p) => (
              <div key={p.label} style={{ display: "flex", ...small }}>
                <span style={{ width: pt(88), flex: "none", color: MUTED }}>{p.label}</span>
                <bdi style={{ overflowWrap: "anywhere" }}>{p.value}</bdi>
              </div>
            ))}
            {view.paymentLink && (
              <div style={{ ...small, marginTop: pt(3), color: view.accent, overflowWrap: "anywhere" }}>{view.paymentLink}</div>
            )}
            {view.paymentInstructions && <MultiLine text={view.paymentInstructions} style={{ ...small, marginTop: pt(4), color: MUTED }} />}
          </div>
        )}
        {view.notes && (
          <div style={{ flex: 1, minWidth: 0 }}>
            <SectionLabel variant={variant} accent={view.accent}>{view.copy.notes}</SectionLabel>
            <MultiLine text={view.notes} style={small} />
          </div>
        )}
      </div>
      {view.terms && (
        <div style={{ marginTop: pt(18) }}>
          <SectionLabel variant={variant} accent={view.accent}>{view.copy.terms}</SectionLabel>
          <MultiLine text={view.terms} style={{ ...small, color: MUTED }} />
        </div>
      )}
    </div>
  );
}

function Sheet({ view, variant, children, fontFamily }: { view: DocView; variant: Variant; children: ReactNode; fontFamily: string }) {
  const m = MARGIN[variant];
  return (
    <div
      translate="no" lang={view.lang} dir={view.rtl ? "rtl" : "ltr"} className="doc-sheet"
      style={{
        position: "relative",
        width: "210mm",
        minHeight: "297mm",
        padding: `${pt(m.top)} ${pt(m.x)} ${pt(m.bottom)}`,
        background: "#ffffff",
        color: TEXT,
        fontFamily: `"Loadout Script", ${fontStack(fontFamily)}`,
        overflowWrap: "anywhere",
        fontSize: pt(9),
        lineHeight: /^(ar|ur|hi|bn)$/.test(view.lang) ? 1.65 : 1.3,
        boxSizing: "border-box",
        WebkitPrintColorAdjust: "exact",
        printColorAdjust: "exact",
      }}
    >
      {children}
    </div>
  );
}

function Logo({ src, maxHeight, maxWidth }: { src: string; maxHeight: number; maxWidth: number }) {
  if (!src) return null;
  return <img src={src} alt="" style={{ maxHeight: pt(maxHeight), maxWidth: pt(maxWidth), objectFit: "contain", display: "block" }} />;
}

/* ------------------------------------------------------------------ */
/* Modern                                                              */
/* ------------------------------------------------------------------ */

export function ModernTemplate({ view }: { view: DocView }) {
  const accent = view.accent;
  const card: CSSProperties = { flex: 1, minWidth: 0, background: tint(accent, 0.06), borderRadius: pt(4), padding: pt(10) };
  // The balance card shows the due date; with no due date it shows nothing, never the next line of details.
  const due = view.meta.find((m) => m.label === view.labels.dueDate);
  return (
    <Sheet view={view} variant="modern" fontFamily={FONT_SANS}>
      <div className="doc-strip" style={{ position: "absolute", top: 0, left: 0, right: 0, height: pt(6), background: accent }} />
      <div style={{ display: "flex", justifyContent: "space-between", gap: pt(24) }}>
        <div style={{ minWidth: 0 }}>
          <Logo src={view.logo} maxHeight={52} maxWidth={170} />
          {view.business.name && (
            <div style={{ fontSize: pt(13), fontWeight: 700, color: INK, marginTop: view.logo ? pt(8) : 0 }}>{view.business.name}</div>
          )}
          <Lines lines={view.business.lines} style={{ fontSize: pt(8.5), color: MUTED }} />
        </div>
        <div style={{ textAlign: "end", flex: "none", maxWidth: "58%" }}>
          <div style={{ fontSize: pt(24), fontWeight: 700, color: accent, letterSpacing: pt(1), textTransform: "uppercase", lineHeight: 1.1 }}>
            {view.title}
          </div>
          {view.number && <div style={{ fontSize: pt(10), color: MUTED, marginTop: pt(4) }}><bdi dir="ltr"># {view.number}</bdi></div>}
        </div>
      </div>

      <div style={{ display: "flex", gap: pt(10), marginTop: pt(26) }}>
        <div style={card}>
          <SectionLabel variant="modern" accent={accent}>
            {view.labels.billTo}
          </SectionLabel>
          <div style={{ fontWeight: 600, color: INK, fontSize: pt(9.5) }}>{view.client.name || "—"}</div>
          <Lines lines={view.client.lines} style={{ fontSize: pt(8.5), color: MUTED }} />
        </div>
        <div style={card}>
          <SectionLabel variant="modern" accent={accent}>{view.copy.details}</SectionLabel>
          {view.meta.map((m) => (
            <div key={m.label} style={{ display: "flex", justifyContent: "space-between", gap: pt(8), fontSize: pt(8.5) }}>
              <span style={{ color: MUTED }}>{m.label}</span>
              <span style={{ color: INK, fontWeight: 500, textAlign: "right" }}>{m.value}</span>
            </div>
          ))}
        </div>
        <div style={{ ...card, background: accent, color: onAccent(accent) }}>
          <div style={{ fontSize: pt(7), fontWeight: 600, textTransform: "uppercase", letterSpacing: pt(1), opacity: 0.85, marginBottom: pt(5) }}>
            {view.labels.balance}
          </div>
          <div style={{ fontSize: pt(16), fontWeight: 700, lineHeight: 1.2, overflowWrap: "anywhere" }}><bdi dir="ltr">{view.balanceDue}</bdi></div>
          {due && <div style={{ fontSize: pt(8), opacity: 0.85, marginTop: pt(4) }}>{`${due.label}: ${due.value}`}</div>}
        </div>
      </div>

      <ItemsTable view={view} variant="modern" />
      <Summary view={view} variant="modern" />
      <Footnotes view={view} variant="modern" />
    </Sheet>
  );
}

/* ------------------------------------------------------------------ */
/* Classic                                                             */
/* ------------------------------------------------------------------ */

export function ClassicTemplate({ view }: { view: DocView }) {
  const accent = view.accent;
  return (
    <Sheet view={view} variant="classic" fontFamily={FONT_SERIF}>
      <div style={{ textAlign: "center" }}>
        {view.logo && (
          <div style={{ display: "flex", justifyContent: "center", marginBottom: pt(8) }}>
            <Logo src={view.logo} maxHeight={48} maxWidth={160} />
          </div>
        )}
        {view.business.name && (
          <div style={{ fontSize: pt(16), fontWeight: 700, color: INK, letterSpacing: pt(2), textTransform: "uppercase" }}>{view.business.name}</div>
        )}
        {view.business.lines.length > 0 && (
          <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", fontSize: pt(8.5), color: MUTED, marginTop: pt(4), maxWidth: pt(440), marginLeft: "auto", marginRight: "auto" }}>
            {view.business.lines.map((l, i) => (
              <span key={i} style={{ whiteSpace: "pre-wrap" }}>
                {i > 0 ? "\u00a0\u00a0·\u00a0\u00a0" : ""}
                {l}
              </span>
            ))}
          </div>
        )}
      </div>
      <div style={{ marginTop: pt(14), borderTop: `2pt solid ${accent}` }} />
      <div style={{ marginTop: pt(2), borderTop: `0.5pt solid ${accent}` }} />

      <div style={{ textAlign: "center", marginTop: pt(18) }}>
        <div style={{ fontSize: pt(20), letterSpacing: pt(5), color: accent, textTransform: "uppercase" }}>{view.title}</div>
        {view.number && <div style={{ fontSize: pt(9.5), color: MUTED, marginTop: pt(2), fontStyle: "italic" }}>{view.copy.number} <bdi>{view.number}</bdi></div>}
      </div>

      <div style={{ display: "flex", justifyContent: "space-between", gap: pt(24), marginTop: pt(22) }}>
        <div style={{ minWidth: 0, flex: 1 }}>
          <SectionLabel variant="classic" accent={accent}>
            {view.labels.billTo}
          </SectionLabel>
          <div style={{ fontWeight: 700, color: INK, fontSize: pt(10) }}>{view.client.name || "—"}</div>
          <Lines lines={view.client.lines} style={{ fontSize: pt(9), color: TEXT }} />
        </div>
        <div style={{ flex: "none", width: pt(200) }}>
          {view.meta.map((m) => (
            <div key={m.label} style={{ display: "flex", justifyContent: "space-between", gap: pt(10), fontSize: pt(9), padding: `${pt(2)} 0`, borderBottom: `0.5pt solid ${BORDER}` }}>
              <span style={{ fontStyle: "italic", color: MUTED }}>{m.label}</span>
              <span style={{ color: INK }}>{m.value}</span>
            </div>
          ))}
        </div>
      </div>

      <ItemsTable view={view} variant="classic" />
      <Summary view={view} variant="classic" />
      <Footnotes view={view} variant="classic" />
    </Sheet>
  );
}

/* ------------------------------------------------------------------ */
/* Minimal                                                             */
/* ------------------------------------------------------------------ */

export function MinimalTemplate({ view }: { view: DocView }) {
  const accent = view.accent;
  const col: CSSProperties = { flex: 1, minWidth: 0 };
  return (
    <Sheet view={view} variant="minimal" fontFamily={FONT_SANS}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: pt(24) }}>
        <div>
          <div style={{ fontSize: pt(26), fontWeight: 400, color: INK, letterSpacing: pt(-0.3), lineHeight: 1.1 }}>{view.title}</div>
          {view.number && <div style={{ fontSize: pt(9.5), color: MUTED, marginTop: pt(5) }}><bdi>{view.number}</bdi></div>}
          <div style={{ width: pt(28), height: pt(3), background: accent, marginTop: pt(12) }} />
        </div>
        <Logo src={view.logo} maxHeight={44} maxWidth={150} />
      </div>

      <div style={{ display: "flex", gap: pt(24), marginTop: pt(34) }}>
        <div style={col}>
          <SectionLabel variant="minimal" accent={accent}>{view.copy.from}</SectionLabel>
          <div style={{ fontWeight: 600, color: INK }}>{view.business.name || "—"}</div>
          <Lines lines={view.business.lines} style={{ fontSize: pt(8.5), color: MUTED }} />
        </div>
        <div style={col}>
          <SectionLabel variant="minimal" accent={accent}>
            {view.labels.billTo}
          </SectionLabel>
          <div style={{ fontWeight: 600, color: INK }}>{view.client.name || "—"}</div>
          <Lines lines={view.client.lines} style={{ fontSize: pt(8.5), color: MUTED }} />
        </div>
        <div style={{ ...col, flex: "none", width: pt(140) }}>
          {view.meta.map((m) => (
            <div key={m.label} style={{ marginBottom: pt(6) }}>
              <SectionLabel variant="minimal" accent={accent}>
                {m.label}
              </SectionLabel>
              <div style={{ color: INK, marginTop: pt(-3) }}>{m.value}</div>
            </div>
          ))}
        </div>
      </div>

      <ItemsTable view={view} variant="minimal" />
      <Summary view={view} variant="minimal" />
      <Footnotes view={view} variant="minimal" />
    </Sheet>
  );
}

export function DocumentHtml({ view }: { view: DocView }) {
  if (view.template === "classic") return <ClassicTemplate view={view} />;
  if (view.template === "minimal") return <MinimalTemplate view={view} />;
  return <ModernTemplate view={view} />;
}
