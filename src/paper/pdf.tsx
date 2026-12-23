import { Document, Image, Link, Page, Path, Svg, View } from "@react-pdf/renderer";
import type { Style } from "@react-pdf/stylesheet";
import type { ReactNode } from "react";
import type { Letter } from "@/lib/letter";
import type { TemplateId } from "@/lib/types";
import { accentText, onAccent, tint, type DocView } from "@/lib/view-model";
import { besideLabel, type Columns, columnsOf, fitted, fittedWords, goesOn, isStacked, sumsWidth } from "./measure";
import { below, DISPLAY, familyOf, figuresOf } from "./pdf-fonts";
import { Text, TypeContext } from "./pdf-text";
import { BORDER, CODE, HAIRLINE, INK, MARGIN, MUTED, PAGE, QUIET, STAMP, STAMP_COLORS, stampSize, TEXT } from "./tokens";

/** The same sheets as in designs.tsx and blocks.tsx, drawn as PDF pages. Change both together. */

export type LogoSize = { width: number; height: number };
type Row = "row" | "row-reverse";
const across = (view: DocView): Row => (view.rtl ? "row-reverse" : "row");
const start = (view: DocView) => (view.rtl ? "right" : "left");
const end = (view: DocView) => (view.rtl ? "left" : "right");

/** Fits the logo's natural size into a box, like CSS max-width/max-height. */
function fitLogo(natural: LogoSize | null, maxWidth: number, maxHeight: number): LogoSize | null {
  if (!natural?.width || !natural.height) return null;
  // Pixels become points first, as on screen.
  const width = natural.width * 0.75;
  const height = natural.height * 0.75;
  const scale = Math.min(1, maxWidth / width, maxHeight / height);
  return { width: width * scale, height: height * scale };
}

function Logo({ view, logo, maxWidth, maxHeight, align, gap = 0 }: { view: DocView; logo: LogoSize | null; maxWidth: number; maxHeight: number; align: "flex-start" | "center" | "flex-end"; gap?: number }) {
  const size = fitLogo(logo, maxWidth, maxHeight);
  if (!view.logo || !size) return null;
  return (
    <View style={{ alignItems: align, marginBottom: gap }}>
      {/* eslint-disable-next-line jsx-a11y/alt-text -- the pictures of react-pdf have no alt */}
      <Image src={view.logo} style={size} />
    </View>
  );
}

function Lines({ view, lines, style }: { view: DocView; lines: string[]; style?: Style }) {
  return lines.map((line, i) => (
    <Text key={i} style={{ textAlign: start(view), ...style }}>
      {line}
    </Text>
  ));
}

function Label({ view, children, limit, align }: { view: DocView; children: ReactNode; limit?: number; align?: "left" | "right" }) {
  const style: Style =
    view.template === "classic"
      ? { fontSize: 8.5, fontStyle: "italic", color: accentText(view.accent), marginBottom: 4 }
      : { fontSize: 8, fontWeight: 600, color: view.template === "modern" ? accentText(view.accent) : MUTED, marginBottom: 4 };
  return (
    <Text limit={limit} style={{ textAlign: align ?? start(view), ...style }}>
      {children}
    </Text>
  );
}

const contact: Style = { fontSize: 8.5, color: MUTED };
/**
 * Takes the room its neighbours leave. The library lays a text out once, for the first width it hears of. One that
 * is only allowed to shrink keeps the lines it had before, and they run across whatever stands beside it.
 */
const rest: Style = { flexGrow: 1, flexShrink: 1, flexBasis: 0 };

/* ------------------------------------------------------------------ */
/* Table and totals                                                    */
/* ------------------------------------------------------------------ */

function cell(view: DocView, width?: number, align: "start" | "end" = "end"): Style {
  const textAlign = align === "end" ? "right" : start(view);
  return width ? { width, flexGrow: 0, flexShrink: 0, textAlign, paddingHorizontal: 6, ...(align === "end" ? { fontFamily: figuresOf(view.template) } : {}) } : { ...rest, textAlign, paddingHorizontal: 6 };
}

function ruled(view: DocView, last = false): Style {
  if (view.template !== "ledger") return {};
  const color = tint(view.accent, 0.42);
  return {
    ...(view.rtl ? { borderRightWidth: 0.6, borderRightColor: color } : { borderLeftWidth: 0.6, borderLeftColor: color }),
    paddingVertical: 7,
    backgroundColor: last ? tint(view.accent, 0.07) : undefined,
  };
}

