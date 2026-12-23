import { Ellipsis } from "lucide-react";
import { type CSSProperties, type KeyboardEvent, type ReactNode, use } from "react";
import { t } from "@/i18n";
import { accentText, onAccent, tint, type DocView } from "@/lib/view-model";
import type { TemplateId } from "@/lib/types";
import { Region, TypedNumber, TypedText } from "./edit";
import { besideLabel, type Columns, columnsOf, fitted, isStacked, sumsWidth } from "./measure";
import { BORDER, CODE, HAIRLINE, INK, MARGIN, MUTED, PAGE, STAMP, STAMP_COLORS, stampSize, TEXT } from "./tokens";
import { ToolsContext } from "./tools";

/** The parts every design is made of. The PDF in pdf.tsx is built from the same measures. */

/** Points of the page. On screen a point is as large as the sheet is wide, in print it is a real point. */
export const pt = (n: number): string => `calc(var(--pt) * ${n})`;
export const box = (...sides: number[]): string => sides.map(pt).join(" ");

const FAMILY: Record<TemplateId, string> = { ledger: "var(--paper-ledger)", modern: "var(--paper-sans)", classic: "var(--paper-serif)", minimal: "var(--paper-sans)" };
export const DISPLAY = "var(--paper-display)";

export function Sheet({ view, children }: { view: DocView; children: ReactNode }) {
  const { top, bottom, x } = MARGIN[view.template];
  return (
    <div
      translate="no"
      lang={view.lang}
      dir={view.rtl ? "rtl" : "ltr"}
      className="doc-sheet"
      data-template={view.template}
      style={{ minHeight: pt(PAGE.height), padding: box(top, x, bottom), color: TEXT, fontFamily: FAMILY[view.template], fontSize: pt(9), lineHeight: /^(ar|ur|hi|bn)$/.test(view.lang) ? 1.65 : 1.3 }}
    >
      {children}
    </div>
  );
}

/**
 * What people wrote themselves stands in a <bdi>: it runs in its own direction, so that "3 Pendulum Yard" keeps
 * its number in front on an Arabic invoice, while the block stays on the side of the sheet where it belongs.
 */
export function Lines({ lines, style }: { lines: string[]; style?: CSSProperties }) {
  return lines.map((line, i) => (
    <div key={i} style={style}>
      <bdi>{line}</bdi>
    </div>
  ));
}

function MultiLine({ text, style }: { text: string; style?: CSSProperties }) {
  return (
    <div style={{ whiteSpace: "pre-wrap", ...style }}>
      <bdi>{text}</bdi>
    </div>
  );
}

export function Logo({ src, maxHeight, maxWidth }: { src: string; maxHeight: number; maxWidth: number }) {
  // eslint-disable-next-line @next/next/no-img-element -- a small picture from the browser's own storage
  return src ? <img src={src} alt="" style={{ maxHeight: pt(maxHeight), maxWidth: pt(maxWidth), objectFit: "contain", display: "block" }} /> : null;
}

/** Shown while editing where something is still missing. It never reaches a print or a PDF. */
export function Hint({ children }: { children: string }) {
  return use(ToolsContext) ? <div className="paper-hint">{children}</div> : null;
}

/** The small heading above a block. */
export function Label({ view, children }: { view: DocView; children: ReactNode }) {
  const style: CSSProperties =
    view.template === "classic"
      ? { fontSize: pt(8.5), fontStyle: "italic", color: accentText(view.accent), marginBottom: pt(4) }
      : { fontSize: pt(8), fontWeight: 600, color: view.template === "modern" ? accentText(view.accent) : MUTED, marginBottom: pt(4) };
  return <div style={style}>{children}</div>;
}

/* ------------------------------------------------------------------ */
/* The table                                                           */
/* ------------------------------------------------------------------ */

const cell = (width: number | undefined, align: "start" | "end" = "end"): CSSProperties => ({
  width: width ? pt(width) : undefined,
  flex: width ? "none" : 1,
  // Digits stand under digits, in both writing directions.
  textAlign: align === "end" ? "right" : undefined,
  direction: align === "end" ? "ltr" : undefined,
  fontFamily: align === "end" ? "var(--paper-figures)" : undefined,
  paddingInline: pt(6),
  minWidth: 0,
});

