import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { Text } from "@react-pdf/renderer";
import { KV, renderPdf, Shell } from "./documents";

describe("PDF", () => {
  it("renderuje dokument z polskimi znakami (font DejaVu)", async () => {
    const buf = await renderPdf(
      <Shell title="Ekspertyza nr EK-2026-0001" subtitle="zażółć gęślą jaźń">
        <Text>Pierścionek, złoto 585, łączna masa 3,2 g</Text>
        <KV items={[["Wartość rynkowa", "12 300,00 zł"]]} />
      </Shell>,
    );
    expect(buf.subarray(0, 4).toString()).toBe("%PDF");
    expect(buf.length).toBeGreaterThan(5000);
    expect(buf.toString("latin1")).toContain("DejaVu");
  });
});
