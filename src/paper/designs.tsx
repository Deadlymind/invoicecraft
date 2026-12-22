import type { CSSProperties } from "react";
import { t } from "@/i18n";
import { accentText, onAccent, tint, type DocView } from "@/lib/view-model";
import type { TemplateId } from "@/lib/types";
import { box, DISPLAY, Footnotes, Hint, Label, Lines, Logo, pt, Sheet, Subject, Summary, Table } from "./blocks";
import { Region } from "./edit";
import { fitted, fittedWords } from "./measure";
import { BORDER, INK, MUTED, QUIET } from "./tokens";

/** The heads of the four designs. Everything below the head is shared: see blocks.tsx. */

const contact: CSSProperties = { fontSize: pt(8.5), color: MUTED };

function Sender({ view, style, name }: { view: DocView; style?: CSSProperties; name: CSSProperties }) {
  return (
    <Region part="business" label={t("Edit your details")} style={{ minWidth: view.business.name ? 0 : pt(200), ...style }}>
      <Logo src={view.logo} maxHeight={52} maxWidth={170} />
      {view.business.name ? (
        <div style={{ ...name, marginTop: view.logo ? pt(8) : 0 }}>
          <bdi>{view.business.name}</bdi>
        </div>
      ) : (
        <Hint>{t("Your name or company")}</Hint>
      )}
      <Lines lines={view.business.lines} style={contact} />
    </Region>
  );
}

function Receiver({ view, style, name, lines = contact }: { view: DocView; style?: CSSProperties; name: CSSProperties; lines?: CSSProperties }) {
  return (
    <Region part="client" label={t("Edit the client")} style={{ minWidth: 0, ...style }}>
      <Label view={view}>{view.labels.billTo}</Label>
      {view.client.name ? (
        <div style={name}>
          <bdi>{view.client.name}</bdi>
        </div>
      ) : (
        <Hint>{t("Who is it for?")}</Hint>
      )}
      <Lines lines={view.client.lines} style={lines} />
    </Region>
  );
}

function LedgerHead({ view }: { view: DocView }) {
  const ink = INK.ledger;
  const column: CSSProperties = { flex: "none", maxWidth: pt(110), borderInlineStart: `${pt(0.6)} solid ${tint(view.accent, 0.42)}`, paddingInline: pt(10), paddingTop: pt(7) };
  return (
    <>
      <div style={{ display: "flex", justifyContent: "space-between", gap: pt(24) }}>
        <Sender view={view} name={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: pt(fittedWords(15, view.business.name, 170)), lineHeight: 1.25, color: ink, marginBottom: pt(2) }} />
        <Region part="details" label={t("Edit number and dates")} style={{ flex: "none", maxWidth: "58%", textAlign: "end" }}>
          <div style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: pt(fittedWords(31, view.title, 270)), lineHeight: 1.05, color: accentText(view.accent) }}>{view.title}</div>
          {view.number ? (
            <div style={{ fontSize: pt(10.5), fontWeight: 500, color: ink, marginTop: pt(6) }}>
              <bdi dir="ltr">{view.number}</bdi>
            </div>
          ) : (
            <Hint>{t("No number yet")}</Hint>
          )}
        </Region>
      </div>
      <div style={{ display: "flex", gap: pt(14), marginTop: pt(26), borderTop: `${pt(1.2)} solid ${ink}` }}>
        <Receiver view={view} style={{ flex: 1, paddingTop: pt(7) }} name={{ fontWeight: 600, fontSize: pt(10.5), color: ink }} />
        <Region part="details" label={t("Edit dates and reference")} style={{ display: "flex", flex: "none" }}>
          {view.meta.map((entry) => (
            <div key={entry.key} style={column}>
              <Label view={view}>{entry.label}</Label>
              <div style={{ fontWeight: 500, color: ink, fontSize: pt(fittedWords(9, entry.value, 90)) }}>
                <bdi>{entry.value}</bdi>
              </div>
            </div>
          ))}
        </Region>
      </div>
    </>
  );
}