/** The rules of the ledger run from the head of the table to its last line. They follow the sheet, and the digits have a direction of their own. */
function ruled(view: DocView, last = false): CSSProperties {
  if (view.template !== "ledger") return {};
  const rule = `${pt(0.6)} solid ${tint(view.accent, 0.42)}`;
  return { ...(view.rtl ? { borderRight: rule } : { borderLeft: rule }), paddingBlock: pt(7), background: last ? tint(view.accent, 0.07) : undefined };
}

/** An amount in its column. It never breaks: the column was made wide enough for it. */
const figure = (size: number): CSSProperties => ({ fontSize: pt(size), whiteSpace: "nowrap" });

export function Table({ view }: { view: DocView }) {
  const { columns, copy, template, accent } = view;
  const cols = columnsOf(view);
  const tools = use(ToolsContext);
  const ledger = template === "ledger";
  const head: CSSProperties =
    template === "modern"
      ? { background: accent, color: onAccent(accent), borderRadius: pt(3) }
      : template === "classic"
        ? { borderBlock: `${pt(1)} solid ${INK.classic}`, color: INK.classic }
        : ledger
          ? { borderTop: `${pt(1.2)} solid ${INK.ledger}`, borderBottom: `${pt(0.6)} solid ${INK.ledger}`, color: INK.ledger }
          : { borderBottom: `${pt(1)} solid ${INK.minimal}`, color: MUTED };
  const row: CSSProperties = { display: "flex", paddingBlock: ledger ? 0 : pt(8), borderBottom: `${pt(0.6)} solid ${ledger ? tint(accent, 0.2) : template === "classic" ? BORDER : HAIRLINE}`, color: TEXT };
  return (
    <div style={{ marginTop: pt(view.subject || tools ? 12 : 22) }}>
      <div style={{ display: "flex", paddingBlock: ledger ? 0 : pt(6), fontSize: pt(cols.head), fontWeight: 600, ...head }}>
        <div style={{ ...cell(undefined, "start"), ...(ledger ? { paddingBlock: pt(7) } : {}) }}>{copy.description}</div>
        <div style={{ ...cell(cols.qty), ...ruled(view) }}>{copy.quantity}</div>
        {columns.unit && <div style={{ ...cell(cols.unit, "start"), ...ruled(view) }}>{copy.unit}</div>}
        <div style={{ ...cell(cols.price), ...ruled(view) }}>{copy.price}</div>
        {columns.discount && <div style={{ ...cell(cols.discount), ...ruled(view) }}>{copy.discount}</div>}
        {columns.tax && <div style={{ ...cell(cols.tax), ...ruled(view) }}>{copy.tax}</div>}
        <div style={{ ...cell(cols.amount), ...ruled(view, true) }}>{ledger ? copy.amountIn : copy.amount}</div>
      </div>
      {view.items.map((item, index) => {
        const style = { ...row, background: template === "modern" && index % 2 ? "#fafafa" : undefined };
        if (tools) return <EditRow key={item.id} view={view} cols={cols} index={index} style={style} />;
        return (
          <div key={item.id} className="doc-row" style={style}>
            <div style={{ ...cell(undefined, "start"), ...(ledger ? { paddingBlock: pt(7) } : {}) }}>
              <div style={{ fontWeight: 500, color: INK[template] }}>{item.description ? <bdi>{item.description}</bdi> : "\u00a0"}</div>
              {item.details && <MultiLine text={item.details} style={{ color: MUTED, fontSize: pt(8), marginTop: pt(1.5) }} />}
            </div>
            <div style={{ ...cell(cols.qty), ...ruled(view), ...figure(cols.size) }}>{item.quantity}</div>
            {columns.unit && (
              <div style={{ ...cell(cols.unit, "start"), ...ruled(view), fontSize: pt(cols.size), color: MUTED }}>
                <bdi>{item.unit}</bdi>
              </div>
            )}
            <div style={{ ...cell(cols.price), ...ruled(view), ...figure(cols.size) }}>{ledger ? item.plainPrice : item.unitPrice}</div>
            {columns.discount && <div style={{ ...cell(cols.discount), ...ruled(view), ...figure(cols.size) }}>{item.discount}</div>}
            {columns.tax && <div style={{ ...cell(cols.tax), ...ruled(view), fontSize: pt(cols.size) }}>{item.tax}</div>}
            <div style={{ ...cell(cols.amount), ...ruled(view, true), ...figure(cols.size), fontWeight: 500, color: INK[template] }}>{ledger ? item.plainAmount : item.amount}</div>
          </div>
        );
      })}
      {view.items.length === 0 && !tools && <div style={{ padding: box(14, 6), color: MUTED }}>{copy.empty}</div>}
      {tools && (
        <button type="button" className="paper-add" onClick={() => tools.addLine()}>
          {t("Add a line")}
        </button>
      )}
    </div>
  );
}

