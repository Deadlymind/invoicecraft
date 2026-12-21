import { Text } from "./pdf-text";
import { Document, Font, Image, Page, View } from "@react-pdf/renderer";
import type { Style } from "@react-pdf/stylesheet";
import type { ReactNode } from "react";
import { onAccent, tint, type DocView } from "@/lib/view-model";
import { BORDER, COLS, FONT_SANS, FONT_SERIF, HAIRLINE, INK, MARGIN, MUTED, PAGE, SUBTLE, TEXT } from "./tokens";

type Variant = "modern" | "classic" | "minimal";
export interface LogoSize {
  width: number;
  height: number;
}

let fontsRegistered = false;

/** Registers the embedded IBM Plex fonts (OFL). `base` is a URL or directory prefix. */
export function registerPdfFonts(base: string) {
  if (fontsRegistered) return;
  const f = (name: string) => `${base.replace(/\/$/, "")}/${name}`;
  Font.register({
    family: FONT_SANS,
    fonts: [
      { src: f("IBMPlexSans-Regular.woff"), fontWeight: 400 },
      { src: f("IBMPlexSans-Italic.woff"), fontWeight: 400, fontStyle: "italic" },
      { src: f("IBMPlexSans-Medium.woff"), fontWeight: 500 },
      { src: f("IBMPlexSans-SemiBold.woff"), fontWeight: 600 },
      { src: f("IBMPlexSans-Bold.woff"), fontWeight: 700 },
    ],
  });
  Font.register({
    family: FONT_SERIF,
    fonts: [
      { src: f("IBMPlexSerif-Regular.woff"), fontWeight: 400 },
      { src: f("IBMPlexSerif-Italic.woff"), fontWeight: 400, fontStyle: "italic" },
      { src: f("IBMPlexSerif-SemiBold.woff"), fontWeight: 500 },
      { src: f("IBMPlexSerif-SemiBold.woff"), fontWeight: 600 },
      { src: f("IBMPlexSerif-Bold.woff"), fontWeight: 700 },
    ],
  });
  // No dictionary hyphenation (it mangles names); long unbroken strings such as IBANs may still wrap.
  Font.registerHyphenationCallback((word) => (word.length > 24 ? Array.from(word) : [word]));
  fontsRegistered = true;
}

/* ------------------------------------------------------------------ */
/* Shared building blocks                                              */
/* ------------------------------------------------------------------ */

function Lines({ lines, style }: { lines: string[]; style?: Style }) {
  return (
    <>
      {lines.map((l, i) => (
        <Text key={i} style={style}>
          {l}
        </Text>
      ))}
    </>
  );
}

const nbsp = (s: string) => s.replace(/ /g, "\u00a0");

function cell(w: number | undefined, align: "left" | "right" = "right"): Style {
  return w
    ? { width: w, flexGrow: 0, flexShrink: 0, textAlign: align, paddingHorizontal: 6 }
    : { flexGrow: 1, flexShrink: 1, flexBasis: 0, textAlign: align, paddingHorizontal: 6 };
}

function TableHeader({ view, variant }: { view: DocView; variant: Variant }) {
  const accent = view.accent;
  const headerStyle: Style =
    variant === "modern"
      ? { backgroundColor: accent, color: onAccent(accent), borderRadius: 3 }
      : variant === "classic"
        ? { borderTopWidth: 1, borderTopColor: INK, borderBottomWidth: 1, borderBottomColor: INK, color: INK }
        : { borderBottomWidth: 1, borderBottomColor: INK, color: MUTED };
  const t: Style = { color: headerStyle.color, fontSize: view.lang === "en" ? 7.5 : 7, fontWeight: 600, textTransform: "uppercase", letterSpacing: view.lang === "en" ? (variant === "classic" ? 1 : 0.6) : 0 };
  const { columns } = view;
  return (
    <View fixed style={{ flexDirection: view.rtl ? "row-reverse" : "row", paddingVertical: 7, ...headerStyle }}>
      <Text style={[cell(undefined, "left"), t]}>{view.copy.description}</Text>
      <Text style={[cell(COLS.qty), t]}>{view.copy.quantity}</Text>
      {columns.unit && <Text style={[cell(COLS.unit, "left"), t]}>{view.copy.unit}</Text>}
      <Text style={[cell(COLS.price), t]}>{view.copy.price}</Text>
      {columns.discount && <Text style={[cell(COLS.discount), t]}>{view.copy.discount}</Text>}
      {columns.tax && <Text style={[cell(COLS.tax), t]}>{view.copy.tax}</Text>}
      <Text style={[cell(COLS.amount), t]}>{view.copy.amount}</Text>
    </View>
  );
}