function ModernHead({ view }: { view: DocView }) {
  const { accent } = view;
  const ink = INK.modern;
  const card: CSSProperties = { flex: 1, minWidth: 0, background: tint(accent, 0.06), borderRadius: pt(4), padding: pt(10) };
  const due = view.meta.find((entry) => entry.key === "due");
  return (
    <>
      <div className="doc-strip" style={{ position: "absolute", top: 0, left: 0, right: 0, height: pt(6), background: accent }} />
      <div style={{ display: "flex", justifyContent: "space-between", gap: pt(24) }}>
        <Sender view={view} name={{ fontSize: pt(fittedWords(13, view.business.name, 180)), fontWeight: 700, color: ink }} />
        <Region part="details" label={t("Edit number and dates")} style={{ flex: "none", maxWidth: "58%", textAlign: "end" }}>
          <div style={{ fontSize: pt(fittedWords(27, view.title, 280)), fontWeight: 700, lineHeight: 1.1, color: accentText(accent) }}>{view.title}</div>
          {view.number ? (
            <div style={{ fontSize: pt(10), color: MUTED, marginTop: pt(4) }}>
              <bdi dir="ltr">{view.number}</bdi>
            </div>
          ) : (
            <Hint>{t("No number yet")}</Hint>
          )}
        </Region>
      </div>
      <div style={{ display: "flex", gap: pt(10), marginTop: pt(26) }}>
        <Receiver view={view} style={card} name={{ fontWeight: 600, color: ink, fontSize: pt(9.5) }} lines={{ ...contact, color: QUIET }} />
        <Region part="details" label={t("Edit dates and reference")} style={card}>
          <Label view={view}>{view.copy.details}</Label>
          {view.meta.map((entry) => (
            <div key={entry.key} style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: pt(8), fontSize: pt(8.5) }}>
              <span style={{ color: QUIET }}>{entry.label}</span>
              <span style={{ color: ink, fontWeight: 500, textAlign: "end", fontSize: pt(fittedWords(8.5, entry.value, 78)) }}>
                <bdi>{entry.value}</bdi>
              </span>
            </div>
          ))}
        </Region>
        <div style={{ ...card, background: accent, color: onAccent(accent) }}>
          <div style={{ fontSize: pt(8), fontWeight: 600, marginBottom: pt(4) }}>{view.labels.balance}</div>
          <div style={{ fontSize: pt(fitted(16, view.balanceDue, 142)), fontWeight: 700, lineHeight: 1.2 }}>
            <bdi dir="ltr">{view.balanceDue}</bdi>
          </div>
          {/* Without a due date nothing stands here, never the next line of the details. */}
          {due && <div style={{ fontSize: pt(8), marginTop: pt(4) }}>{`${due.label}: ${due.value}`}</div>}
        </div>
      </div>
    </>
  );
}

