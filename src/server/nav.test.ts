import { describe, expect, it } from "vitest";
import { ALL_STAFF_PERMISSIONS, DEFAULT_STAFF_PERMISSIONS } from "./auth/policy";
import { NAV, visibleNav } from "./nav";

const sections = (u: Parameters<typeof visibleNav>[0]) => visibleNav(u).map((g) => g.label);

describe("menu boczne", () => {
  it("pracownik w wersji podstawowej: bez sekcji Kamienie, Usługi, Kalkulatory, Administracja", () => {
    const s = sections({ role: "staff", permissions: DEFAULT_STAFF_PERMISSIONS });
    expect(s).toEqual(["Sprzedaż i produkcja"]);
    expect(visibleNav({ role: "staff", permissions: DEFAULT_STAFF_PERMISSIONS })[0].items.map((i) => i.href)).toEqual(["/zlecenia"]);
  });
  it("Podwykonawcy tylko dla osób widzących wszystkie zlecenia", () => {
    const own = visibleNav({ role: "staff", permissions: ["orders.own", "service"] }).flatMap((g) => g.items.map((i) => i.href));
    expect(own).not.toContain("/podwykonawcy");
    expect(own).toContain("/serwis");
    const all = visibleNav({ role: "staff", permissions: ["orders.all"] }).flatMap((g) => g.items.map((i) => i.href));
    expect(all).toContain("/podwykonawcy");
  });
  it("obecny pracownik (pełne uprawnienia) widzi to co dotąd; admin – wszystko; bez uprawnień – nic", () => {
    expect(sections({ role: "staff", permissions: ALL_STAFF_PERMISSIONS })).toEqual(["Sprzedaż i produkcja", "Kamienie", "Usługi", "Kalkulatory", "Administracja"]);
    expect(sections({ role: "admin", permissions: [] })).toEqual(NAV.map((g) => g.label));
    expect(sections({ role: "staff", permissions: [] })).toEqual([]);
  });
});
