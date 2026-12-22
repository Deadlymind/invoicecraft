import { ImageResponse } from "next/og";

export const dynamic = "force-static";

export const alt = "InvoiceCraft — Free invoice & quotation generator";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 72,
          background: "linear-gradient(135deg, #1e1b4b 0%, #4f46e5 100%)",
          color: "white",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 20, fontSize: 40, fontWeight: 700 }}>
          <div style={{ width: 64, height: 64, borderRadius: 16, background: "white", display: "flex" }} />
          InvoiceCraft
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div style={{ fontSize: 76, fontWeight: 700, lineHeight: 1.05 }}>Free invoice &amp; quotation generator</div>
          <div style={{ fontSize: 34, opacity: 0.85 }}>Live preview · A4 PDF · No sign-up · No watermark · 100% in your browser</div>
        </div>
      </div>
    ),
    size,
  );
}