function ItemsTable({ view, variant }: { view: DocView; variant: Variant }) {
  const { columns } = view;
  return (
    <View style={{ marginTop: 22 }}>
      <TableHeader view={view} variant={variant} />
      {view.items.map((it, i) => (
        <View
          key={it.id}
          wrap={false}
          style={{
            flexDirection: view.rtl ? "row-reverse" : "row",
            paddingVertical: 8,
            borderBottomWidth: 0.75,
            borderBottomColor: variant === "classic" ? BORDER : HAIRLINE,
            backgroundColor: variant === "modern" && i % 2 === 1 ? "#fafafa" : undefined,
            fontSize: 9,
            color: TEXT,
          }}
        >
          <View style={cell(undefined, "left")}>
            <Text limit={146} style={{ fontWeight: 500, color: INK }}>{it.description || " "}</Text>
            {it.details ? <Text limit={146} style={{ color: MUTED, fontSize: 8, marginTop: 2 }}>{it.details}</Text> : null}
          </View>
          <Text style={cell(COLS.qty)}>{it.quantity}</Text>
          {columns.unit && <Text style={[cell(COLS.unit, "left"), { color: MUTED }]}>{it.unit}</Text>}
          <Text style={cell(COLS.price)}>{it.unitPrice}</Text>
          {columns.discount && <Text style={cell(COLS.discount)}>{it.discount}</Text>}
          {columns.tax && <Text style={cell(COLS.tax)}>{it.tax}</Text>}
          <Text style={[cell(COLS.amount), { fontWeight: 500, color: INK }]}>{it.amount}</Text>
        </View>
      ))}
      {view.items.length === 0 && <Text style={{ paddingVertical: 14, paddingHorizontal: 6, color: SUBTLE, fontSize: 9 }}>{view.copy.empty}</Text>}
    </View>
  );
}

function Summary({ view, variant }: { view: DocView; variant: Variant }) {
  const accent = view.accent;
  return (
    <View wrap={false} style={{ flexDirection: view.rtl ? "row-reverse" : "row", justifyContent: "flex-end", marginTop: 14 }}>
      <View style={{ width: 236 }}>
        {view.summary.map((row, i) => {
          const isTotal = row.kind === "total";
          const isBalance = row.kind === "balance";
          let style: Style = {
            flexDirection: view.rtl ? "row-reverse" : "row",
            justifyContent: "space-between",
            paddingVertical: 4,
            paddingHorizontal: 6,
            fontSize: 9,
            color: row.kind === "muted" ? MUTED : TEXT,
          };
          if (isTotal && variant === "modern") {
            style = { ...style, backgroundColor: accent, color: onAccent(accent), fontWeight: 700, fontSize: 11, paddingVertical: 8, paddingHorizontal: 8, borderRadius: 3, marginTop: 6 };
          } else if (isTotal && variant === "classic") {
            style = { ...style, borderTopWidth: 1, borderTopColor: INK, fontWeight: 700, fontSize: 11, color: INK, paddingVertical: 7, marginTop: 6 };
          } else if (isTotal) {
            style = { ...style, borderTopWidth: 1, borderTopColor: INK, fontWeight: 600, fontSize: 10, color: INK, paddingTop: 9, marginTop: 6, alignItems: "center" };
          } else if (isBalance) {
            style = { ...style, fontWeight: 700, fontSize: 10.5, color: variant === "classic" ? INK : accent, paddingTop: 6 };
          }
          return (
            <View key={i}>
              <View style={style}>
                <Text limit={118} style={{ color: style.color, fontWeight: style.fontWeight, fontSize: style.fontSize, flexShrink: 1 }}>{row.label}</Text>
                <Text style={isTotal && variant === "minimal" ? { color: accent, fontSize: 15, fontWeight: 600 } : { color: style.color, fontSize: style.fontSize, fontWeight: style.fontWeight }}>{row.value}</Text>
              </View>
              {isTotal && variant === "classic" && (
                <View>
                  <View style={{ borderTopWidth: 0.75, borderTopColor: INK }} />
                  <View style={{ borderTopWidth: 0.75, borderTopColor: INK, marginTop: 1.5 }} />
                </View>
              )}
            </View>
          );
        })}
      </View>
    </View>
  );
}