function TableHead({ view, cols }: { view: DocView; cols: Columns }) {
  const { template, accent, columns, copy } = view;
  const ledger = template === "ledger";
  const ink = INK[template];
  const row: Style =
    template === "modern"
      ? { backgroundColor: accent, borderRadius: 3, paddingVertical: 6 }
      : template === "classic"
        ? { borderTopWidth: 1, borderTopColor: ink, borderBottomWidth: 1, borderBottomColor: ink, paddingVertical: 6 }
        : ledger
          ? { borderTopWidth: 1.2, borderTopColor: ink, borderBottomWidth: 0.6, borderBottomColor: ink }
          : { borderBottomWidth: 1, borderBottomColor: ink, paddingVertical: 6 };
  const text: Style = { fontSize: cols.head, fontWeight: 600, color: template === "modern" ? onAccent(accent) : template === "minimal" ? MUTED : ink };
  return (
    <View fixed style={{ flexDirection: across(view), ...row }}>
      <Text style={[cell(view, undefined, "start"), ledger ? { paddingVertical: 7 } : {}, text]}>{copy.description}</Text>
      <Text style={[cell(view, cols.qty), ruled(view), text]}>{copy.quantity}</Text>
      {columns.unit && <Text style={[cell(view, cols.unit, "start"), ruled(view), text]}>{copy.unit}</Text>}
      <Text style={[cell(view, cols.price), ruled(view), text]}>{copy.price}</Text>
      {columns.discount && <Text style={[cell(view, cols.discount), ruled(view), text]}>{copy.discount}</Text>}
      {columns.tax && <Text style={[cell(view, cols.tax), ruled(view), text]}>{copy.tax}</Text>}
      <Text style={[cell(view, cols.amount), ruled(view, true), text]}>{ledger ? copy.amountIn : copy.amount}</Text>
    </View>
  );
}

/** The table and the sums below it, which never start a page without at least one line above them. */
function Table({ view }: { view: DocView }) {
  const { template, columns, accent } = view;
  const ledger = template === "ledger";
  const ink = INK[template];
  const cols = columnsOf(view);
  const figure: Style = { fontSize: cols.size };
  // What is left for the description, for texts that are drawn.
  const used = cols.qty + cols.unit + cols.price + cols.discount + cols.tax + cols.amount;
  const room = PAGE.width - 2 * MARGIN[template].x - used - 14;
  const long = (item: DocView["items"][number]) => goesOn(`${item.description}\n${item.details}`, cols.size, room);
  const rows = view.items.map((item, index) => (
    <View
      key={item.id}
      wrap={long(item)}
      style={{
        flexDirection: across(view),
        paddingVertical: ledger ? 0 : 8,
        borderBottomWidth: 0.6,
        borderBottomColor: ledger ? tint(accent, 0.2) : template === "classic" ? BORDER : HAIRLINE,
        backgroundColor: template === "modern" && index % 2 ? "#fafafa" : undefined,
      }}
    >
      <View style={[cell(view, undefined, "start"), ledger ? { paddingVertical: 7 } : {}]}>
        <Text limit={room} style={{ fontWeight: 500, color: ink, textAlign: start(view) }}>
          {item.description || " "}
        </Text>
        {item.details ? (
          <Text limit={room} style={{ color: MUTED, fontSize: 8, marginTop: 1.5, textAlign: start(view) }}>
            {item.details}
          </Text>
        ) : null}
      </View>
      <Text style={[cell(view, cols.qty), ruled(view), figure]}>{item.quantity}</Text>
      {columns.unit && <Text style={[cell(view, cols.unit, "start"), ruled(view), figure, { color: MUTED }]}>{item.unit}</Text>}
      <Text style={[cell(view, cols.price), ruled(view), figure]}>{ledger ? item.plainPrice : item.unitPrice}</Text>
      {columns.discount && <Text style={[cell(view, cols.discount), ruled(view), figure]}>{item.discount}</Text>}
      {columns.tax && <Text style={[cell(view, cols.tax), ruled(view), figure]}>{item.tax}</Text>}
      <Text style={[cell(view, cols.amount), ruled(view, true), figure, { fontWeight: 500, color: ink }]}>{ledger ? item.plainAmount : item.amount}</Text>
    </View>
  ));
  const last = view.items.at(-1);
  const together = last !== undefined && !long(last);
  return (
    <View style={{ marginTop: view.subject ? 12 : 22 }}>
      <TableHead view={view} cols={cols} />
      {together ? rows.slice(0, -1) : rows}
      {view.items.length === 0 && <Text style={{ paddingVertical: 14, paddingHorizontal: 6, color: MUTED, textAlign: start(view) }}>{view.copy.empty}</Text>}
      <View wrap={false}>
        {together && rows.at(-1)}
        <Summary view={view} />
      </View>
    </View>
  );
}