function ClassicHead({ view }: { view: DocView }) {
  const accent = accentText(view.accent);
  const ink = INK.classic;
  return (
    <>
      <Region part="business" label={t("Edit your details")} style={{ textAlign: "center" }}>
        {view.logo && (
          <div style={{ display: "flex", justifyContent: "center", marginBottom: pt(8) }}>
            <Logo src={view.logo} maxHeight={48} maxWidth={160} />
          </div>
        )}
        {view.business.name ? (
          <div style={{ fontSize: pt(18), fontWeight: 700, lineHeight: 1.2, color: ink }}>
            <bdi>{view.business.name}</bdi>
          </div>
        ) : (
          <Hint>{t("Your name or company")}</Hint>
        )}
        {view.business.lines.length > 0 && (
          <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", columnGap: pt(12), maxWidth: pt(440), margin: `${pt(4)} auto 0`, ...contact }}>
            {view.business.lines.map((line, i) => (
              <bdi key={i}>{line}</bdi>
            ))}
          </div>
        )}
      </Region>
      <div style={{ marginTop: pt(14), borderTop: `${pt(2)} solid ${accent}` }} />
      <div style={{ marginTop: pt(2), borderTop: `${pt(0.6)} solid ${accent}` }} />
      <Region part="details" label={t("Edit number and dates")} style={{ textAlign: "center", marginTop: pt(18) }}>
        <div style={{ fontSize: pt(24), lineHeight: 1.15, color: accent }}>{view.title}</div>
        {view.number && (
          <div style={{ fontSize: pt(9.5), color: MUTED, marginTop: pt(2), fontStyle: "italic" }}>
            {view.copy.number} <bdi>{view.number}</bdi>
          </div>
        )}
      </Region>
      <div style={{ display: "flex", justifyContent: "space-between", gap: pt(24), marginTop: pt(22) }}>
        <Receiver view={view} style={{ flex: 1 }} name={{ fontWeight: 700, color: ink, fontSize: pt(10) }} lines={{ fontSize: pt(9), color: "#374151" }} />
        <Region part="details" label={t("Edit dates and reference")} style={{ flex: "none", width: pt(200) }}>
          {view.meta.map((entry) => (
            <div key={entry.key} style={{ display: "flex", justifyContent: "space-between", gap: pt(10), padding: box(2, 0), borderBottom: `${pt(0.6)} solid ${BORDER}` }}>
              <span style={{ fontStyle: "italic", color: MUTED }}>{entry.label}</span>
              <span style={{ color: ink, textAlign: "end" }}>
                <bdi>{entry.value}</bdi>
              </span>
            </div>
          ))}
        </Region>
      </div>
    </>
  );
}

function MinimalHead({ view }: { view: DocView }) {
  const ink = INK.minimal;
  const column: CSSProperties = { flex: 1, minWidth: 0 };
  return (
    <>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: pt(24) }}>
        <Region part="details" label={t("Edit number and dates")}>
          <div style={{ fontSize: pt(fittedWords(27, view.title, 310)), fontWeight: 400, color: ink, lineHeight: 1.1 }}>{view.title}</div>
          {view.number && (
            <div style={{ fontSize: pt(9.5), color: MUTED, marginTop: pt(5) }}>
              <bdi>{view.number}</bdi>
            </div>
          )}
          <div style={{ width: pt(28), height: pt(3), background: view.accent, marginTop: pt(12) }} />
        </Region>
        <Logo src={view.logo} maxHeight={44} maxWidth={150} />
      </div>
      <div style={{ display: "flex", gap: pt(24), marginTop: pt(34) }}>
        <Region part="business" label={t("Edit your details")} style={column}>
          <Label view={view}>{view.copy.from}</Label>
          {view.business.name ? (
            <div style={{ fontWeight: 600, color: ink }}>
              <bdi>{view.business.name}</bdi>
            </div>
          ) : (
            <Hint>{t("Your name or company")}</Hint>
          )}
          <Lines lines={view.business.lines} style={contact} />
        </Region>
        <Receiver view={view} style={column} name={{ fontWeight: 600, color: ink }} />
        <Region part="details" label={t("Edit dates and reference")} style={{ flex: "none", width: pt(140) }}>
          {view.meta.map((entry) => (
            <div key={entry.key} style={{ marginBottom: pt(7) }}>
              <div style={{ fontSize: pt(8), fontWeight: 600, color: MUTED }}>{entry.label}</div>
              <div style={{ color: ink }}>
                <bdi>{entry.value}</bdi>
              </div>
            </div>
          ))}
        </Region>
      </div>
    </>
  );
}

const HEADS: Record<TemplateId, typeof LedgerHead> = { ledger: LedgerHead, modern: ModernHead, classic: ClassicHead, minimal: MinimalHead };

/** One sheet of A4 as it is printed. As wide as the box around it, which has to be a `.paper`. */
export function DocumentSheet({ view }: { view: DocView }) {
  const Head = HEADS[view.template];
  return (
    <Sheet view={view}>
      <Head view={view} />
      <Subject view={view} />
      <Table view={view} />
      <Summary view={view} />
      <Footnotes view={view} />
    </Sheet>
  );
}