function SectionLabel({ children, variant, accent }: { children: ReactNode; variant: Variant; accent: string }) {
  const style: Style =
    variant === "classic"
      ? { fontSize: 8, fontStyle: "italic", color: accent, marginBottom: 4, letterSpacing: 0.3 }
      : { fontSize: 7, fontWeight: 600, textTransform: "uppercase", letterSpacing: 1, color: variant === "modern" ? accent : SUBTLE, marginBottom: 5 };
  return <Text style={style}>{children}</Text>;
}

function Footnotes({ view, variant }: { view: DocView; variant: Variant }) {
  const hasPayment = view.payment.length > 0 || Boolean(view.paymentInstructions) || Boolean(view.paymentLink);
  if (!hasPayment && !view.notes && !view.terms) return null;
  const small: Style = { fontSize: 8.5, color: TEXT, lineHeight: 1.5 };
  return (
    <View style={{ marginTop: 28 }}>
      {(hasPayment || view.notes) && (
        <View wrap={false} style={{ flexDirection: view.rtl ? "row-reverse" : "row", columnGap: 28 }}>
          {hasPayment && (
            <View style={{ flex: 1 }}>
              <SectionLabel variant={variant} accent={view.accent}>{view.copy.payment}</SectionLabel>
              {view.payment.map((p) => (
                <View key={p.label} style={{ flexDirection: view.rtl ? "row-reverse" : "row" }}>
                  <Text style={[small, { width: 88, color: MUTED }]}>{p.label}</Text>
                  <Text style={[small, { flex: 1 }]}>{p.value}</Text>
                </View>
              ))}
              {view.paymentLink ? <Text style={[small, { marginTop: 3, color: view.accent }]}>{view.paymentLink}</Text> : null}
              {view.paymentInstructions ? <Text limit={225} style={[small, { marginTop: 4, color: MUTED }]}>{view.paymentInstructions}</Text> : null}
            </View>
          )}
          {view.notes ? (
            <View style={{ flex: 1 }}>
              <SectionLabel variant={variant} accent={view.accent}>{view.copy.notes}</SectionLabel>
              <Text limit={225} style={small}>{view.notes}</Text>
            </View>
          ) : null}
        </View>
      )}
      {view.terms ? (
        <View style={{ marginTop: 18 }} minPresenceAhead={40}>
          <SectionLabel variant={variant} accent={view.accent}>{view.copy.terms}</SectionLabel>
          <Text limit={480} style={[small, { color: MUTED }]}>{view.terms}</Text>
        </View>
      ) : null}
    </View>
  );
}