function DoubleRule({ color, weight = 0.8 }: { color: string; weight?: number }) {
  return (
    <>
      <View style={{ borderTopWidth: weight, borderTopColor: color }} />
      <View style={{ borderTopWidth: weight, borderTopColor: color, marginTop: 1.4 }} />
    </>
  );
}

type SumsProps = { view: DocView; cols: Columns; width: number };

function LedgerTotals({ view, cols, width }: SumsProps) {
  const ink = INK.ledger;
  const last = view.showBalance ? "balance" : "total";
  return view.summary.map((row) => {
    const sum = row.kind === "total" || row.kind === "balance";
    if (row.kind === last) {
      const size = fitted(19, row.value, besideLabel(width, row.label, 9));
      return (
        <View key={row.key} style={{ borderTopWidth: 1, borderTopColor: ink }}>
          <View style={{ flexDirection: across(view), justifyContent: "space-between", alignItems: "flex-end", paddingVertical: 5, paddingHorizontal: 6 }}>
            {/* Both stand on one line, the small word and the large sum. */}
            <Text limit={100} style={{ ...rest, textAlign: start(view), fontWeight: 600, color: ink, marginBottom: below(DISPLAY, 1.2) * size - below(familyOf("ledger"), 1.3) * 9 }}>
              {row.label}
            </Text>
            <Text style={{ flexShrink: 0, fontFamily: DISPLAY, fontWeight: 700, fontSize: size, lineHeight: 1.2, color: accentText(view.accent) }}>{row.value}</Text>
          </View>
          <DoubleRule color={ink} />
        </View>
      );
    }
    const text: Style = { fontWeight: sum ? 600 : 400, color: sum ? ink : TEXT };
    return (
      <View key={row.key} style={{ flexDirection: across(view), borderTopWidth: sum ? 1 : 0, borderTopColor: ink }}>
        <Text limit={140} style={{ ...rest, textAlign: end(view), paddingVertical: 4.5, paddingHorizontal: 8, ...text }}>
          {row.label}
        </Text>
        <Text style={[cell(view, cols.amount), ruled(view, true), { paddingVertical: 4.5, fontSize: cols.size }, text]}>{row.plain}</Text>
      </View>
    );
  });
}

function OtherTotals({ view, width }: SumsProps) {
  const { template, accent } = view;
  const ink = INK[template];
  return view.summary.map((row) => {
    const total = row.kind === "total";
    let line: Style = { paddingVertical: 4, paddingHorizontal: 6 };
    let text: Style = { color: TEXT };
    let value: Style = {};
    /** The sizes of the label and of the sum. */
    let [small, large] = [9, 9];
    if (total && template === "modern") {
      line = { backgroundColor: accent, padding: 8, borderRadius: 3, marginTop: 6 };
      text = { color: onAccent(accent), fontWeight: 700 };
      [small, large] = [11, 11];
    } else if (total && template === "classic") {
      line = { borderTopWidth: 1, borderTopColor: ink, paddingVertical: 7, paddingHorizontal: 6, marginTop: 6 };
      text = { color: ink, fontWeight: 700 };
      [small, large] = [11, 11];
    } else if (total) {
      line = { borderTopWidth: 1, borderTopColor: ink, paddingTop: 9, paddingBottom: 4, paddingHorizontal: 6, marginTop: 6 };
      text = { color: ink, fontWeight: 600 };
      value = { color: accentText(accent) };
      [small, large] = [10, 15];
    } else if (row.kind === "balance") {
      line = { paddingTop: 6, paddingBottom: 4, paddingHorizontal: 6 };
      text = { color: template === "classic" ? ink : accentText(accent), fontWeight: 700 };
      [small, large] = [10.5, 10.5];
    }
    large = fitted(large, row.value, besideLabel(width, row.label, small));
    // Both stand on one line, whichever of the two is the larger one, and a long label goes on below it.
    const drop = (1.3 - below(familyOf(template), 1.3)) * (large - small);
    return (
      <View key={row.key}>
        <View style={{ flexDirection: across(view), justifyContent: "space-between", alignItems: "flex-start", ...line }}>
          <Text limit={118} style={{ ...rest, ...text, textAlign: start(view), fontSize: small, marginTop: Math.max(0, drop) }}>
            {row.label}
          </Text>
          <Text style={{ ...text, ...value, fontSize: large, flexShrink: 0, marginTop: Math.max(0, -drop) }}>{row.value}</Text>
        </View>
        {total && template === "classic" && <DoubleRule color={ink} />}
      </View>
    );
  });
}

