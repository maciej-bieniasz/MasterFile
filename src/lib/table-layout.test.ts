import { describe, expect, it } from "vitest";
import { parseLayout, resolveLayout, serializeLayout } from "./table-layout";

const cols = [{ key: "a" }, { key: "b" }, { key: "c", defaultHidden: true }, { key: "d" }];

describe("układ kolumn", () => {
  it("domyślny: kolejność z definicji, ukryte z defaultHidden", () => {
    expect(resolveLayout(cols, null)).toEqual({ order: ["a", "b", "c", "d"], hidden: ["c"] });
  });

  it("zachowuje zapisaną kolejność, odrzuca nieznane i wstawia nowe kolumny", () => {
    const saved = { order: ["d", "x", "a", "c"], hidden: ["a", "x"] };
    expect(resolveLayout(cols, saved)).toEqual({ order: ["d", "a", "b", "c"], hidden: ["a"] });
  });

  it("nie pozwala ukryć wszystkich kolumn", () => {
    expect(resolveLayout(cols, { order: ["a", "b", "c", "d"], hidden: ["a", "b", "c", "d"] })).toEqual(resolveLayout(cols, null));
  });

  it("ciasteczko: zapis i odczyt, uszkodzone = brak układu", () => {
    const l = { order: ["b", "a"], hidden: ["a"] };
    expect(parseLayout(serializeLayout(l))).toEqual(l);
    expect(parseLayout("%7Bzepsute")).toBeNull();
    expect(parseLayout(undefined)).toBeNull();
  });
});