/** A line of the table with fields in place of the printed texts. */
function EditRow({ view, cols, index, style }: { view: DocView; cols: Columns; index: number; style: CSSProperties }) {
  const tools = use(ToolsContext);
  const line = tools?.doc.items[index];
  if (!tools || !line) return null;
  const { columns, template } = view;
  const shown = view.items[index];
  const ledger = template === "ledger";
  const format = tools.doc.currency.numberFormat;
  const place = { line: index + 1 };
  const set = (patch: Partial<typeof line>, field: string) => tools.setLine(line.id, patch, `line-${line.id}-${field}`);
  /** Enter goes on to the next line, and past the last one it starts a new one. */
  const keys = (event: KeyboardEvent<HTMLElement>) => {
    if (event.altKey && (event.key === "ArrowUp" || event.key === "ArrowDown")) {
      event.preventDefault();
      tools.moveLine(line.id, event.key === "ArrowUp" ? -1 : 1);
    } else if (event.key === "Enter" && !event.nativeEvent.isComposing) {
      event.preventDefault();
      const field = event.currentTarget.getAttribute("data-field");
      const next = event.currentTarget.closest(".doc-row")?.nextElementSibling?.querySelector<HTMLElement>(`[data-field="${field}"]`);
      if (next) next.focus();
      else tools.addLine(line.id);
    }
  };
  const number = (field: "quantity" | "unitPrice" | "discount", label: string, printed: string) => (
    <TypedNumber
      value={line[field]}
      shown={line[field].trim() === "" ? "" : printed}
      label={label}
      placeholder="0"
      format={field === "discount" ? undefined : format}
      field={field}
      onKeyDown={keys}
      onChange={(value) => set({ [field]: value }, field)}
    />
  );
  return (
    <div className="doc-row paper-line" data-line={line.id} style={style}>
      <div style={{ ...cell(undefined, "start"), ...(ledger ? { paddingBlock: pt(7) } : {}) }}>
        <TypedText single field="description" label={t("Description of line {line}", place)} placeholder={t("What did you do?")} onKeyDown={keys} onChange={(description) => set({ description }, "description")} style={{ fontWeight: 500, color: INK[template] }}>
          {line.description}
        </TypedText>
        <TypedText quiet field="details" label={t("Details of line {line}", place)} placeholder={t("Details")} onChange={(details) => set({ details }, "details")} style={{ color: MUTED, fontSize: pt(8), marginTop: pt(1.5) }}>
          {line.details}
        </TypedText>
      </div>
      <div style={{ ...cell(cols.qty), ...ruled(view), ...figure(cols.size) }}>{number("quantity", t("Quantity of line {line}", place), shown.quantity)}</div>
      {columns.unit && (
        <div style={{ ...cell(cols.unit, "start"), ...ruled(view), fontSize: pt(cols.size), color: MUTED }}>
          <TypedText single field="unit" label={t("Unit of line {line}", place)} placeholder={t("Unit")} onKeyDown={keys} onChange={(unit) => set({ unit }, "unit")}>
            {line.unit}
          </TypedText>
        </div>
      )}
      <div style={{ ...cell(cols.price), ...ruled(view), ...figure(cols.size) }}>{number("unitPrice", t("Price of line {line}", place), ledger ? shown.plainPrice : shown.unitPrice)}</div>
      {columns.discount && <div style={{ ...cell(cols.discount), ...ruled(view), ...figure(cols.size) }}>{number("discount", t("Discount of line {line} in percent", place), shown.discount)}</div>}
      {columns.tax && <div style={{ ...cell(cols.tax), ...ruled(view), fontSize: pt(cols.size) }}>{shown.tax}</div>}
      <div style={{ ...cell(cols.amount), ...ruled(view, true), ...figure(cols.size), fontWeight: 500, color: INK[template] }}>{ledger ? shown.plainAmount : shown.amount}</div>
      <button type="button" className="paper-line-tools" aria-label={t("Tax, discount and order of line {line}", place)} onClick={(event) => tools.openLine(line.id, event.currentTarget)}>
        <Ellipsis size={18} strokeWidth={2} aria-hidden="true" />
      </button>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Totals                                                              */
/* ------------------------------------------------------------------ */

export function Summary({ view }: { view: DocView }) {
  const { template, accent } = view;
  const ink = INK[template];
  const cols = columnsOf(view);
  const width = sumsWidth(template, cols);
  return (
    <div className="doc-keep" style={{ position: "relative", display: "flex", justifyContent: "flex-end", minHeight: view.stamp ? pt(STAMP + 14) : undefined, marginTop: template === "ledger" ? 0 : pt(14) }}>
      {view.stamp && (
        <div style={{ position: "absolute", insetInlineStart: pt(46), top: pt(8) }}>
          {/* A new word is a new stamp, which can come down again. */}
          <Stamp key={view.stamp.word} stamp={view.stamp} accent={accent} />
        </div>
      )}
      <Region part="totals" label={t("Edit tax, discount and what has been paid")} style={{ width: pt(width) }}>
        {template === "ledger" ? <LedgerTotals view={view} cols={cols} width={width} /> : null}
        {template !== "ledger" &&
          view.summary.map((row) => {
            const total = row.kind === "total";
            let style: CSSProperties = { display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: pt(12), padding: box(4, 6) };
            let value: CSSProperties = {};
            /** The sizes of the label and of the sum. */
            let [small, large] = [9, 9];
            if (total && template === "modern") {
              [small, large] = [11, 11];
              style = { ...style, background: accent, color: onAccent(accent), fontWeight: 700, padding: pt(8), borderRadius: pt(3), marginTop: pt(6) };
            } else if (total && template === "classic") {
              [small, large] = [11, 11];
              style = { ...style, borderTop: `${pt(1)} solid ${ink}`, borderBottom: `${pt(2.5)} double ${ink}`, fontWeight: 700, color: ink, padding: box(7, 6), marginTop: pt(6) };
            } else if (total) {
              [small, large] = [10, 15];
              style = { ...style, borderTop: `${pt(1)} solid ${ink}`, fontWeight: 600, color: ink, padding: box(9, 6, 4), marginTop: pt(6) };
              value = { color: accentText(accent) };
            } else if (row.kind === "balance") {
              [small, large] = [10.5, 10.5];
              style = { ...style, fontWeight: 700, color: template === "classic" ? ink : accentText(accent), paddingTop: pt(6) };
            }
            return (
              <div key={row.key} style={{ ...style, fontSize: pt(small) }}>
                <span>{row.label}</span>
                <bdi dir="ltr" style={{ ...value, flex: "none", fontSize: pt(fitted(large, row.value, besideLabel(width, row.label, small))) }}>
                  {row.value}
                </bdi>
              </div>
            );
          })}
        {view.reasons.map((reason) => (
          <div key={reason} style={{ fontSize: pt(8), color: MUTED, padding: box(5, 6, 0) }}>
            {reason}
          </div>
        ))}
      </Region>
    </div>
  );
}

/**
 * The money column goes on below the table: a single line above a sum, and two under the last one,
 * the way sums have been closed in ledgers for centuries.
 */
function LedgerTotals({ view, cols, width }: { view: DocView; cols: Columns; width: number }) {
  const rule = `${pt(1)} solid ${INK.ledger}`;
  const last = view.showBalance ? "balance" : "total";
  return view.summary.map((row) => {
    const sum = row.kind === "total" || row.kind === "balance";
    if (row.kind === last) {
      return (
        <div key={row.key} style={{ borderTop: rule, borderBottom: `${pt(3)} double ${INK.ledger}`, display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: pt(10), padding: box(5, 6), color: INK.ledger }}>
          <span style={{ fontWeight: 600 }}>{row.label}</span>
          <bdi dir="ltr" style={{ flex: "none", fontFamily: DISPLAY, fontWeight: 700, fontSize: pt(fitted(19, row.value, besideLabel(width, row.label, 9))), lineHeight: 1.2, color: accentText(view.accent) }}>
            {row.value}
          </bdi>
        </div>
      );
    }
    return (
      <div key={row.key} style={{ display: "flex", borderTop: sum ? rule : undefined, fontWeight: sum ? 600 : undefined, color: sum ? INK.ledger : TEXT }}>
        <span style={{ flex: 1, textAlign: "end", padding: box(4.5, 8) }}>{row.label}</span>
        <span style={{ ...cell(cols.amount), ...ruled(view, true), ...figure(cols.size), paddingBlock: pt(4.5) }}>{row.plain}</span>
      </div>
    );
  });
}

/* ------------------------------------------------------------------ */
/* Payment, notes, terms                                               */
/* ------------------------------------------------------------------ */

export function PaymentCode({ code, size = CODE }: { code: NonNullable<DocView["code"]>; size?: number }) {
  return (
    <svg className="doc-code" viewBox={`0 0 ${code.size} ${code.size}`} width="100%" shapeRendering="crispEdges" style={{ width: pt(size), height: pt(size), display: "block", flex: "none" }} role="img" aria-label={t("Payment code for banking apps")}>
      <path d={code.path} fill="#000" />
    </svg>
  );
}

export function Footnotes({ view }: { view: DocView }) {
  const tools = use(ToolsContext);
  const { copy, template } = view;
  const hasPayment = view.payment.length > 0 || Boolean(view.paymentInstructions || view.paymentLink);
  if (!tools && !hasPayment && !view.notes && !view.terms) return null;
  const small: CSSProperties = { fontSize: pt(8.5), lineHeight: 1.5 };
  const quiet: CSSProperties = { ...small, color: MUTED };
  // A quotation asks for no money, so the place for the bank details stays empty unless there are some.
  const payment = hasPayment || (tools && tools.doc.type !== "quote");
  const stacked = isStacked(view);
  const gap = pt(template === "ledger" ? 16 : 18);
  const instructions = view.paymentInstructions && <MultiLine text={view.paymentInstructions} style={{ ...quiet, flex: stacked ? "none" : undefined, width: "100%", marginTop: stacked ? pt(-6) : pt(4) }} />;
  return (
    <div className="doc-keep" style={{ marginTop: pt(26) }}>
      <div style={{ display: "flex", flexDirection: stacked ? "column" : "row", gap: stacked ? gap : pt(24) }}>
        {payment && (
          <Region part="payment" label={t("Edit payment details")} style={{ flex: stacked ? "none" : 1.35, minWidth: 0, display: "flex", flexWrap: stacked ? "wrap" : "nowrap", gap: pt(14) }}>
            {view.code && (
              <div style={{ width: pt(CODE), flex: "none" }}>
                <PaymentCode code={view.code} />
                <div style={{ fontSize: pt(7.5), color: MUTED, textAlign: "center", marginTop: pt(4) }}>{copy.scan}</div>
              </div>
            )}
            <div style={{ flex: 1, minWidth: 0 }}>
              <Label view={view}>{copy.payment}</Label>
              {view.payment.map((entry) => (
                <div key={entry.label} style={{ ...small, display: view.code ? "block" : "flex" }}>
                  <span style={{ width: pt(88), flex: "none", color: MUTED }}>{entry.label}</span> <bdi style={{ display: "inline-block", maxWidth: "100%" }}>{entry.value}</bdi>
                </div>
              ))}
              {view.paymentLink && <div style={{ ...small, marginTop: pt(3), color: accentText(view.accent) }}>{view.paymentLink}</div>}
              {!stacked && instructions}
              {!hasPayment && <Hint>{t("Add your bank details")}</Hint>}
            </div>
            {stacked && instructions}
          </Region>
        )}
        {(view.notes || tools) && (
          <div style={{ flex: stacked ? "none" : 1, minWidth: 0 }}>
            <Label view={view}>{copy.notes}</Label>
            {tools ? (
              <TypedText field="notes" label={t("Notes")} placeholder={t("Add a note")} onChange={(notes) => tools.set({ notes }, "notes")} style={small}>
                {tools.doc.notes}
              </TypedText>
            ) : (
              <MultiLine text={view.notes} style={small} />
            )}
          </div>
        )}
      </div>
      {(view.terms || tools) && (
        <div style={{ marginTop: gap }}>
          <Label view={view}>{copy.terms}</Label>
          {tools ? (
            <TypedText field="terms" label={t("Terms & conditions")} placeholder={t("Add terms")} onChange={(terms) => tools.set({ terms }, "terms")} style={quiet}>
              {tools.doc.terms}
            </TypedText>
          ) : (
            <MultiLine text={view.terms} style={quiet} />
          )}
        </div>
      )}
    </div>
  );
}

/** The line above the table that says what the document is about. */
export function Subject({ view }: { view: DocView }) {
  const tools = use(ToolsContext);
  if (!view.subject && !tools) return null;
  const style: CSSProperties =
    view.template === "ledger"
      ? { fontFamily: DISPLAY, fontWeight: 700, fontSize: pt(15), lineHeight: 1.25, color: INK.ledger, marginTop: pt(22) }
      : { fontWeight: 600, fontSize: pt(11.5), color: INK[view.template], marginTop: pt(24) };
  if (!tools) {
    return (
      <div style={style}>
        <bdi>{view.subject}</bdi>
      </div>
    );
  }
  return (
    <TypedText single field="subject" label={t("Subject")} placeholder={t("What is it about?")} onChange={(subject) => tools.set({ subject }, "subject")} style={style}>
      {tools.doc.subject}
    </TypedText>
  );
}

/* ------------------------------------------------------------------ */
/* The stamp                                                           */
/* ------------------------------------------------------------------ */

export function Stamp({ stamp, accent, size = STAMP }: { stamp: NonNullable<DocView["stamp"]>; accent: string; size?: number }) {
  const color = stamp.tone === "accent" ? accentText(accent) : STAMP_COLORS[stamp.tone];
  const at = (n: number) => pt((n * size) / STAMP);
  const ring: CSSProperties = { position: "absolute", borderRadius: "50%", borderStyle: "solid", borderColor: "currentColor" };
  return (
    <div className="doc-stamp" data-tone={stamp.tone} style={{ position: "relative", width: pt(size), height: pt(size), color, transform: "rotate(-12deg)", fontFamily: DISPLAY, lineHeight: 1 }}>
      <div style={{ ...ring, inset: 0, borderWidth: at(2.4) }} />
      <div style={{ ...ring, inset: at(5), borderWidth: at(0.8) }} />
      <div style={{ position: "absolute", insetInline: at(-3), top: at(29), height: at(28), background: "var(--stamp-paper, #fff)", borderBlock: `${at(1.6)} solid currentColor`, display: "grid", placeItems: "center", fontWeight: 700, fontSize: at(stampSize(stamp.word)) }}>{stamp.word}</div>
      {stamp.date && <div style={{ position: "absolute", insetInline: 0, top: at(62), textAlign: "center", fontSize: at(6.5), fontWeight: 600 }}>{stamp.date}</div>}
    </div>
  );
}
