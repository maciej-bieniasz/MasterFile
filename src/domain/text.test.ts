import { describe, expect, it } from "vitest";
import { normalizeCertificate, normalizeName, normalizePhone, parseStoneDescription } from "./text";

describe("normalizacja", () => {
  it("nazwy klientów z polskimi znakami i spacjami dają ten sam klucz", () => {
    expect(normalizeName("Łukasz  Żółć ")).toBe(normalizeName("lukasz zolc"));
    expect(normalizeName("\nAlicja Kowalska")).toBe("alicjakowalska");
  });

  it("telefon", () => {
    expect(normalizePhone("+48 600 000 001")).toBe("600000001");
    expect(normalizePhone("600-000-001")).toBe("600000001");
    expect(normalizePhone("")).toBeNull();
  });

  it.each([
    ["GIA 6532741113", "GIA 6532741113"],
    ["gia6532741113", "GIA 6532741113"],
    ["IGI LG762540144", "IGI LG762540144"],
    ["6532741113 (GIA)", "GIA 6532741113"],
  ])("certyfikat %s → %s", (raw, key) => {
    expect(normalizeCertificate(raw)?.key).toBe(key);
  });

  it("brak certyfikatu", () => {
    expect(normalizeCertificate("N/A")).toBeNull();
    expect(normalizeCertificate("n/a")).toBeNull();
    expect(normalizeCertificate(null)).toBeNull();
  });

  it("opis kamienia z rejestru zakupów", () => {
    expect(parseStoneDescription("Round VG EX VG 0.3ct M VS2 None")).toMatchObject({
      shape: "Round",
      carat: "0.3",
      clarity: "VS2",
      color: "M",
    });
    expect(parseStoneDescription("Emerald 0.6 ct, H, VS1, GIA")).toMatchObject({
      shape: "Emerald",
      carat: "0.6",
      color: "H",
      clarity: "VS1",
      lab: "GIA",
    });
  });
});