function Summary({ view }: { view: DocView }) {
  const ledger = view.template === "ledger";
  const cols = columnsOf(view);
  const width = sumsWidth(view.template, cols);
  return (
    <View style={{ flexDirection: across(view), justifyContent: "flex-end", minHeight: view.stamp ? STAMP + 14 : undefined, marginTop: ledger ? 0 : 14 }}>
      {view.stamp && (
        <View style={{ position: "absolute", top: 8, ...(view.rtl ? { right: 46 } : { left: 46 }) }}>
          <Stamp stamp={view.stamp} accent={view.accent} />
        </View>
      )}
      <View style={{ width }}>
        {ledger ? <LedgerTotals view={view} cols={cols} width={width} /> : <OtherTotals view={view} cols={cols} width={width} />}
        {view.reasons.map((reason) => (
          <Text key={reason} limit={width - 12} style={{ fontSize: 8, color: MUTED, paddingTop: 5, paddingHorizontal: 6, textAlign: start(view) }}>
            {reason}
          </Text>
        ))}
      </View>
    </View>
  );
}

function Stamp({ stamp, accent }: { stamp: NonNullable<DocView["stamp"]>; accent: string }) {
  const color = stamp.tone === "accent" ? accentText(accent) : STAMP_COLORS[stamp.tone];
  return (
    <View style={{ width: STAMP, height: STAMP, transform: "rotate(-12deg)" }}>
      <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, borderWidth: 2.4, borderColor: color, borderRadius: STAMP / 2 }} />
      <View style={{ position: "absolute", top: 5, left: 5, right: 5, bottom: 5, borderWidth: 0.8, borderColor: color, borderRadius: STAMP / 2 - 5 }} />
      <View style={{ position: "absolute", left: -3, right: -3, top: 29, height: 28, backgroundColor: "#ffffff", borderTopWidth: 1.6, borderTopColor: color, borderBottomWidth: 1.6, borderBottomColor: color, alignItems: "center", justifyContent: "center" }}>
        <Text limit={90} style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: stampSize(stamp.word), lineHeight: 1, color, textAlign: "center" }}>
          {stamp.word}
        </Text>
      </View>
      {stamp.date ? (
        <Text limit={60} style={{ position: "absolute", left: 0, right: 0, top: 62, fontSize: 6.5, fontWeight: 600, lineHeight: 1, color, textAlign: "center" }}>
          {stamp.date}
        </Text>
      ) : null}
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Payment, notes, terms                                               */
/* ------------------------------------------------------------------ */

function Code({ view }: { view: DocView }) {
  if (!view.code) return null;
  return (
    <View style={{ width: CODE, flexShrink: 0 }}>
      <Svg viewBox={`0 0 ${view.code.size} ${view.code.size}`} style={{ width: CODE, height: CODE }}>
        <Path d={view.code.path} fill="#000000" />
      </Svg>
      <Text limit={CODE} style={{ fontSize: 7.5, color: MUTED, textAlign: "center", marginTop: 4 }}>
        {view.copy.scan}
      </Text>
    </View>
  );
}

/** Without the instructions when these have a place of their own. */
function Account({ view, short = false }: { view: DocView; short?: boolean }) {
  const small: Style = { fontSize: 8.5, lineHeight: 1.5, textAlign: start(view) };
  const link = <Text style={{ ...small, marginTop: 3, color: accentText(view.accent) }}>{view.paymentLink}</Text>;
  return (
    <>
      {view.payment.map((entry) => (
        // Next to the payment code there is less room, so name and value share a line without a column.
        <View key={entry.label} style={{ flexDirection: across(view), flexWrap: view.code ? "wrap" : "nowrap", columnGap: view.code ? 4 : 0 }}>
          <Text style={{ ...small, color: MUTED, width: view.code ? undefined : 88 }}>{entry.label}</Text>
          <Text style={{ ...small, ...(view.code ? { flexShrink: 1 } : rest) }}>{entry.value}</Text>
        </View>
      ))}
      {view.paymentLink ? (view.paymentAddress ? <Link src={view.paymentAddress}>{link}</Link> : link) : null}
      {view.paymentInstructions && !short ? (
        <Text limit={view.code ? 165 : 225} style={{ ...small, marginTop: 4, color: MUTED }}>
          {view.paymentInstructions}
        </Text>
      ) : null}
    </>
  );
}

