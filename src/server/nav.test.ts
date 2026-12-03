import { readFileSync } from "node:fs";
import path from "node:path";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { ALL_STAFF_PERMISSIONS, can, DASHBOARD_PERMISSIONS, DEFAULT_STAFF_PERMISSIONS, PERMISSIONS, permissionsGranting, seesDashboard } from "./auth/policy";
import { accessMatrixRows } from "./access";
import { homePath, NAV, visibleNav } from "./nav";

const sections = (u: Parameters<typeof visibleNav>[0]) => visibleNav(u).map((g) => g.label);

describe("menu boczne", () => {
  it("pracownik w wersji podstawowej: bez sekcji Kamienie, Usługi, Kalkulatory, Administracja", () => {
    const s = sections({ role: "staff", permissions: DEFAULT_STAFF_PERMISSIONS });
    expect(s).toEqual(["Sprzedaż i produkcja"]);
    expect(visibleNav({ role: "staff", permissions: DEFAULT_STAFF_PERMISSIONS })[0].items.map((i) => i.href)).toEqual(["/zlecenia"]);
  });
  it("Podwykonawcy tylko dla admina – pracownik (także z „wszystkimi zleceniami”) ich nie widzi", () => {
    const hrefs = (u: Parameters<typeof visibleNav>[0]) => visibleNav(u).flatMap((g) => g.items.map((i) => i.href));
    expect(hrefs({ role: "staff", permissions: ["orders.own", "service"] })).not.toContain("/podwykonawcy");
    expect(hrefs({ role: "staff", permissions: ["orders.own", "service"] })).toContain("/serwis");
    expect(hrefs({ role: "staff", permissions: ["orders.all", "orders.finance"] })).toEqual(["/zlecenia"]);
    expect(hrefs({ role: "admin", permissions: [] })).toContain("/podwykonawcy");
  });
  it("obecny pracownik (pełne uprawnienia) widzi to co dotąd; admin – wszystko; bez uprawnień – nic", () => {
    expect(sections({ role: "staff", permissions: ALL_STAFF_PERMISSIONS })).toEqual(["Sprzedaż i produkcja", "Kamienie", "Usługi", "Kalkulatory", "Administracja"]);
    expect(sections({ role: "admin", permissions: [] })).toEqual(NAV.map((g) => g.label));
    expect(sections({ role: "staff", permissions: [] })).toEqual([]);
  });
});

describe("pulpit i strona startowa", () => {
  it("pracownik z samymi zleceniami (także „wszystkie” i „kwoty”): bez pulpitu, start w zleceniach", () => {
    for (const permissions of [DEFAULT_STAFF_PERMISSIONS, ["orders.all"], ["orders.own", "orders.finance"], ["orders.all", "orders.finance"]]) {
      const u = { role: "staff" as const, permissions };
      expect(seesDashboard(u)).toBe(false);
      expect(homePath(u)).toBe("/zlecenia");
    }
  });
  it("eksport nie daje pulpitu; bez dostępu do zleceń i pulpitu – brak strony startowej", () => {
    expect(seesDashboard({ role: "staff", permissions: ["orders.own", "export"] })).toBe(false);
    expect(homePath({ role: "staff", permissions: ["orders.finance"] })).toBeNull();
    expect(homePath({ role: "staff", permissions: [] })).toBeNull();
    expect(homePath({ role: "staff", permissions: null })).toBeNull();
  });
  it("pracownik z innym modułem, obecni pracownicy i admin: pulpit", () => {
    for (const perm of ["clients", "stones", "products", "appraisals", "service", "calculators", "finance"]) {
      expect(seesDashboard({ role: "staff", permissions: ["orders.own", perm] })).toBe(true);
    }
    expect(homePath({ role: "staff", permissions: ALL_STAFF_PERMISSIONS })).toBe("/");
    expect(homePath({ role: "admin", permissions: [] })).toBe("/");
    expect(seesDashboard({ role: "contractor", permissions: ALL_STAFF_PERMISSIONS })).toBe(false);
    expect(seesDashboard(null)).toBe(false);
  });
});

