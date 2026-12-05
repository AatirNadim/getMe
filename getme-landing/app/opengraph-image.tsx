import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { site } from "@/lib/site";

export const alt = site.socialImageAlt;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function OpenGraphImage() {
  const logo = await readFile(join(process.cwd(), "public/icon-192.png"), "base64");

  return new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          width: "100%",
          height: "100%",
          padding: "64px 72px",
          background: "linear-gradient(120deg, #020b18 0%, #0a1f3d 100%)",
          color: "#e8f2fd",
          fontFamily: "sans-serif",
          borderBottom: "8px solid #22d3ee",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
          {/* ImageResponse needs a native image, not the Next.js image optimizer. */}
          <img src={`data:image/png;base64,${logo}`} width={80} height={80} alt="" />
          <span style={{ fontSize: 56, fontWeight: 700 }}>{site.name}</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div style={{ display: "flex", flexDirection: "column", fontSize: 76, fontWeight: 700, letterSpacing: -3, lineHeight: 1.1 }}>
            <span>Local-first storage.</span>
            <span style={{ color: "#67e8f9" }}>Built for speed.</span>
          </div>
          <span style={{ fontSize: 28, color: "#93c0f4" }}>
            The open-source key-value store built in Go.
          </span>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 22, color: "#93c0f4" }}>
          <span>Embedded · Unix sockets · HTTP · SDKs · MCP</span>
          <span>{new URL(site.url).host}</span>
        </div>
      </div>
    ),
    size,
  );
}