/**
 * A heading with a text of any length. There is no box around them: only straight on the page can a heading go to the
 * next one together with its text, of which up to three lines are never torn apart.
 */
function Passage({ view, heading, text, style, gap }: { view: DocView; heading: string; text: string; style: Style; gap: number }) {
  return (
    <>
      <View style={{ marginTop: gap }} minPresenceAhead={39}>
        <Label view={view}>{heading}</Label>
      </View>
      <Text limit={480} style={style}>
        {text}
      </Text>
    </>
  );
}

function Footnotes({ view }: { view: DocView }) {
  const hasPayment = view.payment.length > 0 || Boolean(view.paymentInstructions || view.paymentLink);
  if (!hasPayment && !view.notes && !view.terms) return null;
  const small: Style = { fontSize: 8.5, lineHeight: 1.5, textAlign: start(view) };
  const above = hasPayment || view.notes !== "";
  const stacked = isStacked(view);
  const gap = view.template === "ledger" ? 16 : 18;
  return (
    <>
      {above && (
        <View wrap={false} style={{ flexDirection: across(view), columnGap: 24, marginTop: 26 }}>
          {hasPayment && (
            <View style={{ ...rest, flexGrow: 1.35, flexDirection: across(view), columnGap: 14 }}>
              <Code view={view} />
              <View style={rest}>
                <Label view={view}>{view.copy.payment}</Label>
                <Account view={view} short={stacked} />
              </View>
            </View>
          )}
          {view.notes && !stacked ? (
            <View style={rest}>
              <Label view={view}>{view.copy.notes}</Label>
              <Text limit={200} style={small}>
                {view.notes}
              </Text>
            </View>
          ) : null}
        </View>
      )}
      {stacked && view.paymentInstructions ? (
        <Text limit={480} style={{ ...small, marginTop: 8, color: MUTED }}>
          {view.paymentInstructions}
        </Text>
      ) : null}
      {stacked && view.notes ? <Passage view={view} heading={view.copy.notes} text={view.notes} style={small} gap={gap} /> : null}
      {view.terms ? <Passage view={view} heading={view.copy.terms} text={view.terms} style={{ ...small, color: MUTED }} gap={(above ? 0 : 26) + gap} /> : null}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Heads                                                               */
/* ------------------------------------------------------------------ */

type HeadProps = { view: DocView; logo: LogoSize | null };
const side = (view: DocView) => (view.rtl ? "flex-end" : "flex-start");
const far = (view: DocView) => (view.rtl ? "flex-start" : "flex-end");

function Sender({ view, logo, name, style }: HeadProps & { name: Style; style?: Style }) {
  return (
    <View style={style}>
      <Logo view={view} logo={logo} maxWidth={170} maxHeight={52} align={side(view)} gap={8} />
      {view.business.name ? (
        <Text limit={250} style={{ textAlign: start(view), ...name }}>
          {view.business.name}
        </Text>
      ) : null}
      <Lines view={view} lines={view.business.lines} style={contact} />
    </View>
  );
}

function Receiver({ view, style, name, lines = contact }: { view: DocView; style?: Style; name: Style; lines?: Style }) {
  return (
    <View style={style}>
      <Label view={view}>{view.labels.billTo}</Label>
      {view.client.name ? <Text style={{ textAlign: start(view), ...name }}>{view.client.name}</Text> : null}
      <Lines view={view} lines={view.client.lines} style={lines} />
    </View>
  );
}

function LedgerHead({ view, logo }: HeadProps) {
  const ink = INK.ledger;
  const color = tint(view.accent, 0.42);
  const rule: Style = view.rtl ? { borderRightWidth: 0.6, borderRightColor: color } : { borderLeftWidth: 0.6, borderLeftColor: color };
  return (
    <>
      <View style={{ flexDirection: across(view), justifyContent: "space-between", columnGap: 24 }}>
        <Sender view={view} logo={logo} style={rest} name={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: fittedWords(15, view.business.name, 170), lineHeight: 1.25, color: ink, marginBottom: 2 }} />
        <View style={{ alignItems: far(view), flexShrink: 0, maxWidth: "58%" }}>
          <Text limit={290} style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: fittedWords(31, view.title, 270), lineHeight: 1.05, color: accentText(view.accent), textAlign: end(view) }}>
            {view.title}
          </Text>
          {view.number ? <Text style={{ fontSize: 10.5, fontWeight: 500, color: ink, marginTop: 6 }}>{view.number}</Text> : null}
        </View>
      </View>
      <View style={{ flexDirection: across(view), marginTop: 26, borderTopWidth: 1.2, borderTopColor: ink }}>
        <Receiver view={view} style={{ ...rest, paddingTop: 7, ...(view.rtl ? { paddingLeft: 14 } : { paddingRight: 14 }) }} name={{ fontWeight: 600, fontSize: 10.5, color: ink }} />
        {view.meta.map((entry) => (
          <View key={entry.key} style={{ paddingTop: 7, paddingHorizontal: 10, maxWidth: 110, ...rule }}>
            <Label view={view} limit={90}>
              {entry.label}
            </Label>
            <Text limit={90} style={{ fontWeight: 500, color: ink, textAlign: start(view), fontSize: fittedWords(9, entry.value, 90) }}>
              {entry.value}
            </Text>
          </View>
        ))}
      </View>
    </>
  );
}