function PageChrome({ view, variant }: { view: DocView; variant: Variant }) {
  const m = MARGIN[variant];
  const label = [view.title, view.number].filter(Boolean).join(" ");
  return (
    <>
      {variant === "modern" && <View fixed style={{ position: "absolute", top: 0, left: 0, right: 0, height: 6, backgroundColor: view.accent }} />}
      <Text limit={455}
        fixed
        style={{ position: "absolute", top: 18, left: m.x, right: m.x, fontSize: 7.5, color: SUBTLE, textAlign: "right" }}
        render={({ pageNumber }) => (pageNumber > 1 ? `${label} — ${view.copy.continued}` : "")}
      />
      {variant !== "classic" && (
        <View fixed style={{ position: "absolute", top: PAGE.height - 36, left: m.x, right: m.x, borderTopWidth: 0.5, borderTopColor: BORDER }} />
      )}
      {variant !== "classic" && (
        <Text limit={312} fixed style={{ position: "absolute", top: PAGE.height - 30, left: m.x, fontSize: 7.5, color: SUBTLE }}>
          {label}
        </Text>
      )}
      <Text limit={455}
        fixed
        style={{ position: "absolute", top: PAGE.height - 30, left: m.x, right: m.x, fontSize: 7.5, color: SUBTLE, textAlign: variant === "classic" ? "center" : "right" }}
        render={({ pageNumber, totalPages }) => {
          const number = view.copy.page.replace("{page}", String(pageNumber)).replace("{pages}", String(totalPages));
          return variant === "classic" ? `${label}  —  ${number}` : number;
        }}
      />
    </>
  );
}

function Logo({ src, size, align }: { src: string; size: LogoSize | null; align: "left" | "center" | "right" }) {
  if (!src || !size) return null;
  return (
    <View style={{ flexDirection: "row", justifyContent: align === "left" ? "flex-start" : align === "right" ? "flex-end" : "center" }}>
      {/* eslint-disable-next-line jsx-a11y/alt-text -- react-pdf Image has no alt */}
      <Image src={src} style={{ width: size.width, height: size.height }} />
    </View>
  );
}

/** Fits the logo's natural size into a box, like CSS max-width/max-height. */
export function fitLogo(natural: LogoSize | null, maxW: number, maxH: number): LogoSize | null {
  if (!natural || !natural.width || !natural.height) return null;
  // CSS px → pt for natural size, then fit.
  const w = natural.width * 0.75;
  const h = natural.height * 0.75;
  const scale = Math.min(1, maxW / w, maxH / h);
  return { width: w * scale, height: h * scale };
}

/* ------------------------------------------------------------------ */
/* Templates                                                           */
/* ------------------------------------------------------------------ */