describe("pulpit – strażnicy", () => {
  it("każde uprawnienie albo daje pulpit, albo jest na jawnej liście wyjątków (nowe moduły nie znikną po cichu)", () => {
    const NOT_DASHBOARD = ["orders.own", "orders.all", "orders.finance", "export"];
    expect([...DASHBOARD_PERMISSIONS, ...NOT_DASHBOARD].sort()).toEqual(PERMISSIONS.map((p) => p.key).sort());
  });

  it("property: strona startowa to pulpit ⇔ seesDashboard; inaczej dostępna zakładka z menu albo null (bez pętli)", () => {
    fc.assert(
      fc.property(fc.subarray(PERMISSIONS.map((p) => p.key)), (permissions) => {
        const u = { role: "staff" as const, permissions };
        const home = homePath(u);
        if (seesDashboard(u)) return home === "/";
        if (home === null) return visibleNav(u).length === 0;
        const item = NAV.flatMap((g) => g.items).find((i) => i.href === home);
        return home !== "/" && !!item && can(u, item.perm);
      }),
    );
  });
});

/** Akcja wymagana przez stronę zakładki (requirePermission w page.tsx) – źródło prawdy to kod strony. */
function pageAction(href: string): string {
  const file = path.join(__dirname, "../app/(app)", href, "page.tsx");
  const m = readFileSync(file, "utf8").match(/requirePermission\("([^"]+)"\)/);
  if (!m) throw new Error(`Strona ${href} nie sprawdza uprawnień`);
  return m[1];
}

describe("zakładka z menu nigdy nie odmawia dostępu", () => {
  const items = NAV.flatMap((g) => g.items);
  it("admin: każda zakładka z menu i jej strona są dostępne", () => {
    const admin = { role: "admin" as const, permissions: [] };
    for (const i of items) {
      expect(can(admin, i.perm)).toBe(true);
      expect(can(admin, pageAction(i.href) as Parameters<typeof can>[1])).toBe(true);
    }
  });
  it("property: pracownik widzi w menu tylko zakładki, których strona go wpuści", () => {
    fc.assert(
      fc.property(fc.subarray(PERMISSIONS.map((p) => p.key)), (permissions) => {
        const u = { role: "staff" as const, permissions };
        return visibleNav(u).every((g) => g.items.every((i) => can(u, pageAction(i.href) as Parameters<typeof can>[1])));
      }),
    );
  });
});

describe("macierz dostępów (zakładka → uprawnienie)", () => {
  const rows = accessMatrixRows();
  it("każde uprawnienie pracownika ma dokładnie jeden wiersz z przełącznikiem", () => {
    const own = rows.filter((r) => !r.linkedTo).map((r) => r.permission);
    expect([...own].sort()).toEqual(PERMISSIONS.map((p) => p.key).sort());
  });
  it("każda zakładka menu dostępna dla pracownika jest w macierzy, a włączenie jej uprawnienia pokazuje ją w menu", () => {
    const tabs = rows.filter((r) => r.href);
    const staffTabs = NAV.flatMap((g) => g.items).filter((i) => permissionsGranting(i.perm).length);
    expect(tabs.map((r) => r.href)).toEqual(staffTabs.map((i) => i.href));
    for (const r of tabs) {
      const hrefs = visibleNav({ role: "staff", permissions: [r.permission] }).flatMap((g) => g.items.map((i) => i.href));
      expect(hrefs).toContain(r.href);
    }
  });
  it("zakładki o wspólnym uprawnieniu wskazują pierwszą z nich (np. Leady → Klienci)", () => {
    expect(rows.find((r) => r.href === "/leady")).toMatchObject({ permission: "clients", linkedTo: "Klienci" });
    expect(rows.find((r) => r.href === "/klienci")?.linkedTo).toBeUndefined();
  });
});