function ModernHead({ view, logo }: HeadProps) {
  const { accent } = view;
  const ink = INK.modern;
  const card: Style = { ...rest, backgroundColor: tint(accent, 0.06), borderRadius: 4, padding: 10 };
  const due = view.meta.find((entry) => entry.key === "due");
  const on = onAccent(accent);
  return (
    <>
      <View style={{ flexDirection: across(view), justifyContent: "space-between", columnGap: 24 }}>
        <Sender view={view} logo={logo} style={rest} name={{ fontSize: fittedWords(13, view.business.name, 180), fontWeight: 700, color: ink }} />
        <View style={{ alignItems: far(view), flexShrink: 0, maxWidth: "58%" }}>
          <Text limit={280} style={{ fontSize: fittedWords(27, view.title, 280), fontWeight: 700, lineHeight: 1.1, color: accentText(accent), textAlign: end(view) }}>
            {view.title}
          </Text>
          {view.number ? <Text style={{ fontSize: 10, color: MUTED, marginTop: 4 }}>{view.number}</Text> : null}
        </View>
      </View>
      <View style={{ flexDirection: across(view), columnGap: 10, marginTop: 26 }}>
        <Receiver view={view} style={card} name={{ fontWeight: 600, color: ink, fontSize: 9.5 }} lines={{ ...contact, color: QUIET }} />
        <View style={card}>
          <Label view={view}>{view.copy.details}</Label>
          {view.meta.map((entry) => (
            <View key={entry.key} style={{ flexDirection: across(view), justifyContent: "space-between", columnGap: 8 }}>
              <Text limit={62} style={{ color: QUIET, fontSize: 8.5, flexShrink: 0, maxWidth: 66 }}>
                {entry.label}
              </Text>
              <Text limit={78} style={{ ...rest, color: ink, fontSize: fittedWords(8.5, entry.value, 78), fontWeight: 500, textAlign: end(view) }}>
                {entry.value}
              </Text>
            </View>
          ))}
        </View>
        <View style={{ ...card, backgroundColor: accent }}>
          <Text style={{ color: on, fontSize: 8, fontWeight: 600, marginBottom: 4, textAlign: start(view) }}>{view.labels.balance}</Text>
          <Text style={{ color: on, fontSize: fitted(16, view.balanceDue, 142), fontWeight: 700, lineHeight: 1.2, textAlign: start(view) }}>{view.balanceDue}</Text>
          {due ? <Text style={{ color: on, fontSize: 8, marginTop: 4, textAlign: start(view) }}>{`${due.label}: ${due.value}`}</Text> : null}
        </View>
      </View>
    </>
  );
}

