import "server-only";
import path from "node:path";
import { Document, Font, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import type { ReactElement } from "react";

let fontsReady = false;
function ensureFonts() {
  if (fontsReady) return;
  const dir = path.join(process.cwd(), "assets", "fonts");
  Font.register({
    family: "DejaVu",
    fonts: [
      { src: path.join(dir, "DejaVuSans.ttf") },
      { src: path.join(dir, "DejaVuSans-Bold.ttf"), fontWeight: "bold" },
    ],
  });
  Font.registerHyphenationCallback((w) => [w]);
  fontsReady = true;
}

// Paleta ekspert-diamentow.pl.
const C = { ink: "#0f0b05", muted: "#7d7173", line: "#e3dbd4", accent: "#9f9395", bg: "#faf6f0" };

export const s = StyleSheet.create({
  page: { fontFamily: "DejaVu", fontSize: 9.5, color: C.ink, padding: 40, lineHeight: 1.4 },
  header: { flexDirection: "row", justifyContent: "space-between", borderBottomWidth: 1, borderBottomColor: C.line, paddingBottom: 10, marginBottom: 16 },
  brand: { fontSize: 15, fontWeight: "bold", color: C.accent },
  small: { fontSize: 8, color: C.muted },
  h1: { fontSize: 14, fontWeight: "bold", marginBottom: 4 },
  h2: { fontSize: 10.5, fontWeight: "bold", marginTop: 14, marginBottom: 6, color: C.accent },
  row: { flexDirection: "row", borderBottomWidth: 0.5, borderBottomColor: C.line, paddingVertical: 3 },
  key: { width: "38%", color: C.muted },
  val: { width: "62%" },
  box: { backgroundColor: C.bg, borderWidth: 1, borderColor: C.line, padding: 10, marginTop: 10 },
  big: { fontSize: 16, fontWeight: "bold" },
  footer: { position: "absolute", bottom: 24, left: 40, right: 40, fontSize: 7.5, color: C.muted, borderTopWidth: 0.5, borderTopColor: C.line, paddingTop: 6 },
});

export function KV({ items }: { items: [string, string | null | undefined][] }) {
  return (
    <View>
      {items
        .filter(([, v]) => v !== null && v !== undefined && v !== "")
        .map(([k, v]) => (
          <View key={k} style={s.row} wrap={false}>
            <Text style={s.key}>{k}</Text>
            <Text style={s.val}>{v}</Text>
          </View>
        ))}
    </View>
  );
}

export function Shell({ title, subtitle, children, footer }: { title: string; subtitle?: string; children: React.ReactNode; footer?: string }) {
  return (
    <Document title={title} author="Ekspert Diamentów" creator="Master File">
      <Page size="A4" style={s.page}>
        <View style={s.header} fixed>
          <View>
            <Text style={s.brand}>Ekspert Diamentów</Text>
            <Text style={s.small}>ekspert-diamentow.pl</Text>
          </View>
          <View style={{ alignItems: "flex-end" }}>
            <Text style={s.h1}>{title}</Text>
            {subtitle && <Text style={s.small}>{subtitle}</Text>}
          </View>
        </View>
        {children}
        <Text style={s.footer} fixed render={({ pageNumber, totalPages }) => `${footer ?? ""}${footer ? " · " : ""}strona ${pageNumber} z ${totalPages}`} />
      </Page>
    </Document>
  );
}

export async function renderPdf(doc: ReactElement): Promise<Buffer> {
  ensureFonts();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return renderToBuffer(doc as any);
}

export function pdfResponse(buf: Buffer, filename: string) {
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(filename)}`,
      "Cache-Control": "no-store",
    },
  });
}