function ModernBody({ view, logo }: { view: DocView; logo: LogoSize | null }) {
  const accent = view.accent;
  const card: Style = { flex: 1, backgroundColor: tint(accent, 0.06), borderRadius: 4, padding: 10 };
  const size = fitLogo(logo, 170, 52);
  // The balance card shows the due date; with no due date it shows nothing, never the next line of details.
  const due = view.meta.find((m) => m.label === view.labels.dueDate);
  return (
    <>
      <View style={{ flexDirection: view.rtl ? "row-reverse" : "row", justifyContent: "space-between", columnGap: 24 }}>
        <View style={{ flexShrink: 1 }}>
          <Logo src={view.logo} size={size} align="left" />
          {view.business.name ? (
            <Text style={{ fontSize: 13, fontWeight: 700, color: INK, marginTop: view.logo && size ? 8 : 0 }}>{view.business.name}</Text>
          ) : null}
          <Lines lines={view.business.lines} style={{ fontSize: 8.5, color: MUTED }} />
        </View>
        <View style={{ alignItems: "flex-end", flexShrink: 0, maxWidth: "58%" }}>
          <Text limit={280} style={{ fontSize: 24, fontWeight: 700, color: accent, letterSpacing: 1, textTransform: "uppercase", lineHeight: 1.1 }}>
            {view.title}
          </Text>
          {view.number ? <Text style={{ fontSize: 10, color: MUTED, marginTop: 4 }}># {view.number}</Text> : null}
        </View>
      </View>

      <View style={{ flexDirection: view.rtl ? "row-reverse" : "row", columnGap: 10, marginTop: 26 }}>
        <View style={card}>
          <SectionLabel variant="modern" accent={accent}>
            {view.labels.billTo}
          </SectionLabel>
          <Text style={{ fontWeight: 600, color: INK, fontSize: 9.5 }}>{view.client.name || "—"}</Text>
          <Lines lines={view.client.lines} style={{ fontSize: 8.5, color: MUTED }} />
        </View>
        <View style={card}>
          <SectionLabel variant="modern" accent={accent}>{view.copy.details}</SectionLabel>
          {view.meta.map((m) => (
            <View key={m.label} style={{ flexDirection: view.rtl ? "row-reverse" : "row", justifyContent: "space-between", columnGap: 8, fontSize: 8.5 }}>
              <Text limit={62} style={{ color: MUTED, fontSize: 8.5, flexShrink: 1 }}>{m.label}</Text>
              <Text limit={68} style={{ color: INK, fontSize: 8.5, fontWeight: 500, textAlign: "right" }}>{m.value}</Text>
            </View>
          ))}
        </View>
        <View style={[card, { backgroundColor: accent, color: onAccent(accent) }]}>
          <Text style={{ color: onAccent(accent), fontSize: 7, fontWeight: 600, textTransform: "uppercase", letterSpacing: 1, opacity: 0.85, marginBottom: 5 }}>
            {view.labels.balance}
          </Text>
          <Text style={{ color: onAccent(accent), fontSize: 16, fontWeight: 700, lineHeight: 1.2 }}>{view.balanceDue}</Text>
          {due ? <Text style={{ color: onAccent(accent), fontSize: 8, opacity: 0.85, marginTop: 4 }}>{`${due.label}: ${due.value}`}</Text> : null}
        </View>
      </View>
    </>
  );
}

function ClassicBody({ view, logo }: { view: DocView; logo: LogoSize | null }) {
  const accent = view.accent;
  const size = fitLogo(logo, 160, 48);
  return (
    <>
      <View style={{ alignItems: "center" }}>
        {view.logo && size ? (
          <View style={{ marginBottom: 8 }}>
            <Logo src={view.logo} size={size} align="center" />
          </View>
        ) : null}
        {view.business.name ? (
          <Text style={{ fontSize: 16, fontWeight: 700, color: INK, letterSpacing: 2, textTransform: "uppercase", textAlign: "center" }}>
            {view.business.name}
          </Text>
        ) : null}
        {view.business.lines.length > 0 ? (
          <View style={{ flexDirection: view.rtl ? "row-reverse" : "row", flexWrap: "wrap", justifyContent: "center", marginTop: 4, maxWidth: 440 }}>
            {view.business.lines.map((l, i) => (
              <Text key={i} style={{ fontSize: 8.5, color: MUTED }}>
                {i > 0 ? "\u00a0\u00a0·\u00a0\u00a0" : ""}
                {nbsp(l)}
              </Text>
            ))}
          </View>
        ) : null}
      </View>
      <View style={{ marginTop: 14, borderTopWidth: 2, borderTopColor: accent }} />
      <View style={{ marginTop: 2, borderTopWidth: 0.5, borderTopColor: accent }} />

      <View style={{ alignItems: "center", marginTop: 18 }}>
        <Text limit={280} style={{ fontSize: 20, letterSpacing: 5, color: accent, textTransform: "uppercase" }}>{view.title}</Text>
        {view.number ? <Text style={{ fontSize: 9.5, color: MUTED, marginTop: 2, fontStyle: "italic" }}>{view.copy.number} {view.number}</Text> : null}
      </View>

      <View style={{ flexDirection: view.rtl ? "row-reverse" : "row", justifyContent: "space-between", columnGap: 24, marginTop: 22 }}>
        <View style={{ flex: 1 }}>
          <SectionLabel variant="classic" accent={accent}>
            {view.labels.billTo}
          </SectionLabel>
          <Text style={{ fontWeight: 700, color: INK, fontSize: 10 }}>{view.client.name || "—"}</Text>
          <Lines lines={view.client.lines} style={{ fontSize: 9, color: TEXT }} />
        </View>
        <View style={{ width: 200 }}>
          {view.meta.map((m) => (
            <View
              key={m.label}
              style={{ flexDirection: view.rtl ? "row-reverse" : "row", justifyContent: "space-between", columnGap: 10, fontSize: 9, paddingVertical: 2, borderBottomWidth: 0.5, borderBottomColor: BORDER }}
            >
              <Text limit={90} style={{ fontStyle: "italic", color: MUTED }}>{m.label}</Text>
              <Text limit={92} style={{ color: INK }}>{m.value}</Text>
            </View>
          ))}
        </View>
      </View>
    </>
  );
}

function MinimalBody({ view, logo }: { view: DocView; logo: LogoSize | null }) {
  const accent = view.accent;
  const size = fitLogo(logo, 150, 44);
  return (
    <>
      <View style={{ flexDirection: view.rtl ? "row-reverse" : "row", justifyContent: "space-between", alignItems: "flex-start", columnGap: 24 }}>
        <View>
          <Text limit={280} style={{ fontSize: 26, fontWeight: 400, color: INK, letterSpacing: -0.3, lineHeight: 1.1 }}>{view.title}</Text>
          {view.number ? <Text style={{ fontSize: 9.5, color: MUTED, marginTop: 5 }}>{view.number}</Text> : null}
          <View style={{ width: 28, height: 3, backgroundColor: accent, marginTop: 12 }} />
        </View>
        <Logo src={view.logo} size={size} align="right" />
      </View>

      <View style={{ flexDirection: view.rtl ? "row-reverse" : "row", columnGap: 24, marginTop: 34 }}>
        <View style={{ flex: 1 }}>
          <SectionLabel variant="minimal" accent={accent}>{view.copy.from}</SectionLabel>
          <Text style={{ fontWeight: 600, color: INK }}>{view.business.name || "—"}</Text>
          <Lines lines={view.business.lines} style={{ fontSize: 8.5, color: MUTED }} />
        </View>
        <View style={{ flex: 1 }}>
          <SectionLabel variant="minimal" accent={accent}>
            {view.labels.billTo}
          </SectionLabel>
          <Text style={{ fontWeight: 600, color: INK }}>{view.client.name || "—"}</Text>
          <Lines lines={view.client.lines} style={{ fontSize: 8.5, color: MUTED }} />
        </View>
        <View style={{ width: 140 }}>
          {view.meta.map((m) => (
            <View key={m.label} style={{ marginBottom: 6 }}>
              <SectionLabel variant="minimal" accent={accent}>
                {m.label}
              </SectionLabel>
              <Text style={{ color: INK, marginTop: -3 }}>{m.value}</Text>
            </View>
          ))}
        </View>
      </View>
    </>
  );
}

export function DocumentPdf({ view, logo }: { view: DocView; logo: LogoSize | null }) {
  const variant: Variant = view.template;
  const m = MARGIN[variant];
  const family = variant === "classic" ? FONT_SERIF : FONT_SANS;
  return (
    <Document language={view.lang} title={view.pdfTitle} author={view.author || undefined} subject={view.docTypeLabel} creator="InvoiceCraft" producer="InvoiceCraft">
      <Page
        size="A4"
        wrap
        style={{ paddingTop: m.top, paddingBottom: m.bottom, paddingHorizontal: m.x, fontFamily: family, fontSize: 9, color: TEXT }}
      >
        <PageChrome view={view} variant={variant} />
        {variant === "modern" && <ModernBody view={view} logo={logo} />}
        {variant === "classic" && <ClassicBody view={view} logo={logo} />}
        {variant === "minimal" && <MinimalBody view={view} logo={logo} />}
        <ItemsTable view={view} variant={variant} />
        <Summary view={view} variant={variant} />
        <Footnotes view={view} variant={variant} />
      </Page>
    </Document>
  );
}