function ClassicHead({ view, logo }: HeadProps) {
  const accent = accentText(view.accent);
  const ink = INK.classic;
  return (
    <>
      <View style={{ alignItems: "center" }}>
        <Logo view={view} logo={logo} maxWidth={160} maxHeight={48} align="center" gap={8} />
        {view.business.name ? (
          <Text limit={440} style={{ fontSize: 18, fontWeight: 700, lineHeight: 1.2, color: ink, textAlign: "center" }}>
            {view.business.name}
          </Text>
        ) : null}
        {view.business.lines.length > 0 ? (
          <View style={{ flexDirection: across(view), flexWrap: "wrap", justifyContent: "center", columnGap: 12, marginTop: 4, maxWidth: 440 }}>
            {view.business.lines.map((line, i) => (
              <Text key={i} limit={420} style={contact}>
                {line}
              </Text>
            ))}
          </View>
        ) : null}
      </View>
      <View style={{ marginTop: 14, borderTopWidth: 2, borderTopColor: accent }} />
      <View style={{ marginTop: 2, borderTopWidth: 0.6, borderTopColor: accent }} />
      <View style={{ alignItems: "center", marginTop: 18 }}>
        <Text limit={440} style={{ fontSize: 24, lineHeight: 1.15, color: accent, textAlign: "center" }}>
          {view.title}
        </Text>
        {view.number ? (
          <Text limit={300} style={{ fontSize: 9.5, color: MUTED, marginTop: 2, fontStyle: "italic" }}>
            {`${view.copy.number} ${view.number}`}
          </Text>
        ) : null}
      </View>
      <View style={{ flexDirection: across(view), justifyContent: "space-between", columnGap: 24, marginTop: 22 }}>
        <Receiver view={view} style={rest} name={{ fontWeight: 700, color: ink, fontSize: 10 }} lines={{ fontSize: 9, color: "#374151" }} />
        <View style={{ width: 200 }}>
          {view.meta.map((entry) => (
            <View key={entry.key} style={{ flexDirection: across(view), justifyContent: "space-between", columnGap: 10, paddingVertical: 2, borderBottomWidth: 0.6, borderBottomColor: BORDER }}>
              <Text limit={90} style={{ fontStyle: "italic", color: MUTED, flexShrink: 0, maxWidth: 94 }}>
                {entry.label}
              </Text>
              <Text limit={92} style={{ ...rest, color: ink, textAlign: end(view) }}>
                {entry.value}
              </Text>
            </View>
          ))}
        </View>
      </View>
    </>
  );
}

function MinimalHead({ view, logo }: HeadProps) {
  const ink = INK.minimal;
  return (
    <>
      <View style={{ flexDirection: across(view), justifyContent: "space-between", alignItems: "flex-start", columnGap: 24 }}>
        <View style={{ alignItems: side(view) }}>
          <Text limit={280} style={{ fontSize: fittedWords(27, view.title, 310), fontWeight: 400, color: ink, lineHeight: 1.1 }}>
            {view.title}
          </Text>
          {view.number ? <Text style={{ fontSize: 9.5, color: MUTED, marginTop: 5 }}>{view.number}</Text> : null}
          <View style={{ width: 28, height: 3, backgroundColor: view.accent, marginTop: 12 }} />
        </View>
        <Logo view={view} logo={logo} maxWidth={150} maxHeight={44} align={far(view)} />
      </View>
      <View style={{ flexDirection: across(view), columnGap: 24, marginTop: 34 }}>
        <View style={rest}>
          <Label view={view}>{view.copy.from}</Label>
          <Text style={{ fontWeight: 600, color: ink, textAlign: start(view) }}>{view.business.name}</Text>
          <Lines view={view} lines={view.business.lines} style={contact} />
        </View>
        <Receiver view={view} style={rest} name={{ fontWeight: 600, color: ink }} />
        <View style={{ width: 140 }}>
          {view.meta.map((entry) => (
            <View key={entry.key} style={{ marginBottom: 7 }}>
              <Text style={{ fontSize: 8, fontWeight: 600, color: MUTED, textAlign: start(view) }}>{entry.label}</Text>
              <Text style={{ color: ink, textAlign: start(view) }}>{entry.value}</Text>
            </View>
          ))}
        </View>
      </View>
    </>
  );
}

const HEADS: Record<TemplateId, (props: HeadProps) => ReactNode> = { ledger: LedgerHead, modern: ModernHead, classic: ClassicHead, minimal: MinimalHead };

/* ------------------------------------------------------------------ */
/* Pages                                                               */
/* ------------------------------------------------------------------ */

function SheetPage({ view, children }: { view: DocView; children: ReactNode }) {
  const { top, bottom, x } = MARGIN[view.template];
  const family = familyOf(view.template);
  return (
    <TypeContext value={{ family, size: 9, lineHeight: 1.3 }}>
      <Page size="A4" wrap style={{ paddingTop: top, paddingBottom: bottom, paddingHorizontal: x, fontFamily: family, fontSize: 9, color: TEXT }}>
        {children}
      </Page>
    </TypeContext>
  );
}

const about = (view: DocView) => ({ language: view.lang, author: view.author || undefined, creator: "InvoiceCraft", producer: "InvoiceCraft" });

export function DocumentPdf({ view, logo }: HeadProps) {
  const { x } = MARGIN[view.template];
  const { copy } = view;
  const label = [view.title, view.number].filter(Boolean).join(" ");
  const Head = HEADS[view.template];
  const small: Style = { position: "absolute", left: x, right: x, fontSize: 7.5, color: MUTED };
  return (
    <Document {...about(view)} title={view.pdfTitle} subject={view.subject || view.docTypeLabel}>
      <SheetPage view={view}>
        {view.template === "modern" && <View fixed style={{ position: "absolute", top: 0, left: 0, right: 0, height: 6, backgroundColor: view.accent }} />}
        {/* A single page needs no page number. From the second page on, each says where it belongs. */}
        <Text fixed limit={455} style={{ ...small, top: 20, textAlign: end(view) }} render={({ pageNumber }) => (pageNumber > 1 ? `${label}, ${copy.continued}` : "")} />
        <Text fixed limit={455} style={{ ...small, top: PAGE.height - 34, textAlign: end(view) }} render={({ pageNumber, totalPages }) => (totalPages > 1 ? copy.page.replace("{page}", String(pageNumber)).replace("{pages}", String(totalPages)) : "")} />
        <Head view={view} logo={logo} />
        {view.subject ? (
          <Text
            limit={490}
            style={
              view.template === "ledger"
                ? { fontFamily: DISPLAY, fontWeight: 700, fontSize: 15, lineHeight: 1.25, color: INK.ledger, marginTop: 22, textAlign: start(view) }
                : { fontWeight: 600, fontSize: 11.5, color: INK[view.template], marginTop: 24, textAlign: start(view) }
            }
          >
            {view.subject}
          </Text>
        ) : null}
        <Table view={view} />
        <Footnotes view={view} />
      </SheetPage>
    </Document>
  );
}

/** The reminder letter for an invoice, on the same paper. */
export function LetterPdf({ view, logo, letter, date }: HeadProps & { letter: Letter; date: string }) {
  const ledger = view.template === "ledger";
  const ink = INK[view.template];
  const body: Style = { fontSize: 10, lineHeight: 1.55, color: ink, textAlign: start(view) };
  const heading: Style = ledger ? { fontFamily: DISPLAY, fontWeight: 700, fontSize: 15, lineHeight: 1.25 } : { fontWeight: 700, fontSize: 13, lineHeight: 1.25 };
  return (
    <Document {...about(view)} title={letter.subject} subject={letter.subject}>
      <SheetPage view={view}>
        <Sender view={view} logo={logo} name={{ ...heading, color: ink, marginBottom: 2 }} />
        <View style={{ marginTop: 34, borderTopWidth: ledger ? 1.2 : 0, borderTopColor: ink, paddingTop: ledger ? 9 : 0, flexDirection: across(view), justifyContent: "space-between", columnGap: 24 }}>
          <View style={rest}>
            <Text limit={260} style={{ fontWeight: 600, fontSize: 10.5, color: ink, textAlign: start(view) }}>
              {view.client.name}
            </Text>
            <Lines view={view} lines={view.client.lines} style={{ ...contact, fontSize: 9 }} />
          </View>
          <Text style={{ color: ink, flexShrink: 0 }}>{date}</Text>
        </View>
        <Text limit={480} style={{ ...heading, color: ink, marginTop: 34, textAlign: start(view) }}>
          {letter.subject}
        </Text>
        <Text limit={480} style={{ ...body, marginTop: 14 }}>
          {letter.greeting}
        </Text>
        {letter.paragraphs.map((paragraph) => (
          <Text key={paragraph} limit={480} style={{ ...body, marginTop: 10 }}>
            {paragraph}
          </Text>
        ))}
        <Text limit={480} style={{ ...body, marginTop: 20 }}>
          {letter.closing}
        </Text>
        <Lines view={view} lines={letter.sender.split("\n")} style={body} />
        {view.code && (
          <View wrap={false} style={{ marginTop: 34, flexDirection: across(view), columnGap: 14 }}>
            <Code view={view} />
            <View style={rest}>
              <Label view={view}>{view.copy.payment}</Label>
              <Account view={view} />
            </View>
          </View>
        )}
      </SheetPage>
    </Document>
  );
}
